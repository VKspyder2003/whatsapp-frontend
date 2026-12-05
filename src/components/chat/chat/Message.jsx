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

const IncomingBubble = styled(Box)(({ theme }) => ({
    position: 'relative',
    backgroundColor: tokens.colors.bubbleIncoming,
    border: `1px solid ${tokens.colors.bubbleIncomingBorder}`,
    padding: '8px 12px 6px',
    maxWidth: '62%',
    width: 'fit-content',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    borderRadius: '14px 14px 14px 4px',
    boxShadow: tokens.shadows.xs,
    margin: '2px 0',
    transition: tokens.transitions.fast,
    [theme.breakpoints.down('md')]: {
        maxWidth: '76%',
    },
    [theme.breakpoints.down('sm')]: {
        maxWidth: '86%',
    },
}));

const OutgoingBubble = styled(Box)(({ theme }) => ({
    position: 'relative',
    backgroundColor: tokens.colors.bubbleOutgoing,
    border: `1px solid ${tokens.colors.bubbleOutgoingBorder}`,
    padding: '8px 12px 6px',
    maxWidth: '62%',
    width: 'fit-content',
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    borderRadius: '14px 14px 4px 14px',
    boxShadow: tokens.shadows.xs,
    margin: '2px 0 2px auto',
    transition: tokens.transitions.fast,
    [theme.breakpoints.down('md')]: {
        maxWidth: '76%',
    },
    [theme.breakpoints.down('sm')]: {
        maxWidth: '86%',
    },
}));

const MenuTriggerButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== 'overMedia' && prop !== 'isOpen',
})(({ overMedia, isOpen }) => ({
    position: 'absolute',
    top: overMedia ? '6px' : '4px',
    right: overMedia ? '6px' : '4px',
    zIndex: 2,
    width: '24px',
    height: '24px',
    padding: 0,
    color: overMedia ? tokens.colors.textPrimary : tokens.colors.textMuted,
    backgroundColor: overMedia
        ? 'rgba(255, 255, 255, 0.9)'
        : isOpen
            ? 'rgba(15, 23, 42, 0.08)'
            : 'transparent',
    border: overMedia ? `1px solid ${tokens.colors.border}` : 'none',
    opacity: overMedia || isOpen ? 0.95 : 0.72,
    transition: tokens.transitions.fast,
    '&:hover': {
        backgroundColor: overMedia ? '#FFFFFF' : 'rgba(15, 23, 42, 0.08)',
        color: tokens.colors.textPrimary,
        opacity: 1,
    },
    '&:focus-visible': {
        opacity: 1,
        outline: `2px solid ${tokens.colors.primary}`,
    },
}));

const Text = styled(Typography)`
    font-size: 14px;
    color: ${tokens.colors.textPrimary};
    line-height: 1.48;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
`;

const DeletedRow = styled(Box)`
    display: flex;
    align-items: center;
    gap: 6px;
    padding-right: 4px;
`;

const DeletedText = styled(Typography)`
    font-size: 13.5px;
    font-style: italic;
    color: ${tokens.colors.textMuted};
    line-height: 1.45;
`;

const Time = styled(Typography)`
    font-size: 11px;
    color: ${tokens.colors.textMuted};
    line-height: 1;
    align-self: flex-end;
    margin-top: 2px;
`;

const MediaWrapper = styled(Box)`
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
`;

const PreviewImage = styled('img')({
    width: 'min(280px, 65vw)',
    maxWidth: '100%',
    maxHeight: '300px',
    objectFit: 'cover',
    borderRadius: '10px',
    display: 'block',
    border: `1px solid ${tokens.colors.border}`,
});

const DocumentCard = styled(Box)`
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 10px;
    border-radius: ${tokens.radii.sm};
    background-color: rgba(15, 23, 42, 0.04);
    border: 1px solid ${tokens.colors.border};
    min-width: 210px;
    max-width: 300px;
`;

const InlineDownloadButton = styled(IconButton)`
    width: 32px;
    height: 32px;
    flex-shrink: 0;
    background-color: ${tokens.colors.surface};
    border: 1px solid ${tokens.colors.border};
    color: ${tokens.colors.primary};
    box-shadow: ${tokens.shadows.xs};

    &:hover {
        background-color: ${tokens.colors.primarySoft};
        color: ${tokens.colors.primaryDark};
    }
`;

const OverlayDownloadButton = styled(IconButton)`
    position: absolute;
    bottom: 8px;
    right: 8px;
    width: 32px;
    height: 32px;
    background-color: rgba(255, 255, 255, 0.94);
    border: 1px solid ${tokens.colors.border};
    color: ${tokens.colors.primary};
    box-shadow: ${tokens.shadows.xs};

    &:hover {
        background-color: #FFFFFF;
        color: ${tokens.colors.primaryDark};
    }
`;

const Message = ({
    message,
    isIncognito = false,
    onDeleteForMe,
    onRequestDeleteForEveryone
}) => {
    const { account } = useContext(AccountContext);
    const [menuAnchorEl, setMenuAnchorEl] = useState(null);
    const currentUserSub = account?.sub;
    const Bubble = currentUserSub === message.senderId ? OutgoingBubble : IncomingBubble;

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
        <Bubble>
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
                                border: `1px solid ${tokens.colors.border}`,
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
                                        ? tokens.colors.danger
                                        : tokens.colors.textPrimary,
                                    '&:hover': {
                                        backgroundColor: action.key === 'deleteForEveryone'
                                            ? tokens.colors.dangerSoft
                                            : tokens.colors.surfaceMuted,
                                    },
                                }}
                            >
                                <ListItemIcon
                                    sx={{
                                        minWidth: '32px',
                                        color: action.key === 'deleteForEveryone'
                                            ? tokens.colors.danger
                                            : tokens.colors.textSecondary,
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
                <DeletedMessage label={deletedLabel} createdAt={message.createdAt} />
            ) : message.type === 'file' ? (
                <AttachmentMessage message={message} hasDeletionMenu={hasDeletionMenu} />
            ) : (
                <TextMessage message={message} hasDeletionMenu={hasDeletionMenu} />
            )}
        </Bubble>
    );
};

const DeletedMessage = ({ label, createdAt }) => (
    <>
        <DeletedRow>
            <Block sx={{ fontSize: 15, color: tokens.colors.textMuted, flexShrink: 0 }} />
            <DeletedText>{label}</DeletedText>
        </DeletedRow>
        <Time>{formatDate(createdAt)}</Time>
    </>
);

const TextMessage = ({ message, hasDeletionMenu }) => (
    <>
        <Text sx={hasDeletionMenu ? { pr: '24px' } : undefined}>{message.text}</Text>
        <Time>{formatDate(message.createdAt)}</Time>
    </>
);

const AttachmentMessage = ({ message, hasDeletionMenu }) => {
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
                            onError={() => setImageFailed(true)}
                        />
                        <OverlayDownloadButton
                            size="small"
                            aria-label={`Download ${filename}`}
                            title={`Download ${filename}`}
                            onClick={handleDownload}
                        >
                            <GetApp sx={{ fontSize: 16 }} />
                        </OverlayDownloadButton>
                    </Box>
                ) : (
                    <DocumentCard>
                        {isPdf ? (
                            <PictureAsPdf sx={{ fontSize: 32, color: tokens.colors.danger, flexShrink: 0 }} />
                        ) : (
                            <InsertDriveFile sx={{ fontSize: 30, color: tokens.colors.primary, flexShrink: 0 }} />
                        )}
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography
                                sx={{ fontSize: '13px', fontWeight: 600, color: tokens.colors.textPrimary }}
                                noWrap
                                title={filename}
                            >
                                {filename}
                            </Typography>
                            <Typography sx={{ fontSize: '11px', color: tokens.colors.textMuted }}>
                                {subtitle}
                            </Typography>
                        </Box>
                        <InlineDownloadButton
                            size="small"
                            aria-label={`Download ${filename}`}
                            title={`Download ${filename}`}
                            onClick={handleDownload}
                        >
                            <GetApp sx={{ fontSize: 16 }} />
                        </InlineDownloadButton>
                    </DocumentCard>
                )}

                {caption && <Text sx={{ mt: 0.25 }}>{caption}</Text>}
            </MediaWrapper>
            <Time>{formatDate(message.createdAt)}</Time>
        </>
    );
};

export default Message;
