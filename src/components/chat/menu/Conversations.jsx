import React, { useCallback, useContext, useEffect, useState } from "react";
import { Box, Typography, styled } from '@mui/material';
import { SearchOff } from '@mui/icons-material';

import { getUserConversations, getUsers } from "../../../service/api";
import { AccountContext } from '../../../context/AccountProvider';
import { tokens } from '../../../theme/theme';

import Conversation from "./Conversation";
import Loader from "../../Loader/Loader";
import ErrorState from "../../common/ErrorState";

const Component = styled(Box)`
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 6px 0 12px;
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
    const [refreshKey, setRefreshKey] = useState(0);

    const { account, socket, newMessageFlag, updateMessage, readConversationId } = useContext(AccountContext);

    const loadUsers = useCallback(async () => {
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

            const normalizedSearch = text.trim().toLowerCase();
            const filterBySearch = (user) => user?.name?.toLowerCase().includes(normalizedSearch);

            setChatSummaries(conversationsData.filter((summary) => filterBySearch(summary.user)));
            setUsers(usersData.filter(filterBySearch));
        } catch (error) {
            setUsers([]);
            setChatSummaries([]);
            setError(error);
        } finally {
            setLoading(false);
        }
    }, [account.sub, text]);

    useEffect(() => {
        loadUsers();
    }, [loadUsers]);

    useEffect(() => {
        const socketInstance = socket.current;
        if (!socketInstance || !account?.sub) return;

        const updateConversationLocally = (message) => {
            if (message?.isIncognito) {
                return;
            }

            if (message?.receiverId === account.sub || message?.senderId === account.sub) {
                setChatSummaries((prev) =>
                    prev.map((summary) => {
                        const isRelevantConversation =
                            (summary.conversation?._id === message.conversationId) ||
                            ((message.senderId === summary.user?.sub || message.receiverId === summary.user?.sub) &&
                             (message.receiverId === account.sub || message.senderId === account.sub));

                        if (isRelevantConversation) {
                            return {
                                ...summary,
                                lastMessage: {
                                    text: message.text,
                                    createdAt: message.createdAt
                                },
                                updatedAt: message.createdAt,
                                unreadCount: message.senderId === account.sub ? 0 : (summary.unreadCount || 0)
                            };
                        }
                        return summary;
                    })
                );
            }
        };

        socketInstance.on('getMessage', updateConversationLocally);

        return () => {
            socketInstance.off('getMessage', updateConversationLocally);
        };
    }, [account?.sub, socket]);

    const historyUserIds = new Set(chatSummaries.map((summary) => summary.user?.sub));
    const startChatUsers = users
        .filter((user) => user.sub !== account.sub && !historyUserIds.has(user.sub))
        .sort((a, b) => a.name.localeCompare(b.name));
    const hasResults = chatSummaries.length > 0 || startChatUsers.length > 0;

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
                        {chatSummaries.length > 0 && (
                            <>
                                <SectionHeader>
                                    <SectionTitle>Your chats</SectionTitle>
                                    <SectionCount>{chatSummaries.length}</SectionCount>
                                </SectionHeader>
                                {chatSummaries.map((summary) => (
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
