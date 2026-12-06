import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

import { logoutSession, refreshSession } from '../service/api';
import { applyTypingUpdate, clearConversationTypingState } from '../utils/typing-utils';
import {
    clearAuthToken,
    handleUnauthorized,
    parseTokenExpiryMs,
    performSingleFlightRefresh,
    retireLegacyPersistedAccount,
    setAuthToken as storeMemoryAuthToken,
    setRefreshHandler,
    setUnauthorizedHandler
} from '../service/auth-session';

export const AccountContext = createContext(null);

const AUTH_SYNC_CHANNEL_NAME = 'whatsapp-clone-auth-sync';
const REFRESH_LEAD_TIME_MS = 2 * 60 * 1000;
const MIN_PROACTIVE_REFRESH_DELAY_MS = 1000;
const FALLBACK_ACCESS_LIFETIME_MS = 30 * 60 * 1000;
const MAX_TIMEOUT_DELAY_MS = 2147483647;

const isSocketAuthError = (error) => {
    const code = error?.data?.code;
    if (code === 'AUTH_REQUIRED' || code === 'AUTH_EXPIRED' || code === 'AUTH_INVALID') {
        return true;
    }

    const message = typeof error?.message === 'string' ? error.message.toLowerCase() : '';
    return (
        message.includes('authentication required') ||
        message.includes('authentication token has expired') ||
        message.includes('invalid authentication token')
    );
};

const toSafeSocketUser = (user) => {
    if (!user || typeof user !== 'object') {
        return null;
    }
    const { token: _ignoredToken, credential: _ignoredCredential, ...safeProfile } = user;
    return safeProfile;
};

const computeRefreshDelayMs = (token, explicitExpiresAt) => {
    const expMs = parseTokenExpiryMs(token, explicitExpiresAt);
    const remainingMs = expMs ? expMs - Date.now() : FALLBACK_ACCESS_LIFETIME_MS;

    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
        return MIN_PROACTIVE_REFRESH_DELAY_MS;
    }

    if (remainingMs <= REFRESH_LEAD_TIME_MS) {
        return Math.min(
            MAX_TIMEOUT_DELAY_MS,
            Math.max(MIN_PROACTIVE_REFRESH_DELAY_MS, Math.floor(remainingMs / 2))
        );
    }

    return Math.min(MAX_TIMEOUT_DELAY_MS, remainingMs - REFRESH_LEAD_TIME_MS);
};

const AccountProvider = ({ children }) => {
    // Access JWT and account profile live strictly in React/application memory (never localStorage/sessionStorage).
    const [account, setAccountState] = useState(null);
    const [authToken, setAuthTokenState] = useState(null);
    const [isAuthBootstrapping, setIsAuthBootstrapping] = useState(true);
    const [person, setPerson] = useState({});
    const [activeUsers, setActiveUsers] = useState([]);
    const [newMessageFlag, setNewMessageFlag] = useState(false);
    const [updateMessage, setUpdateMessage] = useState(false);
    const [readConversationId, setReadConversationId] = useState(null);
    const [lastSentMessage, setLastSentMessage] = useState(null);
    const [readSyncEvent, setReadSyncEvent] = useState(null);
    const [messageDeletionEvent, setMessageDeletionEvent] = useState(null);
    const [chatClearedEvent, setChatClearedEvent] = useState(null);
    const [conversationDeletedEvent, setConversationDeletedEvent] = useState(null);
    const [typingStates, setTypingStates] = useState({});

    const socket = useRef();
    const accountRef = useRef(null);
    const authTokenRef = useRef(null);
    const connectedTokenRef = useRef(null);
    const refreshTimerRef = useRef(null);
    const sessionTerminatedRef = useRef(false);
    const broadcastChannelRef = useRef(null);
    const isMountedRef = useRef(true);

    const clearRefreshTimer = useCallback(() => {
        if (refreshTimerRef.current) {
            clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = null;
        }
    }, []);

    const resetSessionState = useCallback(({ markTerminated = true } = {}) => {
        clearRefreshTimer();
        if (markTerminated) {
            sessionTerminatedRef.current = true;
        }

        clearAuthToken();
        retireLegacyPersistedAccount();

        accountRef.current = null;
        authTokenRef.current = null;
        connectedTokenRef.current = null;

        setAuthTokenState(null);
        setAccountState(null);
        setPerson({});
        setActiveUsers([]);
        setLastSentMessage(null);
        setReadSyncEvent(null);
        setMessageDeletionEvent(null);
        setChatClearedEvent(null);
        setConversationDeletedEvent(null);
        setTypingStates({});
        setReadConversationId(null);

        const socketInstance = socket.current;
        if (socketInstance) {
            socketInstance.auth = {};
            socketInstance.disconnect();
        }
    }, [clearRefreshTimer]);

    const applyAuthenticatedSession = useCallback(({ token, user, expiresAt }, scheduleRefreshFn) => {
        const normalizedToken = typeof token === 'string' ? token.trim() : '';
        const normalizedSub = typeof user?.sub === 'string' ? user.sub.trim() : '';

        if (!normalizedToken || !normalizedSub) {
            resetSessionState({ markTerminated: true });
            return false;
        }

        const previousSub = accountRef.current?.sub;
        const safeUser = toSafeSocketUser({ ...user, sub: normalizedSub });

        sessionTerminatedRef.current = false;
        retireLegacyPersistedAccount();
        storeMemoryAuthToken(normalizedToken);
        authTokenRef.current = normalizedToken;
        accountRef.current = safeUser;

        setAuthTokenState(normalizedToken);
        setAccountState(safeUser);

        if (!previousSub || previousSub !== normalizedSub) {
            setPerson({});
            setActiveUsers([]);
            setLastSentMessage(null);
            setReadSyncEvent(null);
            setMessageDeletionEvent(null);
            setChatClearedEvent(null);
            setConversationDeletedEvent(null);
            setTypingStates({});
            setReadConversationId(null);
        }

        if (typeof scheduleRefreshFn === 'function') {
            scheduleRefreshFn({ token: normalizedToken, expiresAt });
        }

        return true;
    }, [resetSessionState]);

    const refreshAccessToken = useCallback(async () => {
        if (sessionTerminatedRef.current || !isMountedRef.current) {
            return null;
        }

        try {
            const authData = await refreshSession();
            if (!isMountedRef.current || sessionTerminatedRef.current) {
                return null;
            }

            if (!authData?.token || !authData?.user?.sub) {
                resetSessionState({ markTerminated: true });
                return null;
            }

            const scheduleNext = ({ token: nextToken, expiresAt: nextExpiresAt }) => {
                clearRefreshTimer();
                const delayMs = computeRefreshDelayMs(nextToken, nextExpiresAt);
                refreshTimerRef.current = setTimeout(() => {
                    refreshTimerRef.current = null;
                    if (!sessionTerminatedRef.current && isMountedRef.current) {
                        performSingleFlightRefresh();
                    }
                }, delayMs);
            };

            applyAuthenticatedSession(
                {
                    token: authData.token,
                    user: authData.user,
                    expiresAt: authData.expiresAt
                },
                scheduleNext
            );

            return authData;
        } catch (error) {
            if (!isMountedRef.current) {
                return null;
            }

            const status = error?.status;
            // Never enter a refresh retry loop on invalid, expired, or revoked refresh sessions.
            if (status === 401 || status === 403 || !status) {
                resetSessionState({ markTerminated: true });
            }
            return null;
        }
    }, [applyAuthenticatedSession, clearRefreshTimer, resetSessionState]);

    const scheduleProactiveRefresh = useCallback(({ token, expiresAt }) => {
        clearRefreshTimer();
        if (!token || sessionTerminatedRef.current || !isMountedRef.current) {
            return;
        }

        const delayMs = computeRefreshDelayMs(token, expiresAt);
        refreshTimerRef.current = setTimeout(() => {
            refreshTimerRef.current = null;
            if (!sessionTerminatedRef.current && isMountedRef.current) {
                performSingleFlightRefresh();
            }
        }, delayMs);
    }, [clearRefreshTimer]);

    const setAuthSession = useCallback(({ token, user, expiresAt }) => {
        return applyAuthenticatedSession({ token, user, expiresAt }, scheduleProactiveRefresh);
    }, [applyAuthenticatedSession, scheduleProactiveRefresh]);

    useEffect(() => {
        isMountedRef.current = true;
        retireLegacyPersistedAccount();
        clearAuthToken();
        sessionTerminatedRef.current = false;

        const unregisterUnauthorized = setUnauthorizedHandler(() => {
            resetSessionState({ markTerminated: true });
        });
        const unregisterRefresh = setRefreshHandler(() => refreshAccessToken());

        if (typeof BroadcastChannel === 'function') {
            try {
                const channel = new BroadcastChannel(AUTH_SYNC_CHANNEL_NAME);
                channel.onmessage = (event) => {
                    if (event?.data?.type === 'LOGOUT') {
                        resetSessionState({ markTerminated: true });
                    }
                };
                broadcastChannelRef.current = channel;
            } catch (_error) {
                broadcastChannelRef.current = null;
            }
        }

        let cancelled = false;
        const bootstrapSession = async () => {
            try {
                await performSingleFlightRefresh();
            } finally {
                if (!cancelled && isMountedRef.current) {
                    setIsAuthBootstrapping(false);
                }
            }
        };

        bootstrapSession();

        return () => {
            cancelled = true;
            isMountedRef.current = false;
            clearRefreshTimer();
            unregisterRefresh();
            unregisterUnauthorized();
            if (broadcastChannelRef.current) {
                broadcastChannelRef.current.close();
                broadcastChannelRef.current = null;
            }
        };
    }, [clearRefreshTimer, refreshAccessToken, resetSessionState]);

    useEffect(() => {
        accountRef.current = account;
    }, [account]);

    useEffect(() => {
        authTokenRef.current = authToken;
    }, [authToken]);

    useEffect(() => {
        const socketUrl = process.env.REACT_APP_SOCKET_URL || 'http://localhost:8000';
        const socketInstance = io(socketUrl, {
            autoConnect: false,
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
            reconnectionAttempts: 5
        });
        socket.current = socketInstance;

        const handleConnect = () => {
            const currentAccount = accountRef.current;
            const currentToken = authTokenRef.current;

            if (!currentAccount?.sub || !currentToken) {
                socketInstance.disconnect();
                return;
            }

            setTypingStates({});
            socketInstance.emit('addUser', toSafeSocketUser(currentAccount));
        };

        const handleDisconnect = () => {
            connectedTokenRef.current = null;
            setTypingStates({});
        };

        const recoverSocketAuthOrLogout = async () => {
            if (sessionTerminatedRef.current) {
                handleUnauthorized();
                return;
            }

            const refreshed = await performSingleFlightRefresh();
            if (!refreshed?.token) {
                handleUnauthorized();
            }
        };

        const handleConnectError = (error) => {
            console.error('Socket connection error:', error?.message || 'Unable to connect.');
            if (isSocketAuthError(error)) {
                recoverSocketAuthOrLogout();
            }
        };

        const handleActiveUsers = (users) => {
            setActiveUsers(Array.isArray(users) ? users : []);
        };

        const handleSocketError = (error) => {
            console.error('Socket error:', error?.message || 'Socket operation failed.');
        };

        const handleAuthExpired = () => {
            setTypingStates({});
            recoverSocketAuthOrLogout();
        };

        const handleTypingUpdate = (payload) => {
            const currentSub = accountRef.current?.sub || null;
            setTypingStates((prev) => applyTypingUpdate(prev, payload, currentSub));
        };

        const handleConversationDeleted = (payload) => {
            if (payload?.conversationId) {
                setTypingStates((prev) => clearConversationTypingState(prev, payload.conversationId));
            }
        };

        socketInstance.on('connect', handleConnect);
        socketInstance.on('disconnect', handleDisconnect);
        socketInstance.on('connect_error', handleConnectError);
        socketInstance.on('getUsers', handleActiveUsers);
        socketInstance.on('error', handleSocketError);
        socketInstance.on('authExpired', handleAuthExpired);
        socketInstance.on('typing:update', handleTypingUpdate);
        socketInstance.on('conversationDeleted', handleConversationDeleted);

        if (accountRef.current?.sub && authTokenRef.current) {
            socketInstance.auth = { token: authTokenRef.current };
            connectedTokenRef.current = authTokenRef.current;
            socketInstance.connect();
        }

        return () => {
            socketInstance.off('connect', handleConnect);
            socketInstance.off('disconnect', handleDisconnect);
            socketInstance.off('connect_error', handleConnectError);
            socketInstance.off('getUsers', handleActiveUsers);
            socketInstance.off('error', handleSocketError);
            socketInstance.off('authExpired', handleAuthExpired);
            socketInstance.off('typing:update', handleTypingUpdate);
            socketInstance.off('conversationDeleted', handleConversationDeleted);
            socketInstance.auth = {};
            socketInstance.disconnect();
            clearAuthToken();
        };
    }, []);

    useEffect(() => {
        const socketInstance = socket.current;
        if (!socketInstance) return;

        if (account?.sub && authToken) {
            const tokenChanged = connectedTokenRef.current && connectedTokenRef.current !== authToken;
            socketInstance.auth = { token: authToken };
            connectedTokenRef.current = authToken;

            if (socketInstance.connected) {
                if (tokenChanged) {
                    socketInstance.disconnect();
                    socketInstance.connect();
                } else {
                    socketInstance.emit('addUser', toSafeSocketUser(account));
                }
            } else {
                socketInstance.connect();
            }
            return;
        }

        connectedTokenRef.current = null;
        setActiveUsers([]);
        setTypingStates({});
        socketInstance.auth = {};
        socketInstance.disconnect();
    }, [account, authToken]);

    const emitTypingEvent = useCallback((eventName, conversationId) => {
        const socketInstance = socket.current;
        if (
            !socketInstance ||
            !conversationId ||
            !accountRef.current?.sub ||
            !authTokenRef.current ||
            !socketInstance.connected
        ) {
            return;
        }
        socketInstance.emit(eventName, { conversationId });
    }, []);

    const logout = useCallback(async () => {
        clearRefreshTimer();
        sessionTerminatedRef.current = true;
        try {
            broadcastChannelRef.current?.postMessage({ type: 'LOGOUT' });
        } catch (_error) {
            // Ignore broadcast errors.
        }

        try {
            if (typeof logoutSession === 'function') {
                await logoutSession();
            }
        } catch (error) {
            console.error('Logout request failed:', error?.message || error);
        } finally {
            resetSessionState({ markTerminated: true });
        }
    }, [clearRefreshTimer, resetSessionState]);

    const setAccount = useCallback((accountData) => {
        if (!accountData) {
            resetSessionState({ markTerminated: true });
            return;
        }

        const activeToken = authTokenRef.current;
        const currentSub = accountRef.current?.sub;
        if (!activeToken || !accountData.sub || (currentSub && accountData.sub !== currentSub)) {
            resetSessionState({ markTerminated: true });
            return;
        }

        const safeUser = toSafeSocketUser(accountData);
        accountRef.current = safeUser;
        setAccountState(safeUser);
    }, [resetSessionState]);

    return (
        <AccountContext.Provider value={{
            account,
            authToken,
            isAuthBootstrapping,
            isAuthenticated: Boolean(account?.sub && authToken),
            setAccount,
            setAuthSession,
            logout,
            person,
            setPerson,
            socket,
            activeUsers,
            setActiveUsers,
            newMessageFlag,
            setNewMessageFlag,
            updateMessage,
            setUpdateMessage,
            readConversationId,
            setReadConversationId,
            lastSentMessage,
            setLastSentMessage,
            readSyncEvent,
            setReadSyncEvent,
            messageDeletionEvent,
            setMessageDeletionEvent,
            chatClearedEvent,
            setChatClearedEvent,
            conversationDeletedEvent,
            setConversationDeletedEvent,
            typingStates,
            setTypingStates,
            emitTypingEvent
        }}>
            {children}
        </AccountContext.Provider>
    );
};

export default AccountProvider;
