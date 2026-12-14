import { useContext, useEffect, useState } from "react";
import {
    Box,
    IconButton,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
    Typography,
    styled
} from "@mui/material";
import {
    Block,
    DeleteOutline,
    DeleteSweep,
    GetApp,
    InsertDriveFile,
    MoreVert,
    PictureAsPdf
} from "@mui/icons-material";
import { toast } from "react-toastify";

import { downloadMedia, formatDate, formatFileSize, getMessageAttachmentInfo } from "../../../utils/common-utils";
import { getDeletedMessageLabel, getMessageDeletionActions } from "../../../utils/message-deletion";
import { AccountContext } from "../../../context/AccountProvider";
import { tokens } from "../../../theme/theme";
import AuthenticatedImage from "./AuthenticatedImage";

const IncomingBubble = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    position: 'relative',
    backgroundColor: isIncognito ? tokens.incognito.bubbleIncoming : tokens.colors.bubbleIncoming,
    border: `1px solid ${isIncognito ? tokens.incognito.bubbleIncomingBorder : tokens.colors.bubbleIncomingBorder}`,
    padding: '8px 12px 6px',
    maxWidth: '62%',
    minWidth: 0,
    width: 'fit-content',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    borderRadius: '14px 14px 14px 4px',
    boxShadow: tokens.shadows.xs,
    margin: '2px 0',
    transition: tokens.transitions.fast,
    [theme.breakpoints.down('md')]: {
        maxWidth: '78%',
    },
    [theme.breakpoints.down('sm')]: {
        maxWidth: '88%',
        padding: '7px 10px 6px',
    },
}));

const OutgoingBubble = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    position: 'relative',
    backgroundColor: isIncognito ? tokens.incognito.bubbleOutgoing : tokens.colors.bubbleOutgoing,
    border: `1px solid ${isIncognito ? tokens.incognito.bubbleOutgoingBorder : tokens.colors.bubbleOutgoingBorder}`,
    padding: '8px 12px 6px',
    maxWidth: '62%',
    minWidth: 0,
    width: 'fit-content',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    borderRadius: '14px 14px 4px 14px',
    boxShadow: tokens.shadows.xs,
    margin: '2px 0 2px auto',
    transition: tokens.transitions.fast,
    [theme.breakpoints.down('md')]: {
        maxWidth: '78%',
    },
    [theme.breakpoints.down('sm')]: {
        maxWidth: '88%',
        padding: '7px 10px 6px',
    },
}));

const MenuTriggerButton = styled(IconButton, {
    shouldForwardProp: (prop) => !['overMedia', 'isOpen', 'isIncognito'].includes(prop),
})(({ overMedia, isOpen, isIncognito }) => ({
    position: 'absolute',
    top: overMedia ? '6px' : '4px',
    right: overMedia ? '6px' : '4px',
    zIndex: 2,
    width: '24px',
    height: '24px',
    padding: 0,
    color: isIncognito
        ? (overMedia ? tokens.colors.textPrimary : tokens.incognito.textSecondary)
        : (overMedia ? tokens.colors.textPrimary : tokens.colors.textMuted),
    backgroundColor: overMedia
        ? 'rgba(255, 255, 255, 0.9)'
        : isOpen
            ? (isIncognito ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.08)')
            : 'transparent',
    border: overMedia ? `1px solid ${tokens.colors.border}` : 'none',
    opacity: overMedia || isOpen ? 0.95 : 0.72,
    transition: tokens.transitions.fast,
    '&:hover': {
        backgroundColor: overMedia
            ? '#FFFFFF'
            : (isIncognito ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.08)'),
        color: isIncognito && !overMedia ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
        opacity: 1,
    },
    '&:focus-visible': {
        opacity: 1,
        outline: `2px solid ${isIncognito ? tokens.incognito.accent : tokens.colors.primary}`,
    },
}));

const Text = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    fontSize: '14px',
    color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
    lineHeight: 1.48,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
}));

const DeletedRow = styled(Box)`
    display: flex;
    align-items: center;
    gap: 6px;
    padding-right: 4px;
`;

const DeletedText = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isIncognito' && prop !== 'isOwn',
})(({ isIncognito, isOwn }) => ({
    fontSize: '13.5px',
    fontStyle: 'italic',
    color: isIncognito
        ? (isOwn ? tokens.incognito.outgoingTextMuted : tokens.incognito.textMuted)
        : tokens.colors.textMuted,
    lineHeight: 1.45,
}));

const Time = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isIncognito' && prop !== 'isOwn',
})(({ isIncognito, isOwn }) => ({
    fontSize: '11px',
    color: isIncognito
        ? (isOwn ? tokens.incognito.outgoingTextMuted : tokens.incognito.textMuted)
        : tokens.colors.textMuted,
    lineHeight: 1,
    alignSelf: 'flex-end',
    marginTop: '2px',
}));

const MediaWrapper = styled(Box)`
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
`;

const PreviewImage = styled('img', {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    width: 'min(280px, 65vw)',
    maxWidth: '100%',
    maxHeight: '300px',
    objectFit: 'cover',
    borderRadius: '10px',
    display: 'block',
    border: `1px solid ${isIncognito ? tokens.incognito.cardBorder : tokens.colors.border}`,
}));

const DocumentCard = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '9px 10px',
    borderRadius: tokens.radii.sm,
    backgroundColor: isIncognito ? tokens.incognito.cardBg : 'rgba(15, 23, 42, 0.04)',
    border: `1px solid ${isIncognito ? tokens.incognito.cardBorder : tokens.colors.border}`,
    minWidth: 0,
    width: 'min(280px, 100%)',
    maxWidth: '100%',
}));

const InlineDownloadButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    width: 32,
    height: 32,
    flexShrink: 0,
    backgroundColor: isIncognito ? tokens.incognito.headerBg : tokens.colors.surface,
    border: `1px solid ${isIncognito ? tokens.incognito.cardBorder : tokens.colors.border}`,
    color: isIncognito ? tokens.incognito.accent : tokens.colors.primary,
    boxShadow: tokens.shadows.xs,

    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.menuHover : tokens.colors.primarySoft,
        color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.primaryDark,
    },
}));

const OverlayDownloadButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    position: 'absolute',
    bottom: '8px',
    right: '8px',
    width: 32,
    height: 32,
    backgroundColor: isIncognito ? 'rgba(33, 29, 53, 0.92)' : 'rgba(255, 255, 255, 0.94)',
    border: `1px solid ${isIncognito ? tokens.incognito.accentBorder : tokens.colors.border}`,
    color: isIncognito ? tokens.incognito.accent : tokens.colors.primary,
    boxShadow: tokens.shadows.xs,

    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.headerBg : '#FFFFFF',
        color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.primaryDark,
    },
}));

const Message = ({
    message,
    isIncognito = false,
    onDeleteForMe,
    onRequestDeleteForEveryone
}) => {
    const { account } = useContext(AccountContext);
    const [menuAnchorEl, setMenuAnchorEl] = useState(null);
    const currentUserSub = account?.sub;
    const isOwn = currentUserSub === message.senderId;
    const Bubble = isOwn ? OutgoingBubble : IncomingBubble;

    const deletedLabel = getDeletedMessageLabel(message, currentUserSub);
    const deletionActions = getMessageDeletionActions(message, currentUserSub, { isIncognito });
    const hasDeletionMenu = deletionActions.length > 0 && !deletedLabel;
    const isMenuOpen = Boolean(menuAnchorEl);

    const attachmentInfo = message.type === 'file' && !deletedLabel
        ? getMessageAttachmentInfo(message)
        : null;
    const isMediaOverlayMenu = Boolean(
        hasDeletionMenu &&
        attachmentInfo?.isImage &&
        Boolean(attachmentInfo?.url)
    );

    const handleOpenMenu = (event) => {
        event.stopPropagation();
        setMenuAnchorEl(event.currentTarget);
    };

    const handleCloseMenu = (event) => {
        event?.stopPropagation?.();
        setMenuAnchorEl(null);
    };

    const handleSelectAction = (actionKey) => {
        setMenuAnchorEl(null);
        if (actionKey === 'deleteForMe') {
            onDeleteForMe?.(message);
        } else if (actionKey === 'deleteForEveryone') {
            onRequestDeleteForEveryone?.(message);
        }
    };

    return (
        <Bubble
            isIncognito={isIncognito}
            data-testid="message-bubble"
            data-bubble-role={isOwn ? 'outgoing' : 'incoming'}
            data-chat-theme={isIncognito ? 'incognito' : 'normal'}
        >
            {hasDeletionMenu && (
                <>
                    <MenuTriggerButton
                        size="small"
                        aria-label="Message options"
                        title="Message options"
                        aria-haspopup="menu"
                        aria-expanded={isMenuOpen}
                        overMedia={isMediaOverlayMenu}
                        isOpen={isMenuOpen}
                        isIncognito={isIncognito}
                        onClick={handleOpenMenu}
                    >
                        <MoreVert sx={{ fontSize: 16 }} />
                    </MenuTriggerButton>

                    <Menu
                        anchorEl={menuAnchorEl}
                        open={isMenuOpen}
                        onClose={handleCloseMenu}
                        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                        PaperProps={{
                            elevation: 0,
                            sx: {
                                mt: 0.5,
                                borderRadius: tokens.radii.md,
                                minWidth: '185px',
                                maxWidth: 'calc(100vw - 24px)',
                                backgroundColor: isIncognito ? tokens.incognito.menuBg : tokens.colors.surface,
                                border: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.border}`,
                                boxShadow: tokens.shadows.popover,
                                py: 0.5,
                            },
                        }}
                    >
                        {deletionActions.map((action) => (
                            <MenuItem
                                key={action.key}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    handleSelectAction(action.key);
                                }}
                                sx={{
                                    borderRadius: tokens.radii.sm,
                                    mx: 0.75,
                                    my: 0.25,
                                    px: 1.5,
                                    py: 0.9,
                                    color: action.key === 'deleteForEveryone'
                                        ? (isIncognito ? tokens.incognito.danger : tokens.colors.danger)
                                        : (isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary),
                                    '&:hover': {
                                        backgroundColor: action.key === 'deleteForEveryone'
                                            ? (isIncognito ? tokens.incognito.dangerSoft : tokens.colors.dangerSoft)
                                            : (isIncognito ? tokens.incognito.menuHover : tokens.colors.surfaceMuted),
                                    },
                                }}
                            >
                                <ListItemIcon
                                    sx={{
                                        minWidth: '32px',
                                        color: action.key === 'deleteForEveryone'
                                            ? (isIncognito ? tokens.incognito.danger : tokens.colors.danger)
                                            : (isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary),
                                    }}
                                >
                                    {action.key === 'deleteForEveryone' ? (
                                        <DeleteSweep fontSize="small" />
                                    ) : (
                                        <DeleteOutline fontSize="small" />
                                    )}
                                </ListItemIcon>
                                <ListItemText
                                    primary={action.label}
                                    primaryTypographyProps={{ fontSize: '13.5px', fontWeight: 500 }}
                                />
                            </MenuItem>
                        ))}
                    </Menu>
                </>
            )}

            {deletedLabel ? (
                <DeletedMessage label={deletedLabel} createdAt={message.createdAt} isIncognito={isIncognito} isOwn={isOwn} />
            ) : message.type === 'file' ? (
                <AttachmentMessage message={message} hasDeletionMenu={hasDeletionMenu} isIncognito={isIncognito} isOwn={isOwn} />
            ) : (
                <TextMessage message={message} hasDeletionMenu={hasDeletionMenu} isIncognito={isIncognito} isOwn={isOwn} />
            )}
        </Bubble>
    );
};

const DeletedMessage = ({ label, createdAt, isIncognito, isOwn }) => (
    <>
        <DeletedRow>
            <Block
                sx={{
                    fontSize: 15,
                    color: isIncognito
                        ? (isOwn ? tokens.incognito.outgoingTextMuted : tokens.incognito.textMuted)
                        : tokens.colors.textMuted,
                    flexShrink: 0,
                }}
            />
            <DeletedText isIncognito={isIncognito} isOwn={isOwn}>{label}</DeletedText>
        </DeletedRow>
        <Time isIncognito={isIncognito} isOwn={isOwn}>{formatDate(createdAt)}</Time>
    </>
);

const TextMessage = ({ message, hasDeletionMenu, isIncognito, isOwn }) => (
    <>
        <Text isIncognito={isIncognito} sx={hasDeletionMenu ? { pr: '24px' } : undefined}>{message.text}</Text>
        <Time isIncognito={isIncognito} isOwn={isOwn}>{formatDate(message.createdAt)}</Time>
    </>
);

const AttachmentMessage = ({ message, hasDeletionMenu, isIncognito, isOwn }) => {
    const [imageFailed, setImageFailed] = useState(false);

    const attachmentInfo = getMessageAttachmentInfo(message);
    const { url, filename, mimeType, size, isPdf, isImage, caption } = attachmentInfo;
    const formattedSize = formatFileSize(size);
    const showImageThumbnail = isImage && Boolean(url) && !imageFailed;

    useEffect(() => {
        setImageFailed(false);
    }, [url]);

    const handleDownload = async (event) => {
        event?.stopPropagation?.();
        try {
            await downloadMedia(event, { url, filename, mimeType });
        } catch (error) {
            console.error('Download failed:', error);
            toast.error(error?.message || 'Unable to download attachment.');
        }
    };

    const subtitle = isPdf
        ? `PDF Document${formattedSize ? ` · ${formattedSize}` : ''}`
        : isImage
            ? `Image${formattedSize ? ` · ${formattedSize}` : ''}`
            : `Document${formattedSize ? ` · ${formattedSize}` : ''}`;

    return (
        <>
            <MediaWrapper sx={hasDeletionMenu && !showImageThumbnail ? { pr: '26px' } : undefined}>
                {showImageThumbnail ? (
                    <Box sx={{ position: 'relative' }}>
                        <AuthenticatedImage
                            src={url}
                            alt={filename}
                            ImageComponent={PreviewImage}
                            isIncognito={isIncognito}
                            onError={() => setImageFailed(true)}
                        />
                        <OverlayDownloadButton
                            size="small"
                            isIncognito={isIncognito}
                            aria-label={`Download ${filename}`}
                            title={`Download ${filename}`}
                            onClick={handleDownload}
                        >
                            <GetApp sx={{ fontSize: 16 }} />
                        </OverlayDownloadButton>
                    </Box>
                ) : (
                    <DocumentCard isIncognito={isIncognito}>
                        {isPdf ? (
                            <PictureAsPdf sx={{ fontSize: 32, color: isIncognito ? tokens.incognito.danger : tokens.colors.danger, flexShrink: 0 }} />
                        ) : (
                            <InsertDriveFile sx={{ fontSize: 30, color: isIncognito ? tokens.incognito.accent : tokens.colors.primary, flexShrink: 0 }} />
                        )}
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography
                                sx={{
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
                                }}
                                noWrap
                                title={filename}
                            >
                                {filename}
                            </Typography>
                            <Typography
                                sx={{
                                    fontSize: '11px',
                                    color: isIncognito
                                        ? (isOwn ? tokens.incognito.outgoingTextMuted : tokens.incognito.textMuted)
                                        : tokens.colors.textMuted,
                                }}
                            >
                                {subtitle}
                            </Typography>
                        </Box>
                        <InlineDownloadButton
                            size="small"
                            isIncognito={isIncognito}
                            aria-label={`Download ${filename}`}
                            title={`Download ${filename}`}
                            onClick={handleDownload}
                        >
                            <GetApp sx={{ fontSize: 16 }} />
                        </InlineDownloadButton>
                    </DocumentCard>
                )}

                {caption && <Text isIncognito={isIncognito} sx={{ mt: 0.25 }}>{caption}</Text>}
            </MediaWrapper>
            <Time isIncognito={isIncognito} isOwn={isOwn}>{formatDate(message.createdAt)}</Time>
        </>
    );
};

export default Message;
