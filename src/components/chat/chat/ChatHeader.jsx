import { useCallback, useContext, useState, useEffect } from "react";
import { keyframes } from "@mui/system";
import {
    Box,
    Typography,
    styled,
    Menu,
    MenuItem,
    Divider,
    ListItemIcon,
    ListItemText,
    IconButton,
    Tooltip,
    Chip
} from "@mui/material";
import {
    ArrowBack,
    MoreVert,
    Visibility,
    VisibilityOff,
    Person,
    DeleteOutline,
    VolumeOff,
    Flag
} from "@mui/icons-material";

import { defaultProfilePicture } from "../../../constants/data";
import { AccountContext } from "../../../context/AccountProvider";
import { getProfilePictureUrl, setFallbackImage } from "../../../utils/common-utils";
import { clearConversation } from "../../../service/api";
import { isIncognitoMessage } from "../../../utils/message-deletion";
import { getTypingUsersForConversation } from "../../../utils/typing-utils";
import { tokens } from "../../../theme/theme";

import ProfileModal from "../../modals/ProfileModal";
import ClearChatConfirmationModal from "../../modals/ClearChatConfirmationModal";

import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

const Header = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    height: tokens.layout.headerHeight,
    minHeight: tokens.layout.headerHeight,
    backgroundColor: isIncognito ? tokens.incognito.headerBg : tokens.colors.surface,
    display: 'flex',
    padding: '0 16px',
    alignItems: 'center',
    gap: '10px',
    borderBottom: `1px solid ${isIncognito ? tokens.incognito.headerBorder : tokens.colors.border}`,
    boxShadow: tokens.shadows.xs,
    flexShrink: 0,
    zIndex: 2,
    transition: tokens.transitions.base,
    [theme.breakpoints.down('md')]: {
        height: 'calc(56px + env(safe-area-inset-top, 0px))',
        minHeight: '56px',
        padding: 'env(safe-area-inset-top, 0px) 8px 0 6px',
        gap: '6px',
    },
}));

const BackButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    display: 'none',
    width: 34,
    height: 34,
    flexShrink: 0,
    color: isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary,
    [theme.breakpoints.down('md')]: {
        display: 'inline-flex',
    },
    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.menuHover : tokens.colors.surfaceMuted,
        color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
    },
}));

const ContactTrigger = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    minWidth: 0,
    flex: 1,
    cursor: 'pointer',
    padding: '4px 8px 4px 4px',
    borderRadius: tokens.radii.md,
    transition: tokens.transitions.fast,
    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.menuHover : tokens.colors.surfaceMuted,
    },
    [theme.breakpoints.down('sm')]: {
        gap: '8px',
        padding: '4px',
    },
}));

const Image = styled('img', {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    width: 40,
    height: 40,
    objectFit: 'cover',
    borderRadius: '50%',
    flexShrink: 0,
    border: `1px solid ${isIncognito ? tokens.incognito.headerBorder : tokens.colors.border}`,
    [theme.breakpoints.down('sm')]: {
        width: 36,
        height: 36,
    },
}));

const Name = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    fontSize: '15px',
    fontWeight: 600,
    color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
    lineHeight: 1.25,
}));

const typingDotBounce = keyframes`
    0%, 60%, 100% {
        transform: translateY(0);
        opacity: 0.35;
    }
    30% {
        transform: translateY(-2px);
        opacity: 1;
    }
`;

const Status = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isOnline' && prop !== 'isIncognito'
})(({ isOnline, isIncognito }) => ({
    fontSize: '12px',
    color: isIncognito
        ? (isOnline ? tokens.incognito.accent : tokens.incognito.textSecondary)
        : (isOnline ? tokens.colors.primary : tokens.colors.textMuted),
    fontWeight: 500,
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    lineHeight: 1.25,
    minHeight: '16px',

    ...(isOnline && {
        '&::before': {
            content: '""',
            width: '7px',
            height: '7px',
            backgroundColor: tokens.colors.online,
            borderRadius: '50%',
            flexShrink: 0,
        }
    })
}));

const TypingSubtitle = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    fontSize: '12px',
    color: isIncognito ? tokens.incognito.accent : tokens.colors.primary,
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    lineHeight: 1.25,
    minHeight: '16px',
}));

const TypingDots = styled('span')`
    display: inline-flex;
    align-items: baseline;
`;

const TypingDot = styled('span', {
    shouldForwardProp: (prop) => prop !== 'delay'
})(({ delay }) => ({
    display: 'inline-block',
    animation: `${typingDotBounce} 1.2s infinite ease-in-out`,
    animationDelay: delay || '0s',
    '@media (prefers-reduced-motion: reduce)': {
        animation: 'none',
        opacity: 0.75,
    },
}));

const RightContainer = styled(Box)(({ theme }) => ({
    marginLeft: 'auto',
    display: 'flex',
    gap: '6px',
    alignItems: 'center',
    flexShrink: 0,
    [theme.breakpoints.down('sm')]: {
        gap: '2px',
    },
}));

const HeaderIconButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== 'active' && prop !== 'isIncognito',
})(({ active, isIncognito }) => ({
    width: 36,
    height: 36,
    color: isIncognito
        ? (active ? tokens.incognito.accent : tokens.incognito.textSecondary)
        : (active ? tokens.colors.primary : tokens.colors.textSecondary),
    backgroundColor: isIncognito
        ? (active ? tokens.incognito.accentSoft : 'transparent')
        : (active ? tokens.colors.primarySoft : 'transparent'),
    transition: tokens.transitions.fast,

    '&:hover': {
        backgroundColor: isIncognito
            ? tokens.incognito.menuHover
            : (active ? '#D5ECE7' : tokens.colors.surfaceMuted),
        color: isIncognito
            ? tokens.incognito.textPrimary
            : (active ? tokens.colors.primaryDark : tokens.colors.textPrimary),
    },
}));

const StyledMenu = styled(Menu, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    '& .MuiPaper-root': {
        borderRadius: tokens.radii.md,
        backgroundColor: isIncognito ? tokens.incognito.menuBg : tokens.colors.surface,
        border: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.border}`,
        boxShadow: tokens.shadows.popover,
        minWidth: '200px',
        maxWidth: 'calc(100vw - 24px)',
        padding: '4px 0',
        marginTop: '6px',
    }
}));

const MenuOption = styled(MenuItem, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    fontSize: '13.5px',
    fontWeight: 500,
    padding: '9px 14px',
    color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
    borderRadius: tokens.radii.sm,
    margin: '2px 6px',
    transition: tokens.transitions.fast,

    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.menuHover : tokens.colors.surfaceMuted,
    },

    '& .MuiListItemIcon-root': {
        minWidth: '34px',
        color: isIncognito ? tokens.incognito.accent : tokens.colors.primary,
    }
}));

const DangerMenuOption = styled(MenuItem, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    fontSize: '13.5px',
    fontWeight: 500,
    padding: '9px 14px',
    color: isIncognito ? tokens.incognito.danger : tokens.colors.danger,
    borderRadius: tokens.radii.sm,
    margin: '2px 6px',
    transition: tokens.transitions.fast,

    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.dangerSoft : tokens.colors.dangerSoft,
    },

    '& .MuiListItemIcon-root': {
        minWidth: '34px',
        color: isIncognito ? tokens.incognito.danger : tokens.colors.danger,
    }
}));

const ChatHeader = ({ person, conversation, messages, setMessages, isIncognito, setIsIncognito }) => {
    const url = getProfilePictureUrl(person, defaultProfilePicture);

    const { activeUsers, socket, account, setPerson, setChatClearedEvent, setConversationDeletedEvent, typingStates } = useContext(AccountContext);

    const [open, setOpen] = useState(null);
    const [isModalOpen, setModalOpen] = useState(false);
    const [showConfirmationModal, setShowConfirmationModal] = useState(false);

    const isUserOnline = Boolean(activeUsers?.find((user) => user.sub === person?.sub));
    const typingUsers = getTypingUsersForConversation(typingStates, conversation?._id, account?.sub);
    const isPartnerTyping = typingUsers.length > 0;

    const handleIncognitoUpdate = useCallback(({ participants, isIncognito: nextIncognitoState, changedBy }) => {
        if (!account?.sub || !person?.sub) return;
        const isCurrentConversation = participants?.includes(account.sub) && participants?.includes(person.sub);

        if (!isCurrentConversation) return;

        setIsIncognito(Boolean(nextIncognitoState));

        if (!changedBy) return;

        const actor = changedBy === account.sub ? 'You' : person.name;
        const verb = nextIncognitoState ? 'enabled' : 'disabled';
        toast.info(`${actor} ${verb} incognito mode`);
    }, [account?.sub, person?.name, person?.sub, setIsIncognito]);

    useEffect(() => {
        const socketInstance = socket.current;
        socketInstance?.on('incognitoUpdated', handleIncognitoUpdate);
        return () => {
            socketInstance?.off('incognitoUpdated', handleIncognitoUpdate);
        };
    }, [socket, handleIncognitoUpdate]);

    const handleClick = (event) => {
        setOpen(event.currentTarget);
    };

    const handleClose = () => {
        setOpen(null);
    };

    const handleNameClick = () => {
        setModalOpen(true);
    };

    const handleCloseModal = () => {
        setModalOpen(false);
    };

    const clearChat = () => {
        setShowConfirmationModal(true);
    };

    const handleClearChat = async () => {
        const persistedMessages = (Array.isArray(messages) ? messages : []).filter(
            (msg) => !isIncognitoMessage(msg)
        );
        const targetConversationId =
            conversation?._id ||
            persistedMessages.find((msg) => msg?.conversationId)?.conversationId ||
            null;

        if (!targetConversationId || persistedMessages.length === 0) {
            toast.error('Chats are already empty');
            return;
        }

        const previousMessages = [...messages];
        const optimisticClearedAt = new Date().toISOString();

        // Keep ephemeral incognito messages untouched; clear persisted history optimistically.
        setMessages((prev) => (Array.isArray(prev) ? prev.filter((msg) => isIncognitoMessage(msg)) : []));
        setChatClearedEvent?.({
            conversationId: targetConversationId,
            partnerSub: person.sub,
            clearedAt: optimisticClearedAt,
            token: `clear-opt-${targetConversationId}-${Date.now()}-${Math.random()}`
        });

        try {
            const result = await clearConversation(targetConversationId);
            if (result?.conversationDeleted) {
                setMessages([]);
                setConversationDeletedEvent?.({
                    conversationId: result?.conversationId || targetConversationId,
                    partnerSub: person.sub,
                    reason: 'mutual-clear',
                    token: `conv-del-${targetConversationId}-${Date.now()}-${Math.random()}`
                });
                setPerson?.({});
                toast('Chats Cleared Successfully');
                return;
            }

            const confirmedClearedAt = result?.clearedAt || optimisticClearedAt;

            setChatClearedEvent?.({
                conversationId: result?.conversationId || targetConversationId,
                partnerSub: person.sub,
                clearedAt: confirmedClearedAt,
                confirmed: true,
                token: `clear-conf-${targetConversationId}-${Date.now()}-${Math.random()}`
            });
            toast('Chats Cleared Successfully');
        } catch (error) {
            setMessages(previousMessages);
            setChatClearedEvent?.({
                conversationId: targetConversationId,
                partnerSub: person.sub,
                isRollback: true,
                token: `clear-rollback-${targetConversationId}-${Date.now()}-${Math.random()}`
            });
            console.error('Error while clearing chat:', error);
            toast.error(error?.message || 'Failed to clear the chat. Please try again.');
        }
    };

    const toggleIncognito = () => {
        const newIncognitoState = !isIncognito;
        socket.current?.emit('setIncognito', {
            senderId: account.sub,
            receiverId: person.sub,
            isIncognito: newIncognitoState
        });
    };

    return (
        <Header
            isIncognito={isIncognito}
            data-testid="chat-header"
            data-chat-theme={isIncognito ? 'incognito' : 'normal'}
        >
            <BackButton
                aria-label="Back to chats"
                onClick={() => setPerson({})}
                size="small"
                isIncognito={isIncognito}
            >
                <ArrowBack fontSize="small" />
            </BackButton>

            <ContactTrigger
                isIncognito={isIncognito}
                onClick={handleNameClick}
                role="button"
                tabIndex={0}
                title="View Profile"
                onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleNameClick();
                    }
                }}
            >
                <Image
                    src={url}
                    alt={person.name || 'Contact'}
                    isIncognito={isIncognito}
                    onError={(event) => setFallbackImage(event, defaultProfilePicture)}
                    referrerPolicy="no-referrer"
                />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Name noWrap isIncognito={isIncognito}>{person.name}</Name>
                    {isPartnerTyping ? (
                        <TypingSubtitle
                            data-testid="typing-indicator"
                            aria-live="polite"
                            aria-label={`${person.name || 'Contact'} is typing`}
                            isIncognito={isIncognito}
                        >
                            <span>typing</span>
                            <TypingDots aria-hidden="true">
                                <TypingDot delay="0s">.</TypingDot>
                                <TypingDot delay="0.18s">.</TypingDot>
                                <TypingDot delay="0.36s">.</TypingDot>
                            </TypingDots>
                        </TypingSubtitle>
                    ) : (
                        <Status isOnline={isUserOnline} isIncognito={isIncognito}>
                            {isUserOnline ? 'Online' : 'Offline'}
                        </Status>
                    )}
                </Box>
            </ContactTrigger>

            <RightContainer>
                {isIncognito && (
                    <Chip
                        data-testid="incognito-header-badge"
                        size="small"
                        icon={<VisibilityOff sx={{ fontSize: '13px !important' }} />}
                        label="Incognito"
                        sx={{
                            display: 'inline-flex',
                            height: { xs: '22px', sm: '26px' },
                            fontSize: { xs: '11px', sm: '12px' },
                            fontWeight: 600,
                            bgcolor: tokens.incognito.accentSoft,
                            border: `1px solid ${tokens.incognito.accentBorder}`,
                            color: tokens.incognito.textPrimary,
                            '& .MuiChip-label': { px: { xs: 0.75, sm: 1 } },
                            '& .MuiChip-icon': { color: tokens.incognito.accent, ml: { xs: 0.5, sm: 0.75 } },
                        }}
                    />
                )}

                <Tooltip title={isIncognito ? "Turn off incognito mode" : "Turn on incognito mode"} arrow>
                    <HeaderIconButton
                        active={isIncognito}
                        isIncognito={isIncognito}
                        aria-label={isIncognito ? "Incognito Off" : "Incognito On"}
                        onClick={toggleIncognito}
                        size="small"
                    >
                        {isIncognito ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                    </HeaderIconButton>
                </Tooltip>

                <Tooltip title="More options" arrow>
                    <HeaderIconButton
                        aria-label="More Options"
                        isIncognito={isIncognito}
                        onClick={handleClick}
                        size="small"
                    >
                        <MoreVert fontSize="small" />
                    </HeaderIconButton>
                </Tooltip>

                <StyledMenu
                    anchorEl={open}
                    keepMounted
                    open={Boolean(open)}
                    onClose={handleClose}
                    isIncognito={isIncognito}
                    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                    transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                >
                    <MenuOption isIncognito={isIncognito} onClick={() => { handleNameClick(); handleClose(); }}>
                        <ListItemIcon>
                            <Person fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primaryTypographyProps={{ fontSize: '13.5px', fontWeight: 500 }}>
                            View Profile
                        </ListItemText>
                    </MenuOption>

                    <Divider sx={{ my: 0.5, mx: 1, borderColor: isIncognito ? tokens.incognito.menuBorder : tokens.colors.borderSubtle }} />

                    <MenuOption isIncognito={isIncognito} onClick={() => { toast.info('Notifications muted for 8 hours'); handleClose(); }}>
                        <ListItemIcon>
                            <VolumeOff fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primaryTypographyProps={{ fontSize: '13.5px', fontWeight: 500 }}>
                            Mute Notifications
                        </ListItemText>
                    </MenuOption>

                    <MenuOption isIncognito={isIncognito} onClick={() => { clearChat(); handleClose(); }}>
                        <ListItemIcon>
                            <DeleteOutline fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primaryTypographyProps={{ fontSize: '13.5px', fontWeight: 500 }}>
                            Clear Chat
                        </ListItemText>
                    </MenuOption>

                    <Divider sx={{ my: 0.5, mx: 1, borderColor: isIncognito ? tokens.incognito.menuBorder : tokens.colors.borderSubtle }} />

                    <DangerMenuOption isIncognito={isIncognito} onClick={() => { toast.info('Chat reported'); handleClose(); }}>
                        <ListItemIcon>
                            <Flag fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primaryTypographyProps={{ fontSize: '13.5px', fontWeight: 500 }}>
                            Report Chat
                        </ListItemText>
                    </DangerMenuOption>
                </StyledMenu>
            </RightContainer>

            <ProfileModal open={isModalOpen} handleClose={handleCloseModal} person={person} />
            <ToastContainer position="top-center" autoClose={3000} />
            <ClearChatConfirmationModal
                open={showConfirmationModal}
                isIncognito={isIncognito}
                handleClose={() => setShowConfirmationModal(false)}
                handleClearChat={handleClearChat}
            />
        </Header>
    );
};

export default ChatHeader;
