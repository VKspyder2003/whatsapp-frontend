import { useCallback, useState, useEffect, useContext, useRef } from "react";
import { Box, styled, Typography } from "@mui/material";
import { VisibilityOff } from "@mui/icons-material";
import { toast } from "react-toastify";

import { AccountContext } from '../../../context/AccountProvider';
import {
    TYPING_HEARTBEAT_INTERVAL_MS,
    TYPING_INACTIVITY_DEBOUNCE_MS
} from '../../../utils/typing-utils';
import {
    deleteMessageForEveryone,
    deleteMessageForMe,
    getMessages,
    markMessagesRead,
    newMessage,
    uploadFile
} from "../../../service/api";
import { isTransientColdStartError } from "../../../service/backend-readiness";
import {
    applyDeleteForEveryoneToMessage,
    applyDeleteForMeToMessage,
    applyDeletionEventToMessages,
    applyServerDeletedMessage,
    isIncognitoMessage
} from "../../../utils/message-deletion";
import { tokens } from "../../../theme/theme";

import Footer from "./Footer";
import Loader from "../../Loader/Loader";
import Message from "./Message";
import NewChat from "./NewChat";
import DeleteMessageConfirmationModal from "../../modals/DeleteMessageConfirmationModal";

const Wrapper = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    backgroundColor: isIncognito ? tokens.incognito.canvas : tokens.colors.chatCanvas,
    backgroundImage: `radial-gradient(${isIncognito ? tokens.incognito.canvasDot : 'rgba(15, 23, 42, 0.045)'} 1px, transparent 1px)`,
    backgroundSize: '20px 20px',
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    transition: tokens.transitions.base,
}));

const IncognitoBanner = styled(Box)(({ theme }) => ({
    backgroundColor: tokens.incognito.bannerBg,
    color: tokens.incognito.bannerText,
    borderBottom: `1px solid ${tokens.incognito.bannerBorder}`,
    padding: '7px 16px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    fontSize: '12.5px',
    fontWeight: 500,
    lineHeight: 1.35,
    textAlign: 'center',
    flexShrink: 0,
    [theme.breakpoints.down('sm')]: {
        padding: '6px 10px',
        gap: '6px',
        fontSize: '11.5px',
    },
}));

const Component = styled(Box)(({ theme }) => ({
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    overflowX: 'hidden',
    overscrollBehavior: 'contain',
    padding: '18px 44px 22px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    [theme.breakpoints.down('md')]: {
        padding: '14px 18px 16px',
    },
    [theme.breakpoints.down('sm')]: {
        padding: '12px 10px 14px',
    },
}));

const MessagesInner = styled(Box)`
    width: 100%;
    max-width: 920px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
`;

const Container = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isOwn'
})(({ isOwn }) => ({
    width: '100%',
    minWidth: 0,
    display: 'flex',
    justifyContent: isOwn ? 'flex-end' : 'flex-start',
    alignItems: 'flex-start'
}));

const DateSeparator = styled(Box)`
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 14px 0 8px;
`;

const DateBadge = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    backgroundColor: isIncognito ? tokens.incognito.dateBadgeBg : 'rgba(255, 255, 255, 0.92)',
    color: isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary,
    border: `1px solid ${isIncognito ? tokens.incognito.dateBadgeBorder : tokens.colors.border}`,
    boxShadow: tokens.shadows.xs,
    borderRadius: tokens.radii.pill,
    padding: '3px 12px',
    fontSize: '11.5px',
    fontWeight: 600,
}));

const Messages = ({ person, conversation, messages, setMessages, isIncognito }) => {
    const [value, setValue] = useState('');
    const [file, setFile] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [sendError, setSendError] = useState('');
    const [pendingDeleteForEveryone, setPendingDeleteForEveryone] = useState(null);
    const [isDeletingMessage, setIsDeletingMessage] = useState(false);

    const scrollRef = useRef();
    const activeChatRef = useRef({});
    const isSendingRef = useRef(false);
    const uploadedAttachmentRef = useRef(null);
    const messagesRef = useRef(messages);
    const typingActiveRef = useRef(false);
    const typingConvIdRef = useRef(null);
    const typingInactivityTimerRef = useRef(null);
    const typingHeartbeatIntervalRef = useRef(null);
    const lastReconnectSyncRef = useRef(0);

    const {
        account,
        socket,
        setLastSentMessage,
        setReadSyncEvent,
        setMessageDeletionEvent,
        emitTypingEvent,
        reportBackendTransientFailure,
        socketReconnectCount
    } = useContext(AccountContext);
    const conversationId = conversation?._id;

    const clearTypingTimers = useCallback(() => {
        if (typingInactivityTimerRef.current) {
            clearTimeout(typingInactivityTimerRef.current);
            typingInactivityTimerRef.current = null;
        }
        if (typingHeartbeatIntervalRef.current) {
            clearInterval(typingHeartbeatIntervalRef.current);
            typingHeartbeatIntervalRef.current = null;
        }
    }, []);

    const dispatchTyping = useCallback((eventName, targetConversationId) => {
        if (!targetConversationId) {
            return;
        }
        emitTypingEvent?.(eventName, targetConversationId);
    }, [emitTypingEvent]);

    const stopTyping = useCallback((targetConversationId) => {
        const effectiveConvId = targetConversationId || typingConvIdRef.current;
        clearTypingTimers();
        if (typingActiveRef.current && effectiveConvId) {
            typingActiveRef.current = false;
            typingConvIdRef.current = null;
            dispatchTyping('typing:stop', effectiveConvId);
        } else {
            typingActiveRef.current = false;
            typingConvIdRef.current = null;
        }
    }, [clearTypingTimers, dispatchTyping]);

    const handleComposerChange = useCallback((nextValue) => {
        setValue(nextValue);

        const activeConvId = conversation?._id;
        if (!activeConvId) {
            return;
        }

        const hasText = typeof nextValue === 'string' && nextValue.trim().length > 0;
        if (!hasText) {
            if (typingActiveRef.current) {
                stopTyping(typingConvIdRef.current || activeConvId);
            }
            return;
        }

        if (!typingActiveRef.current || typingConvIdRef.current !== activeConvId) {
            if (typingActiveRef.current && typingConvIdRef.current && typingConvIdRef.current !== activeConvId) {
                stopTyping(typingConvIdRef.current);
            }
            typingActiveRef.current = true;
            typingConvIdRef.current = activeConvId;
            dispatchTyping('typing:start', activeConvId);

            if (typingHeartbeatIntervalRef.current) {
                clearInterval(typingHeartbeatIntervalRef.current);
            }
            typingHeartbeatIntervalRef.current = setInterval(() => {
                if (typingActiveRef.current && typingConvIdRef.current === activeConvId) {
                    dispatchTyping('typing:heartbeat', activeConvId);
                }
            }, TYPING_HEARTBEAT_INTERVAL_MS);
        }

        if (typingInactivityTimerRef.current) {
            clearTimeout(typingInactivityTimerRef.current);
        }
        typingInactivityTimerRef.current = setTimeout(() => {
            stopTyping(activeConvId);
        }, TYPING_INACTIVITY_DEBOUNCE_MS);
    }, [conversation?._id, dispatchTyping, stopTyping]);

    useEffect(() => {
        return () => {
            stopTyping(conversationId);
        };
    }, [conversationId, stopTyping]);

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (typeof document !== 'undefined' && document.hidden) {
                stopTyping(conversationId);
            }
        };

        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', handleVisibilityChange);
            return () => {
                document.removeEventListener('visibilitychange', handleVisibilityChange);
            };
        }
        return undefined;
    }, [conversationId, stopTyping]);

    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);

    useEffect(() => {
        activeChatRef.current = {
            accountSub: account?.sub,
            personSub: person?.sub,
            conversationId
        };
    }, [account?.sub, person?.sub, conversationId]);

    useEffect(() => {
        const handleIncoming = (data) => {
            const { accountSub, personSub } = activeChatRef.current;
            const isCurrentConversation = data.senderId === personSub && data.receiverId === accountSub;

            if (isCurrentConversation) {
                setMessages((prev) => {
                    if (data._id && prev.some((msg) => msg._id === data._id)) {
                        return prev;
                    }
                    return [
                        ...prev,
                        {
                            ...data,
                            createdAt: data.createdAt || Date.now()
                        }
                    ];
                });

                if (data.conversationId && !data.isIncognito) {
                    markMessagesRead({
                        conversationId: data.conversationId,
                        receiverId: accountSub
                    })
                        .then(() => {
                            setReadSyncEvent?.({
                                type: 'confirmed',
                                partnerSub: data.senderId,
                                conversationId: data.conversationId,
                                token: `msg-${data._id || Date.now()}-${Math.random()}`
                            });
                        })
                        .catch((readError) => {
                            console.error('Failed to mark incoming message as read:', readError);
                            setReadSyncEvent?.({
                                type: 'failed',
                                partnerSub: data.senderId,
                                conversationId: data.conversationId,
                                minUnreadCount: 1,
                                token: `msg-fail-${data._id || Date.now()}-${Math.random()}`
                            });
                        });
                }
            }
        };

        const handleSocketMessageDeleted = (deletionEvent) => {
            const { accountSub, conversationId: activeConversationId } = activeChatRef.current;
            if (!deletionEvent || !accountSub) return;

            const eventConvId = deletionEvent.conversationId;
            if (activeConversationId && eventConvId && eventConvId !== activeConversationId) {
                return;
            }

            setMessages((prev) => {
                const updated = applyDeletionEventToMessages(prev, deletionEvent, accountSub);
                if (updated !== prev) {
                    messagesRef.current = updated;
                }
                return updated;
            });
        };

        const handleSocketChatCleared = (clearEvent) => {
            const { accountSub, personSub, conversationId: activeConversationId } = activeChatRef.current;
            if (!clearEvent || !accountSub || clearEvent.userSub !== accountSub) {
                return;
            }

            const matchesConv =
                (clearEvent.conversationId && activeConversationId && clearEvent.conversationId === activeConversationId) ||
                (!activeConversationId && clearEvent.partnerSub && clearEvent.partnerSub === personSub);

            if (!matchesConv) {
                return;
            }

            const clearedAtMs = clearEvent.clearedAt ? new Date(clearEvent.clearedAt).getTime() : Date.now();
            setMessages((prev) => {
                if (!Array.isArray(prev) || prev.length === 0) {
                    return prev;
                }
                const next = prev.filter((msg) => {
                    if (isIncognitoMessage(msg)) {
                        return true;
                    }
                    if (!Number.isNaN(clearedAtMs) && msg?.createdAt) {
                        const msgMs = new Date(msg.createdAt).getTime();
                        if (!Number.isNaN(msgMs) && msgMs > clearedAtMs) {
                            return true;
                        }
                    }
                    return false;
                });
                if (next.length === prev.length) {
                    return prev;
                }
                messagesRef.current = next;
                return next;
            });
        };

        const socketInstance = socket.current;
        socketInstance?.on('getMessage', handleIncoming);
        socketInstance?.on('messageDeleted', handleSocketMessageDeleted);
        socketInstance?.on('chatCleared', handleSocketChatCleared);
        return () => {
            socketInstance?.off('getMessage', handleIncoming);
            socketInstance?.off('messageDeleted', handleSocketMessageDeleted);
            socketInstance?.off('chatCleared', handleSocketChatCleared);
        };
    }, [socket, setMessages, setReadSyncEvent]);

    useEffect(() => {
        const getMessageDetails = async () => {
            try {
                if (conversationId) {
                    const data = await getMessages(conversationId);
                    setMessages(data || []);
                }
            } catch (error) {
                console.error('Failed to load messages:', error);
            } finally {
                setIsLoading(false);
            }
        };

        setIsLoading(true);
        setSendError('');
        setPendingDeleteForEveryone(null);
        if (conversationId) {
            getMessageDetails();
        } else {
            setIsLoading(false);
        }
    }, [person._id, conversationId, setMessages]);

    useEffect(() => {
        if (
            !conversationId ||
            !socketReconnectCount ||
            socketReconnectCount === lastReconnectSyncRef.current
        ) {
            return;
        }

        lastReconnectSyncRef.current = socketReconnectCount;
        let cancelled = false;

        getMessages(conversationId)
            .then((data) => {
                if (cancelled || !Array.isArray(data)) {
                    return;
                }
                setMessages((prev) => {
                    const serverIds = new Set(data.map((m) => m?._id).filter(Boolean));
                    const localEphemeral = (Array.isArray(prev) ? prev : []).filter(
                        (m) => isIncognitoMessage(m) && (!m?._id || !serverIds.has(m._id))
                    );
                    return [...data, ...localEphemeral];
                });
            })
            .catch((error) => {
                console.error('Failed to resync messages after reconnect:', error);
            });

        return () => {
            cancelled = true;
        };
    }, [conversationId, socketReconnectCount, setMessages]);

    useEffect(() => {
        scrollRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const handleSelectFile = (selectedFile) => {
        setFile(selectedFile);
        uploadedAttachmentRef.current = null;
        setSendError('');
    };

    const handleRemoveFile = () => {
        setFile(null);
        uploadedAttachmentRef.current = null;
        setSendError('');
    };

    const sendText = async (event) => {
        const isEnter = event === 'send' || event?.key === 'Enter' || event?.keyCode === 13 || event?.which === 13;
        if (!isEnter || isSendingRef.current) {
            return;
        }

        const trimmedValue = value?.trim() || '';
        const isFileMessage = Boolean(file);

        if (!isFileMessage && trimmedValue === '') {
            return;
        }

        isSendingRef.current = true;
        setIsSending(true);
        setSendError('');

        try {
            let attachmentMetadata = null;

            if (isFileMessage) {
                attachmentMetadata = uploadedAttachmentRef.current;

                if (!attachmentMetadata) {
                    setIsUploading(true);
                    const formData = new FormData();
                    formData.append('name', file.name);
                    formData.append('file', file);

                    const uploadResponse = await uploadFile(formData);
                    const rawUpload = uploadResponse?.data;
                    const normalizedUpload = typeof rawUpload === 'string'
                        ? {
                            url: rawUpload,
                            filename: file.name,
                            mimeType: file.type,
                            size: file.size
                        }
                        : rawUpload && typeof rawUpload === 'object' && rawUpload.url
                            ? {
                                fileId: rawUpload.fileId,
                                url: rawUpload.url,
                                filename: rawUpload.filename || file.name,
                                mimeType: rawUpload.mimeType || file.type,
                                size: typeof rawUpload.size === 'number' ? rawUpload.size : file.size
                            }
                            : null;

                    if (!normalizedUpload?.url) {
                        throw new Error('Unable to upload attachment. Please try again.');
                    }

                    attachmentMetadata = normalizedUpload;
                    uploadedAttachmentRef.current = attachmentMetadata;
                    setIsUploading(false);
                }
            }

            const message = {
                senderId: account.sub,
                receiverId: person.sub,
                conversationId: conversation?._id,
                type: isFileMessage ? 'file' : 'text',
                text: isFileMessage ? trimmedValue : trimmedValue,
                ...(isFileMessage && attachmentMetadata ? { attachment: attachmentMetadata } : {}),
                createdAt: Date.now(),
                isIncognito
            };

            if (isIncognito) {
                message._id = `local-${Date.now()}`;
            }

            if (!isIncognito) {
                const response = await newMessage(message);
                const savedMessage = response?.data;
                if (!savedMessage) {
                    throw new Error('Failed to send message.');
                }
                stopTyping(conversation?._id);
                socket.current?.emit('sendMessage', savedMessage);
                setMessages((prev) => [...prev, savedMessage]);
                setLastSentMessage?.(savedMessage);
            } else {
                stopTyping(conversation?._id);
                socket.current?.emit('sendMessage', message);
                setMessages((prev) => [...prev, message]);
            }

            setValue('');
            setFile(null);
            uploadedAttachmentRef.current = null;
        } catch (error) {
            console.error('Failed to send message:', error);
            if (isTransientColdStartError(error)) {
                reportBackendTransientFailure?.();
            }
            const errorMessage = error?.message || 'Failed to send message. Please try again.';
            setSendError(errorMessage);
            toast.error(errorMessage);
        } finally {
            setIsUploading(false);
            isSendingRef.current = false;
            setIsSending(false);
        }
    };

    const executeMessageDeletion = async (targetMessage, mode) => {
        if (
            !targetMessage?._id ||
            !account?.sub ||
            isIncognito ||
            isIncognitoMessage(targetMessage) ||
            isDeletingMessage
        ) {
            return;
        }

        if (mode === 'deleteForEveryone' && targetMessage.senderId !== account.sub) {
            return;
        }

        const previousMessages = messagesRef.current || [];
        const optimisticMessage = mode === 'deleteForEveryone'
            ? applyDeleteForEveryoneToMessage(targetMessage, account.sub)
            : applyDeleteForMeToMessage(targetMessage, account.sub);
        const optimisticMessages = previousMessages.map((msg) =>
            msg._id === targetMessage._id ? optimisticMessage : msg
        );

        messagesRef.current = optimisticMessages;
        setMessages(optimisticMessages);
        setMessageDeletionEvent?.({
            conversationId: targetMessage.conversationId || conversation?._id || null,
            partnerSub: person?.sub || null,
            messageId: targetMessage._id,
            mode,
            deletedMessage: optimisticMessage,
            remainingMessages: optimisticMessages,
            token: `del-opt-${targetMessage._id}-${Date.now()}-${Math.random()}`
        });

        setIsDeletingMessage(true);
        try {
            const serverDto = mode === 'deleteForEveryone'
                ? await deleteMessageForEveryone(targetMessage._id)
                : await deleteMessageForMe(targetMessage._id);

            const confirmedMessage = serverDto && serverDto._id
                ? applyServerDeletedMessage(targetMessage, serverDto)
                : optimisticMessage;

            const confirmedMessages = (messagesRef.current || []).map((msg) =>
                msg._id === targetMessage._id ? confirmedMessage : msg
            );

            messagesRef.current = confirmedMessages;
            setMessages(confirmedMessages);

            setMessageDeletionEvent?.({
                conversationId: confirmedMessage.conversationId || conversation?._id || null,
                partnerSub: person?.sub || null,
                messageId: targetMessage._id,
                mode,
                deletedMessage: confirmedMessage,
                remainingMessages: confirmedMessages,
                token: `del-${targetMessage._id}-${Date.now()}-${Math.random()}`
            });
        } catch (error) {
            // Roll back optimistic deletion in both chat pane and sidebar on failure.
            messagesRef.current = previousMessages;
            setMessages(previousMessages);
            setMessageDeletionEvent?.({
                conversationId: targetMessage.conversationId || conversation?._id || null,
                partnerSub: person?.sub || null,
                messageId: targetMessage._id,
                mode,
                isRollback: true,
                rollbackMessages: previousMessages,
                token: `del-rollback-${targetMessage._id}-${Date.now()}-${Math.random()}`
            });
            console.error('Failed to delete message:', error?.message || error);
            toast?.error?.(error?.message || 'Unable to delete message. Please try again.');
        } finally {
            setIsDeletingMessage(false);
            if (mode === 'deleteForEveryone') {
                setPendingDeleteForEveryone(null);
            }
        }
    };

    const handleDeleteForMe = (targetMessage) => {
        executeMessageDeletion(targetMessage, 'deleteForMe');
    };

    const handleRequestDeleteForEveryone = (targetMessage) => {
        if (
            !targetMessage?._id ||
            !account?.sub ||
            isIncognito ||
            isIncognitoMessage(targetMessage) ||
            targetMessage.senderId !== account.sub
        ) {
            return;
        }
        setPendingDeleteForEveryone(targetMessage);
    };

    const getDateSeparator = (messageDate) => {
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const msgDate = new Date(messageDate);
        const isToday = msgDate.toDateString() === today.toDateString();
        const isYesterday = msgDate.toDateString() === yesterday.toDateString();

        if (isToday) return 'Today';
        if (isYesterday) return 'Yesterday';
        return msgDate.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: msgDate.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
        });
    };

    const renderMessagesWithDateSeparators = () => {
        let lastDate = null;
        const result = [];

        messages.forEach((message, index) => {
            const currentDate = new Date(message.createdAt).toDateString();

            if (currentDate !== lastDate) {
                result.push(
                    <DateSeparator key={`date-${currentDate}`}>
                        <DateBadge variant="caption" isIncognito={isIncognito}>
                            {getDateSeparator(message.createdAt)}
                        </DateBadge>
                    </DateSeparator>
                );
                lastDate = currentDate;
            }

            const isOwn = account.sub === message.senderId;

            result.push(
                <Container ref={index === messages.length - 1 ? scrollRef : null} key={message?._id || index} isOwn={isOwn}>
                    <Message
                        message={message}
                        isIncognito={isIncognito}
                        onDeleteForMe={handleDeleteForMe}
                        onRequestDeleteForEveryone={handleRequestDeleteForEveryone}
                    />
                </Container>
            );
        });

        return result;
    };

    return (
        <Wrapper
            isIncognito={isIncognito}
            data-testid="messages-wrapper"
            data-chat-theme={isIncognito ? 'incognito' : 'normal'}
        >
            {isIncognito && (
                <IncognitoBanner data-testid="incognito-banner" role="status">
                    <VisibilityOff sx={{ fontSize: 15, color: tokens.incognito.accent, flexShrink: 0 }} />
                    <span>Incognito mode is on. Messages in this conversation are temporary.</span>
                </IncognitoBanner>
            )}
            {isLoading ? (
                <Box style={{ flex: 1, minHeight: 0, display: "flex" }}>
                    <Loader fill isIncognito={isIncognito} message={`Loading messages with ${person.name}...`} />
                </Box>
            ) : messages.length > 0 ? (
                <Component data-testid="messages-scroll-container">
                    <MessagesInner>
                        {renderMessagesWithDateSeparators()}
                    </MessagesInner>
                </Component>
            ) : (
                <NewChat isIncognito={isIncognito} />
            )}
            <Footer
                sendText={sendText}
                setValue={handleComposerChange}
                value={value}
                file={file}
                onSelectFile={handleSelectFile}
                onRemoveFile={handleRemoveFile}
                isUploading={isUploading}
                isSending={isSending}
                sendError={sendError}
                onClearSendError={() => setSendError('')}
                isIncognito={isIncognito}
            />
            <DeleteMessageConfirmationModal
                open={Boolean(pendingDeleteForEveryone)}
                isSubmitting={isDeletingMessage}
                isIncognito={isIncognito}
                onCancel={() => setPendingDeleteForEveryone(null)}
                onConfirm={() => {
                    if (pendingDeleteForEveryone) {
                        executeMessageDeletion(pendingDeleteForEveryone, 'deleteForEveryone');
                    }
                }}
            />
        </Wrapper>
    );
};

export default Messages;
