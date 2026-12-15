import { useCallback, useContext, useState, useEffect } from "react";
import { Box, Button, styled } from "@mui/material";

import { AccountContext } from "../../../context/AccountProvider";
import { getConversation, markMessagesRead, setConversation as createConversation } from "../../../service/api";
import { tokens } from "../../../theme/theme";

import ChatHeader from "./ChatHeader";
import Messages from "./Messages";
import Loader from "../../Loader/Loader";

const Container = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    minHeight: 0,
    minWidth: 0,
    overflow: 'hidden',
    backgroundColor: isIncognito ? tokens.incognito.canvas : tokens.colors.chatCanvas,
    transition: tokens.transitions.base,
}));

const LoadingArea = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    flex: 1,
    minHeight: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: isIncognito ? tokens.incognito.canvas : tokens.colors.chatCanvas,
    backgroundImage: `radial-gradient(${isIncognito ? tokens.incognito.canvasDot : 'rgba(15, 23, 42, 0.045)'} 1px, transparent 1px)`,
    backgroundSize: '20px 20px',
    transition: tokens.transitions.base,
}));

const ReadSyncBanner = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    backgroundColor: isIncognito ? tokens.incognito.bannerBg : tokens.colors.warningSoft,
    color: isIncognito ? tokens.incognito.bannerText : tokens.colors.textPrimary,
    borderBottom: `1px solid ${isIncognito ? tokens.incognito.bannerBorder : tokens.colors.warningBorder}`,
    padding: '6px 16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    fontSize: '12.5px',
    flexShrink: 0,
    [theme.breakpoints.down('sm')]: {
        padding: '6px 10px',
        gap: '8px',
        fontSize: '12px',
    },
}));

const ChatBox = () => {
    const {
        person,
        setPerson,
        account,
        socket,
        setReadConversationId,
        setReadSyncEvent,
        socketReconnectCount
    } = useContext(AccountContext);

    const [conversation, setConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [isIncognito, setIsIncognito] = useState(false);
    const [isConversationLoading, setIsConversationLoading] = useState(false);
    const [readSyncError, setReadSyncError] = useState('');
    const [isRetryingReadSync, setIsRetryingReadSync] = useState(false);

    useEffect(() => {
        return () => {
            setReadConversationId?.(null);
        };
    }, [person?.sub, setReadConversationId]);

    useEffect(() => {
        const socketInstance = socket.current;

        if (!socketInstance || !account?.sub || !person?.sub) return;

        const payload = { senderId: account.sub, receiverId: person.sub };
        socketInstance.emit('getIncognitoState', payload);

        const handleIncognitoUpdate = ({ participants, isIncognito: nextIncognitoState }) => {
            const isCurrentConversation = participants?.includes(account.sub) && participants?.includes(person.sub);

            if (isCurrentConversation) {
                setIsIncognito(Boolean(nextIncognitoState));
            }
        };

        socketInstance.on('incognitoUpdated', handleIncognitoUpdate);

        return () => {
            socketInstance.off('incognitoUpdated', handleIncognitoUpdate);
        };
    }, [account?.sub, person?.sub, socket, socketReconnectCount]);

    useEffect(() => {
        const socketInstance = socket?.current;
        if (!socketInstance || !conversation?._id) return;

        const handleConversationDeleted = (event) => {
            if (!event?.conversationId || event.conversationId !== conversation._id) {
                return;
            }
            setMessages([]);
            setConversation(null);
            setReadConversationId?.(null);
            setPerson?.({});
        };

        socketInstance.on('conversationDeleted', handleConversationDeleted);
        return () => {
            socketInstance.off('conversationDeleted', handleConversationDeleted);
        };
    }, [conversation?._id, socket, setPerson, setReadConversationId]);

    useEffect(() => {
        let isMounted = true;
        let markReadDispatched = false;
        const targetPartnerSub = person?.sub;
        const targetAccountSub = account?.sub;

        const getConversationDetails = async () => {
            if (!targetAccountSub || !targetPartnerSub) {
                return;
            }

            setIsConversationLoading(true);
            setMessages([]);
            setIsIncognito(false);
            setReadSyncError('');

            try {
                const members = { senderId: targetAccountSub, receiverId: targetPartnerSub };
                let data = await getConversation(members);

                if (!data?._id) {
                    await createConversation(members);
                    data = await getConversation(members);
                }

                if (isMounted) {
                    setConversation(data || {});
                }

                if (data?._id && isMounted) {
                    markReadDispatched = true;
                    try {
                        await markMessagesRead({
                            conversationId: data._id,
                            receiverId: targetAccountSub
                        });
                        if (isMounted) {
                            setReadConversationId?.(data._id);
                            setReadSyncError('');
                        }
                        setReadSyncEvent?.({
                            type: 'confirmed',
                            partnerSub: targetPartnerSub,
                            conversationId: data._id,
                            token: `open-${data._id}-${Date.now()}`
                        });
                    } catch (readError) {
                        console.error('Failed to mark messages as read:', readError);
                        if (isMounted) {
                            setReadConversationId?.(null);
                            setReadSyncError(readError?.message || 'Unable to mark messages as read.');
                        }
                        setReadSyncEvent?.({
                            type: 'failed',
                            partnerSub: targetPartnerSub,
                            conversationId: data._id,
                            minUnreadCount: 0,
                            token: `open-fail-${data._id}-${Date.now()}`
                        });
                    }
                }
            } catch (error) {
                console.error('Failed to prepare conversation:', error);
                if (isMounted) {
                    setConversation({});
                    setReadSyncError(error?.message || 'Unable to mark messages as read.');
                }
                setReadSyncEvent?.({
                    type: 'failed',
                    partnerSub: targetPartnerSub,
                    minUnreadCount: 0,
                    token: `prep-fail-${targetPartnerSub}-${Date.now()}`
                });
            } finally {
                if (isMounted) {
                    setIsConversationLoading(false);
                }
            }
        };

        getConversationDetails();

        return () => {
            isMounted = false;
            if (targetPartnerSub && !markReadDispatched) {
                setReadSyncEvent?.({
                    type: 'cancelled',
                    partnerSub: targetPartnerSub,
                    token: `cancel-${targetPartnerSub}-${Date.now()}`
                });
            }
        };
    }, [account?.sub, person?.sub, setReadConversationId, setReadSyncEvent]);

    const handleRetryMarkRead = useCallback(async () => {
        if (!conversation?._id || !account?.sub || !person?.sub) {
            return;
        }

        setIsRetryingReadSync(true);
        try {
            await markMessagesRead({
                conversationId: conversation._id,
                receiverId: account.sub
            });
            setReadSyncError('');
            setReadConversationId?.(conversation._id);
            setReadSyncEvent?.({
                type: 'confirmed',
                partnerSub: person.sub,
                conversationId: conversation._id,
                token: `retry-${conversation._id}-${Date.now()}`
            });
        } catch (error) {
            console.error('Retry markMessagesRead failed:', error);
            setReadSyncError(error?.message || 'Unable to mark messages as read.');
        } finally {
            setIsRetryingReadSync(false);
        }
    }, [account?.sub, conversation?._id, person?.sub, setReadConversationId, setReadSyncEvent]);

    return (
        <Container
            isIncognito={isIncognito}
            data-testid="active-chat-container"
            data-chat-theme={isIncognito ? 'incognito' : 'normal'}
            data-incognito={isIncognito ? 'true' : 'false'}
        >
            <ChatHeader
                person={person}
                conversation={conversation}
                messages={messages}
                setMessages={setMessages}
                isIncognito={isIncognito}
                setIsIncognito={setIsIncognito}
            />
            {readSyncError && (
                <ReadSyncBanner role="alert" isIncognito={isIncognito}>
                    <span>{readSyncError}</span>
                    {conversation?._id && (
                        <Button
                            size="small"
                            variant="text"
                            onClick={handleRetryMarkRead}
                            disabled={isRetryingReadSync}
                            sx={{
                                minWidth: 'auto',
                                fontWeight: 600,
                                color: isIncognito ? tokens.incognito.accent : tokens.colors.primaryDark,
                                flexShrink: 0,
                            }}
                        >
                            {isRetryingReadSync ? 'Retrying...' : 'Retry'}
                        </Button>
                    )}
                </ReadSyncBanner>
            )}
            {isConversationLoading ? (
                <LoadingArea isIncognito={isIncognito}>
                    <Loader fill isIncognito={isIncognito} message={`Opening chat with ${person.name}...`} />
                </LoadingArea>
            ) : (
                <Messages
                    person={person}
                    conversation={conversation}
                    messages={messages}
                    setMessages={setMessages}
                    isIncognito={isIncognito}
                />
            )}
        </Container>
    );
};

export default ChatBox;
