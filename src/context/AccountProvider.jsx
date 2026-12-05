import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

import {
    clearAuthToken,
    handleUnauthorized,
    retireLegacyPersistedAccount,
    setAuthToken as storeMemoryAuthToken,
    setUnauthorizedHandler
} from '../service/auth-session';

export const AccountContext = createContext(null);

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

const AccountProvider = ({ children }) => {
    // Stage 0B: both account profile and JWT live strictly in React/application memory.
    const [account, setAccountState] = useState(null);
    const [authToken, setAuthTokenState] = useState(null);
    const [person, setPerson] = useState({});
    const [activeUsers, setActiveUsers] = useState([]);
    const [newMessageFlag, setNewMessageFlag] = useState(false);
    const [updateMessage, setUpdateMessage] = useState(false);
    const [readConversationId, setReadConversationId] = useState(null);
    const [lastSentMessage, setLastSentMessage] = useState(null);
    const [readSyncEvent, setReadSyncEvent] = useState(null);
    const [messageDeletionEvent, setMessageDeletionEvent] = useState(null);

    const socket = useRef();
    const accountRef = useRef(null);
    const authTokenRef = useRef(null);
    const connectedTokenRef = useRef(null);

    const resetSessionState = useCallback(() => {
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
        setReadConversationId(null);

        const socketInstance = socket.current;
        if (socketInstance) {
            socketInstance.auth = {};
            socketInstance.disconnect();
        }
    }, []);

    useEffect(() => {
        retireLegacyPersistedAccount();
        clearAuthToken();
    }, []);

    useEffect(() => {
        return setUnauthorizedHandler(() => {
            resetSessionState();
        });
    }, [resetSessionState]);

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

            socketInstance.emit('addUser', toSafeSocketUser(currentAccount));
        };

        const handleDisconnect = () => {
            connectedTokenRef.current = null;
        };

        const handleConnectError = (error) => {
            console.error('Socket connection error:', error?.message || 'Unable to connect.');
            if (isSocketAuthError(error)) {
                handleUnauthorized();
            }
        };

        const handleActiveUsers = (users) => {
            setActiveUsers(Array.isArray(users) ? users : []);
        };

        const handleSocketError = (error) => {
            console.error('Socket error:', error?.message || 'Socket operation failed.');
        };

        const handleAuthExpired = () => {
            handleUnauthorized();
        };

        socketInstance.on('connect', handleConnect);
        socketInstance.on('disconnect', handleDisconnect);
        socketInstance.on('connect_error', handleConnectError);
        socketInstance.on('getUsers', handleActiveUsers);
        socketInstance.on('error', handleSocketError);
        socketInstance.on('authExpired', handleAuthExpired);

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
        socketInstance.auth = {};
        socketInstance.disconnect();
    }, [account, authToken]);

    const setAuthSession = useCallback(({ token, user }) => {
        const normalizedToken = typeof token === 'string' ? token.trim() : '';
        const normalizedSub = typeof user?.sub === 'string' ? user.sub.trim() : '';

        if (!normalizedToken || !normalizedSub) {
            resetSessionState();
            return false;
        }

        const previousSub = accountRef.current?.sub;
        const safeUser = toSafeSocketUser({ ...user, sub: normalizedSub });

        retireLegacyPersistedAccount();
        storeMemoryAuthToken(normalizedToken);
        authTokenRef.current = normalizedToken;
        accountRef.current = safeUser;

        setAuthTokenState(normalizedToken);
        setAccountState(safeUser);

        if (previousSub && previousSub !== normalizedSub) {
            setPerson({});
            setActiveUsers([]);
            setLastSentMessage(null);
            setReadSyncEvent(null);
            setMessageDeletionEvent(null);
            setReadConversationId(null);
        }

        return true;
    }, [resetSessionState]);

    const logout = useCallback(() => {
        resetSessionState();
    }, [resetSessionState]);

    const setAccount = useCallback((accountData) => {
        if (!accountData) {
            resetSessionState();
            return;
        }

        const activeToken = authTokenRef.current;
        const currentSub = accountRef.current?.sub;
        if (!activeToken || !accountData.sub || (currentSub && accountData.sub !== currentSub)) {
            resetSessionState();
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
            setMessageDeletionEvent
        }}>
            {children}
        </AccountContext.Provider>
    );
};

export default AccountProvider;
