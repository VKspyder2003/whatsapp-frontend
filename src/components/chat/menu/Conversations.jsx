import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Box, Typography, styled } from '@mui/material';
import { SearchOff } from '@mui/icons-material';

import { getUserConversations, getUsers } from "../../../service/api";
import { READINESS_STATES, isTransientColdStartError } from "../../../service/backend-readiness";
import { AccountContext } from '../../../context/AccountProvider';
import { tokens } from '../../../theme/theme';
import {
    reconcileConversationAfterChatCleared,
    reconcileConversationAfterDeleted,
    reconcileConversationAfterMessageDeletion,
    sortConversationSummaries,
    updateConversationUnreadCount,
    upsertConversationSummary
} from "../../../utils/conversation-utils";

import Conversation from "./Conversation";
import Loader from "../../Loader/Loader";
import ErrorState from "../../common/ErrorState";

const Component = styled(Box)`
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 6px 0 calc(12px + env(safe-area-inset-bottom, 0px));
    background-color: ${tokens.colors.surface};
`;

const SectionHeader = styled(Box)`
    padding: 14px 18px 6px;
    display: flex;
    align-items: center;
    justify-content: space-between;
`;

const SectionTitle = styled(Typography)`
    color: ${tokens.colors.primary};
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
`;

const SectionCount = styled(Typography)`
    color: ${tokens.colors.textMuted};
    font-size: 11px;
    font-weight: 600;
`;

const NoResultsMessage = styled(Box)`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 48px 24px;
    color: ${tokens.colors.textMuted};
    gap: 8px;
`;

const LoadingState = styled(Box)`
    flex: 1;
    min-height: 280px;
    display: flex;
`;

const Conversations = ({ text }) => {
    const [users, setUsers] = useState([]);
    const [chatSummaries, setChatSummaries] = useState([]);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);

    const {
        account,
        person,
        setPerson,
        socket,
        lastSentMessage,
        readSyncEvent,
        messageDeletionEvent,
        chatClearedEvent,
        conversationDeletedEvent,
        backendStatus,
        reportBackendTransientFailure,
        socketReconnectCount
    } = useContext(AccountContext);

    const usersRef = useRef([]);
    const chatSummariesRef = useRef([]);
    const personRef = useRef(person);
    const hadLoadErrorRef = useRef(false);
    const isLoadingUsersRef = useRef(false);
    const lastReconnectHandledRef = useRef(0);
    const lastHandledSentRef = useRef(null);
    const lastHandledReadSyncRef = useRef(null);
    const lastHandledDeletionRef = useRef(null);
    const lastHandledChatClearedRef = useRef(null);
    const lastHandledConversationDeletedRef = useRef(null);
    const pendingRollbackRef = useRef(new Map());
    const pendingClearRollbackRef = useRef(new Map());

    useEffect(() => {
        usersRef.current = users;
    }, [users]);

    useEffect(() => {
        chatSummariesRef.current = chatSummaries;
    }, [chatSummaries]);

    useEffect(() => {
        personRef.current = person;
    }, [person]);

    const loadUsers = useCallback(async () => {
        if (!account?.sub) {
            hadLoadErrorRef.current = false;
            setUsers([]);
            setChatSummaries([]);
            setLoading(false);
            return;
        }

        if (isLoadingUsersRef.current) {
            return;
        }

        isLoadingUsersRef.current = true;
        try {
            setLoading(true);
            setError(null);

            const [usersData, conversationsData] = await Promise.all([
                getUsers(),
                getUserConversations(account.sub)
            ]);

            if (!Array.isArray(usersData) || !Array.isArray(conversationsData)) {
                const responseError = new Error('The users API returned an unexpected response.');
                responseError.detail = 'Expected contact and conversation lists from the backend.';
                throw responseError;
            }

            hadLoadErrorRef.current = false;
            usersRef.current = usersData;
            setUsers(usersData);
            setChatSummaries(sortConversationSummaries(conversationsData));
        } catch (error) {
            hadLoadErrorRef.current = true;
            setUsers([]);
            setChatSummaries([]);
            setError(error);
            if (isTransientColdStartError(error)) {
                reportBackendTransientFailure?.();
            }
        } finally {
            isLoadingUsersRef.current = false;
            setLoading(false);
        }
    }, [account?.sub, reportBackendTransientFailure]);

    useEffect(() => {
        loadUsers();
    }, [loadUsers]);

    useEffect(() => {
        if (backendStatus === READINESS_STATES.READY && hadLoadErrorRef.current && account?.sub) {
            hadLoadErrorRef.current = false;
            loadUsers();
        }
    }, [backendStatus, account?.sub, loadUsers]);

    useEffect(() => {
        if (socketReconnectCount > 0 && socketReconnectCount !== lastReconnectHandledRef.current && account?.sub) {
            lastReconnectHandledRef.current = socketReconnectCount;
            loadUsers();
        }
    }, [socketReconnectCount, account?.sub, loadUsers]);

    useEffect(() => {
        const activePartnerSub = person?.sub;
        if (!activePartnerSub) return;

        const currentSummary = chatSummariesRef.current.find(
            (summary) => summary.user?.sub === activePartnerSub
        );

        if (currentSummary && currentSummary.unreadCount > 0) {
            pendingRollbackRef.current.set(activePartnerSub, currentSummary.unreadCount);
            setChatSummaries((prev) =>
                updateConversationUnreadCount(prev, {
                    partnerSub: activePartnerSub,
                    unreadCount: 0
                })
            );
        }
    }, [person?.sub]);

    useEffect(() => {
        if (!readSyncEvent || lastHandledReadSyncRef.current === readSyncEvent) {
            return;
        }

        lastHandledReadSyncRef.current = readSyncEvent;
        const { type, partnerSub, conversationId, minUnreadCount = 0 } = readSyncEvent;
        if (!partnerSub && !conversationId) {
            return;
        }

        if (type === 'confirmed') {
            if (partnerSub) {
                pendingRollbackRef.current.delete(partnerSub);
            }
            setChatSummaries((prev) =>
                updateConversationUnreadCount(prev, {
                    conversationId,
                    partnerSub,
                    unreadCount: 0
                })
            );
            return;
        }

        if (type === 'failed' || type === 'cancelled') {
            const priorUnread = partnerSub ? (pendingRollbackRef.current.get(partnerSub) || 0) : 0;
            const restoredCount = Math.max(priorUnread, minUnreadCount);
            if (partnerSub) {
                pendingRollbackRef.current.delete(partnerSub);
            }

            if (restoredCount > 0) {
                setChatSummaries((prev) =>
                    updateConversationUnreadCount(prev, {
                        conversationId,
                        partnerSub,
                        unreadCount: restoredCount
                    })
                );
            }
        }
    }, [readSyncEvent]);

    const handleConversationMessage = useCallback(async (message) => {
        if (!message || message.isIncognito || !account?.sub) {
            return;
        }

        const isParticipant = message.senderId === account.sub || message.receiverId === account.sub;
        if (!isParticipant) {
            return;
        }

        const otherUserSub = message.senderId === account.sub ? message.receiverId : message.senderId;
        if (!otherUserSub) {
            return;
        }

        let partnerUser =
            usersRef.current.find((user) => user.sub === otherUserSub) ||
            (personRef.current?.sub === otherUserSub ? personRef.current : null);

        if (!partnerUser) {
            try {
                const refreshedUsers = await getUsers();
                if (Array.isArray(refreshedUsers)) {
                    usersRef.current = refreshedUsers;
                    setUsers(refreshedUsers);
                    partnerUser = refreshedUsers.find((user) => user.sub === otherUserSub) || null;
                }
            } catch (refreshError) {
                console.error('Failed to resolve user for incoming conversation:', refreshError);
            }
        }

        const activePersonSub = personRef.current?.sub || null;
        if (
            message.senderId !== account.sub &&
            activePersonSub === otherUserSub &&
            pendingRollbackRef.current.has(otherUserSub)
        ) {
            pendingRollbackRef.current.set(
                otherUserSub,
                pendingRollbackRef.current.get(otherUserSub) + 1
            );
        }

        setChatSummaries((prev) =>
            upsertConversationSummary(prev, {
                message,
                accountSub: account.sub,
                partnerUser,
                activePersonSub
            })
        );
    }, [account?.sub]);

    const handleSocketMessageDeleted = useCallback((deletionEvent) => {
        if (!deletionEvent || !account?.sub) {
            return;
        }

        const isParticipant = deletionEvent.senderId === account.sub || deletionEvent.receiverId === account.sub;
        if (!isParticipant) {
            return;
        }

        const otherUserSub = deletionEvent.senderId === account.sub
            ? deletionEvent.receiverId
            : deletionEvent.senderId;

        setChatSummaries((prev) =>
            reconcileConversationAfterMessageDeletion(prev, {
                conversationId: deletionEvent.conversationId || null,
                partnerSub: otherUserSub || null,
                messageId: deletionEvent.messageId || deletionEvent._id || null,
                mode: deletionEvent.mode || (deletionEvent.isDeletedForEveryone ? 'deleteForEveryone' : 'deleteForMe'),
                deletedMessage: deletionEvent,
                accountSub: account.sub
            })
        );
    }, [account?.sub]);

    const handleSocketChatCleared = useCallback((clearEvent) => {
        if (!clearEvent || !account?.sub || clearEvent.userSub !== account.sub) {
            return;
        }

        const key = clearEvent.conversationId || clearEvent.partnerSub;
        if (key) {
            pendingClearRollbackRef.current.delete(key);
        }

        setChatSummaries((prev) =>
            reconcileConversationAfterChatCleared(prev, {
                conversationId: clearEvent.conversationId || null,
                partnerSub: clearEvent.partnerSub || null,
                clearedAt: clearEvent.clearedAt || null,
                accountSub: account.sub
            })
        );
    }, [account?.sub]);

    const handleConversationDeletedRemoval = useCallback((convId) => {
        if (!convId) {
            return;
        }

        const matchedSummary = chatSummariesRef.current.find(
            (summary) => summary?.conversation?._id === convId
        );
        if (matchedSummary?.user?.sub) {
            pendingClearRollbackRef.current.delete(convId);
            pendingClearRollbackRef.current.delete(matchedSummary.user.sub);
            pendingRollbackRef.current.delete(matchedSummary.user.sub);
            if (personRef.current?.sub && personRef.current.sub === matchedSummary.user.sub) {
                setPerson?.({});
            }
        } else {
            pendingClearRollbackRef.current.delete(convId);
        }

        setChatSummaries((prev) =>
            reconcileConversationAfterDeleted(prev, { conversationId: convId })
        );
    }, [setPerson]);

    const handleSocketConversationDeleted = useCallback((deletedEvent) => {
        if (!deletedEvent?.conversationId || !account?.sub) {
            return;
        }
        handleConversationDeletedRemoval(deletedEvent.conversationId);
    }, [account?.sub, handleConversationDeletedRemoval]);

    useEffect(() => {
        const socketInstance = socket?.current;
        if (!socketInstance || !account?.sub) return;

        socketInstance.on('getMessage', handleConversationMessage);
        socketInstance.on('messageDeleted', handleSocketMessageDeleted);
        socketInstance.on('chatCleared', handleSocketChatCleared);
        socketInstance.on('conversationDeleted', handleSocketConversationDeleted);

        return () => {
            socketInstance.off('getMessage', handleConversationMessage);
            socketInstance.off('messageDeleted', handleSocketMessageDeleted);
            socketInstance.off('chatCleared', handleSocketChatCleared);
            socketInstance.off('conversationDeleted', handleSocketConversationDeleted);
        };
    }, [account?.sub, socket, handleConversationMessage, handleSocketMessageDeleted, handleSocketChatCleared, handleSocketConversationDeleted]);

    useEffect(() => {
        if (!conversationDeletedEvent || lastHandledConversationDeletedRef.current === conversationDeletedEvent || !account?.sub) {
            return;
        }

        lastHandledConversationDeletedRef.current = conversationDeletedEvent;
        handleConversationDeletedRemoval(conversationDeletedEvent.conversationId);
    }, [conversationDeletedEvent, account?.sub, handleConversationDeletedRemoval]);

    useEffect(() => {
        if (!chatClearedEvent || lastHandledChatClearedRef.current === chatClearedEvent || !account?.sub) {
            return;
        }

        lastHandledChatClearedRef.current = chatClearedEvent;
        const rollbackKey = chatClearedEvent.conversationId || chatClearedEvent.partnerSub;

        if (chatClearedEvent.isRollback) {
            const rollbackSummary = rollbackKey ? pendingClearRollbackRef.current.get(rollbackKey) || null : null;
            if (rollbackKey) {
                pendingClearRollbackRef.current.delete(rollbackKey);
            }
            if (rollbackSummary) {
                setChatSummaries((prev) =>
                    reconcileConversationAfterChatCleared(prev, {
                        conversationId: chatClearedEvent.conversationId || null,
                        partnerSub: chatClearedEvent.partnerSub || null,
                        isRollback: true,
                        rollbackSummary,
                        accountSub: account.sub
                    })
                );
            }
            return;
        }

        if (chatClearedEvent.confirmed) {
            if (rollbackKey) {
                pendingClearRollbackRef.current.delete(rollbackKey);
            }
        } else if (rollbackKey && !pendingClearRollbackRef.current.has(rollbackKey)) {
            const snapshot = chatSummariesRef.current.find(
                (summary) =>
                    (chatClearedEvent.conversationId && summary.conversation?._id === chatClearedEvent.conversationId) ||
                    (chatClearedEvent.partnerSub && summary.user?.sub === chatClearedEvent.partnerSub)
            );
            if (snapshot) {
                pendingClearRollbackRef.current.set(rollbackKey, snapshot);
            }
        }

        setChatSummaries((prev) =>
            reconcileConversationAfterChatCleared(prev, {
                conversationId: chatClearedEvent.conversationId || null,
                partnerSub: chatClearedEvent.partnerSub || null,
                clearedAt: chatClearedEvent.clearedAt || null,
                accountSub: account.sub
            })
        );
    }, [chatClearedEvent, account?.sub]);

    useEffect(() => {
        if (!lastSentMessage || lastHandledSentRef.current === lastSentMessage) {
            return;
        }

        lastHandledSentRef.current = lastSentMessage;
        handleConversationMessage(lastSentMessage);
    }, [lastSentMessage, handleConversationMessage]);

    useEffect(() => {
        if (!messageDeletionEvent || lastHandledDeletionRef.current === messageDeletionEvent || !account?.sub) {
            return;
        }

        lastHandledDeletionRef.current = messageDeletionEvent;
        setChatSummaries((prev) =>
            reconcileConversationAfterMessageDeletion(prev, {
                ...messageDeletionEvent,
                accountSub: account.sub
            })
        );
    }, [messageDeletionEvent, account?.sub]);

    const normalizedSearch = text.trim().toLowerCase();
    const matchesSearch = (user) => !normalizedSearch || user?.name?.toLowerCase().includes(normalizedSearch);

    const historyUserIds = new Set(chatSummaries.map((summary) => summary.user?.sub).filter(Boolean));
    const visibleChatSummaries = chatSummaries.filter((summary) => matchesSearch(summary.user));
    const startChatUsers = users
        .filter((user) => user.sub !== account.sub && !historyUserIds.has(user.sub) && matchesSearch(user))
        .sort((a, b) => a.name.localeCompare(b.name));
    const hasResults = visibleChatSummaries.length > 0 || startChatUsers.length > 0;

    return (
        <Component>
            {loading ? (
                <LoadingState>
                    <Loader fill message="Loading your contacts..." />
                </LoadingState>
            ) : error ? (
                <ErrorState
                    title="Could not load contacts"
                    message={error.message || 'The contact list could not be loaded right now.'}
                    detail={error.detail || 'Please try again. If this keeps happening, the backend service may need attention.'}
                    status={error.status}
                    actionLabel="Retry loading contacts"
                    onRetry={loadUsers}
                />
            ) : (
                !hasResults ? (
                    <NoResultsMessage>
                        <SearchOff sx={{ fontSize: 32, color: tokens.colors.textSubtle }} />
                        <Typography sx={{ fontSize: '14px', fontWeight: 600, color: tokens.colors.textSecondary }}>
                            No results found
                        </Typography>
                        <Typography sx={{ fontSize: '12.5px', color: tokens.colors.textMuted }}>
                            Try searching for a different contact name.
                        </Typography>
                    </NoResultsMessage>
                ) : (
                    <>
                        {visibleChatSummaries.length > 0 && (
                            <>
                                <SectionHeader>
                                    <SectionTitle>Your chats</SectionTitle>
                                    <SectionCount>{visibleChatSummaries.length}</SectionCount>
                                </SectionHeader>
                                {visibleChatSummaries.map((summary) => (
                                    <React.Fragment key={summary.conversation?._id || summary.user.sub}>
                                        <Conversation
                                            user={summary.user}
                                            lastMessage={summary.lastMessage}
                                            unreadCount={summary.unreadCount}
                                            conversationUpdatedAt={summary.updatedAt}
                                            conversationId={summary.conversation?._id}
                                        />
                                    </React.Fragment>
                                ))}
                            </>
                        )}

                        {startChatUsers.length > 0 && (
                            <>
                                <SectionHeader>
                                    <SectionTitle>Start new chat</SectionTitle>
                                    <SectionCount>{startChatUsers.length}</SectionCount>
                                </SectionHeader>
                                {startChatUsers.map((user) => (
                                    <React.Fragment key={user.sub}>
                                        <Conversation user={user} />
                                    </React.Fragment>
                                ))}
                            </>
                        )}
                    </>
                )
            )}
        </Component>
    );
};

export default Conversations;
