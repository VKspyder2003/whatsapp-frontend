import { useState, useEffect, useContext, useRef } from "react";
import { Box, styled, Typography } from "@mui/material";
import { VisibilityOff } from "@mui/icons-material";
import { toast } from "react-toastify";

import { AccountContext } from '../../../context/AccountProvider';
import { getMessages, markMessagesRead, newMessage, uploadFile } from "../../../service/api";
import { tokens } from "../../../theme/theme";

import Footer from "./Footer";
import Loader from "../../Loader/Loader";
import Message from "./Message";
import NewChat from "./NewChat";

const Wrapper = styled(Box)`
    background-color: ${tokens.colors.chatCanvas};
    background-image: radial-gradient(rgba(15, 23, 42, 0.045) 1px, transparent 1px);
    background-size: 20px 20px;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
`;

const IncognitoBanner = styled(Box)`
    background-color: ${tokens.colors.incognitoBg};
    color: ${tokens.colors.incognitoText};
    padding: 7px 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    font-size: 12.5px;
    font-weight: 500;
    flex-shrink: 0;
`;

const Component = styled(Box)(({ theme }) => ({
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    padding: '18px 44px 22px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    [theme.breakpoints.down('md')]: {
        padding: '16px 20px 18px',
    },
    [theme.breakpoints.down('sm')]: {
        padding: '14px 12px 16px',
    },
}));

const MessagesInner = styled(Box)`
    width: 100%;
    max-width: 920px;
    display: flex;
    flex-direction: column;
    gap: 4px;
`;

const Container = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isOwn'
})(({ isOwn }) => ({
    width: '100%',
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

const DateBadge = styled(Typography)`
    background-color: rgba(255, 255, 255, 0.92);
    color: ${tokens.colors.textSecondary};
    border: 1px solid ${tokens.colors.border};
    box-shadow: ${tokens.shadows.xs};
    border-radius: ${tokens.radii.pill};
    padding: 3px 12px;
    font-size: 11.5px;
    font-weight: 600;
`;

const Messages = ({ person, conversation, messages, setMessages, isIncognito }) => {
    const [value, setValue] = useState('');
    const [file, setFile] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [sendError, setSendError] = useState('');

    const scrollRef = useRef();
    const activeChatRef = useRef({});
    const isSendingRef = useRef(false);
    const uploadedAttachmentRef = useRef(null);

    const { account, socket, setLastSentMessage, setReadSyncEvent } = useContext(AccountContext);

    useEffect(() => {
        activeChatRef.current = {
            accountSub: account?.sub,
            personSub: person?.sub
        };
    }, [account?.sub, person?.sub]);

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

        const socketInstance = socket.current;
        socketInstance?.on('getMessage', handleIncoming);
        return () => {
            socketInstance?.off('getMessage', handleIncoming);
        };
    }, [socket, setMessages, setReadSyncEvent]);

    const conversationId = conversation?._id;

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
        if (conversationId) {
            getMessageDetails();
        } else {
            setIsLoading(false);
        }
    }, [person._id, conversationId, setMessages]);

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
                socket.current?.emit('sendMessage', savedMessage);
                setMessages((prev) => [...prev, savedMessage]);
                setLastSentMessage?.(savedMessage);
            } else {
                socket.current?.emit('sendMessage', message);
                setMessages((prev) => [...prev, message]);
            }

            setValue('');
            setFile(null);
            uploadedAttachmentRef.current = null;
        } catch (error) {
            console.error('Failed to send message:', error);
            const errorMessage = error?.message || 'Failed to send message. Please try again.';
            setSendError(errorMessage);
            toast.error(errorMessage);
        } finally {
            setIsUploading(false);
            isSendingRef.current = false;
            setIsSending(false);
        }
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
                        <DateBadge variant="caption">
                            {getDateSeparator(message.createdAt)}
                        </DateBadge>
                    </DateSeparator>
                );
                lastDate = currentDate;
            }

            const isOwn = account.sub === message.senderId;

            result.push(
                <Container ref={index === messages.length - 1 ? scrollRef : null} key={message?._id || index} isOwn={isOwn}>
                    <Message message={message} />
                </Container>
            );
        });

        return result;
    };

    return (
        <Wrapper>
            {isIncognito && (
                <IncognitoBanner>
                    <VisibilityOff sx={{ fontSize: 15 }} />
                    <span>Incognito mode is on — messages here will not be saved to chat history.</span>
                </IncognitoBanner>
            )}
            {isLoading ? (
                <Box style={{ flex: 1, minHeight: 0, display: "flex" }}>
                    <Loader fill message={`Loading messages with ${person.name}...`} />
                </Box>
            ) : messages.length > 0 ? (
                <Component>
                    <MessagesInner>
                        {renderMessagesWithDateSeparators()}
                    </MessagesInner>
                </Component>
            ) : (
                <NewChat />
            )}
            <Footer
                sendText={sendText}
                setValue={setValue}
                value={value}
                file={file}
                onSelectFile={handleSelectFile}
                onRemoveFile={handleRemoveFile}
                isUploading={isUploading}
                isSending={isSending}
                sendError={sendError}
                onClearSendError={() => setSendError('')}
            />
        </Wrapper>
    );
};

export default Messages;
