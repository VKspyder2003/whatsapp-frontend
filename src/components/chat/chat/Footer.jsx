import { useEffect, useRef, useState } from "react";
import { Box, InputBase, styled, Typography, CircularProgress, Tooltip, IconButton } from "@mui/material";
import { EmojiEmotionsOutlined, AttachFile, Send, Close, InsertDriveFile, PictureAsPdf, ImageOutlined, ErrorOutline } from "@mui/icons-material";

import { SUPPORTED_FILE_ACCEPT, formatFileSize, validateLocalAttachment } from "../../../utils/common-utils";
import { tokens } from "../../../theme/theme";

import EmojiPicker from "./EmojiPicker";

const Container = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    minHeight: '66px',
    backgroundColor: isIncognito ? tokens.incognito.composerBg : tokens.colors.surface,
    width: '100%',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    padding: '10px 18px calc(10px + env(safe-area-inset-bottom, 0px))',
    gap: '10px',
    flexShrink: 0,
    borderTop: `1px solid ${isIncognito ? tokens.incognito.composerBorder : tokens.colors.border}`,
    transition: tokens.transitions.base,
    [theme.breakpoints.down('sm')]: {
        minHeight: '56px',
        padding: '8px 8px calc(8px + env(safe-area-inset-bottom, 0px))',
        gap: '4px',
    },
}));

const InputContainer = styled(Box)(({ theme }) => ({
    display: 'flex',
    alignItems: 'flex-end',
    gap: '8px',
    flex: 1,
    minWidth: 0,
    [theme.breakpoints.down('sm')]: {
        gap: '4px',
    },
}));

const Search = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    borderRadius: tokens.radii.lg,
    backgroundColor: isIncognito ? tokens.incognito.inputBg : tokens.colors.surfaceMuted,
    flex: 1,
    minWidth: 0,
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    border: `1.5px solid ${isIncognito ? tokens.incognito.inputBorder : 'transparent'}`,
    transition: tokens.transitions.fast,

    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.inputHoverBg : '#EBEEF3',
    },

    '&:focus-within': {
        backgroundColor: isIncognito ? tokens.incognito.inputFocusBg : tokens.colors.surface,
        borderColor: isIncognito ? tokens.incognito.inputFocusBorder : tokens.colors.primary,
        boxShadow: isIncognito
            ? `0 0 0 3px ${tokens.incognito.inputFocusRing}`
            : '0 0 0 3px rgba(13, 122, 111, 0.10)',
    },
}));

const InputField = styled(InputBase, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    width: '100%',
    padding: '8px 16px',
    fontSize: '14px',
    color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
    [theme.breakpoints.down('sm')]: {
        padding: '6px 10px',
    },

    '& .MuiInputBase-input': {
        padding: '2px 0',
        lineHeight: 1.45,

        '&::placeholder': {
            color: isIncognito ? tokens.incognito.textMuted : tokens.colors.textMuted,
            opacity: 1,
        },
    },
}));

const HelperText = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    fontSize: '12px',
    color: isIncognito ? tokens.incognito.danger : tokens.colors.danger,
    margin: '0 14px 8px',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
}));

const FileInfo = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '8px 10px',
    margin: '8px 8px 2px',
    backgroundColor: isIncognito ? tokens.incognito.headerBg : tokens.colors.surface,
    border: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.border}`,
    borderRadius: tokens.radii.md,
    gap: '10px',
}));

const PreviewThumb = styled('img', {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    width: 36,
    height: 36,
    borderRadius: '8px',
    objectFit: 'cover',
    flexShrink: 0,
    border: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.border}`,
}));

const AttachmentIconBox = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    width: '36px',
    height: '36px',
    borderRadius: '8px',
    backgroundColor: isIncognito ? tokens.incognito.inputBg : tokens.colors.surfaceMuted,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
}));

const ActionButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    width: 38,
    height: 38,
    flexShrink: 0,
    color: isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary,
    transition: tokens.transitions.fast,
    [theme.breakpoints.down('sm')]: {
        width: 34,
        height: 34,
    },

    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.accentSoft : tokens.colors.surfaceMuted,
        color: isIncognito ? tokens.incognito.accent : tokens.colors.primary,
    },
}));

const SendButton = styled(IconButton, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    width: 38,
    height: 38,
    flexShrink: 0,
    backgroundColor: isIncognito ? tokens.incognito.bubbleOutgoing : tokens.colors.primary,
    color: '#FFFFFF',
    transition: tokens.transitions.fast,
    [theme.breakpoints.down('sm')]: {
        width: 34,
        height: 34,
    },

    '&:hover:not(:disabled)': {
        backgroundColor: isIncognito ? tokens.incognito.accentStrong : tokens.colors.primaryDark,
    },

    '&:disabled': {
        backgroundColor: isIncognito ? tokens.incognito.inputBg : tokens.colors.surfaceMuted,
        color: isIncognito ? 'rgba(195, 189, 211, 0.45)' : tokens.colors.textSubtle,
        cursor: 'not-allowed',
    },
}));

const Footer = ({
    sendText,
    setValue,
    value,
    file,
    onSelectFile,
    onRemoveFile,
    isUploading = false,
    isSending = false,
    sendError = '',
    onClearSendError,
    isIncognito = false
}) => {
    const [emojiAnchorEl, setEmojiAnchorEl] = useState(null);
    const [fileError, setFileError] = useState('');
    const [localPreviewUrl, setLocalPreviewUrl] = useState('');
    const [previewError, setPreviewError] = useState(false);

    const fileInputRef = useRef(null);

    const isBusy = isUploading || isSending;
    const isPdf = Boolean(file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)));
    const isImage = Boolean(file && !isPdf && (file.type?.startsWith('image/') || /\.(png|jpe?g)$/i.test(file.name)));
    const formattedSize = file ? formatFileSize(file.size) : '';

    useEffect(() => {
        setPreviewError(false);

        if (!file || !isImage || typeof URL.createObjectURL !== 'function') {
            setLocalPreviewUrl('');
            return undefined;
        }

        const objectUrl = URL.createObjectURL(file);
        setLocalPreviewUrl(objectUrl);

        return () => {
            if (typeof URL.revokeObjectURL === 'function') {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [file, isImage]);

    const onFileChange = (e) => {
        const selectedFile = e.target.files?.[0];
        if (e.target) {
            e.target.value = '';
        }

        if (!selectedFile) {
            return;
        }

        const validation = validateLocalAttachment(selectedFile);
        if (!validation.valid) {
            setFileError(validation.message);
            onSelectFile?.(null);
            return;
        }

        setFileError('');
        if (sendError && onClearSendError) {
            onClearSendError();
        }
        onSelectFile?.(selectedFile);
    };

    const canSend = (value.trim() !== '' || Boolean(file)) && !isBusy;

    const handleSend = () => {
        if (canSend) {
            sendText('send');
        }
    };

    const handleEmojiClick = (event) => {
        setEmojiAnchorEl((prev) => (prev ? null : event.currentTarget));
    };

    const closeEmojiPicker = () => {
        setEmojiAnchorEl(null);
    };

    const handleRemoveAttachment = () => {
        setFileError('');
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
        if (sendError && onClearSendError) {
            onClearSendError();
        }
        onRemoveFile?.();
    };

    return (
        <Container
            isIncognito={isIncognito}
            data-testid="chat-composer"
            data-chat-theme={isIncognito ? 'incognito' : 'normal'}
        >
            <InputContainer>
                <Tooltip title="Add emoji" arrow>
                    <ActionButton
                        size="small"
                        aria-label="Add emoji"
                        onClick={handleEmojiClick}
                        disabled={isBusy}
                        isIncognito={isIncognito}
                        sx={emojiAnchorEl
                            ? {
                                color: isIncognito ? tokens.incognito.accent : tokens.colors.primary,
                                backgroundColor: isIncognito ? tokens.incognito.accentSoft : tokens.colors.primarySoft,
                            }
                            : undefined}
                    >
                        <EmojiEmotionsOutlined fontSize="small" />
                    </ActionButton>
                </Tooltip>

                <Tooltip title="Attach file" arrow>
                    <ActionButton
                        size="small"
                        component="label"
                        aria-label="Attach file"
                        disabled={isBusy}
                        isIncognito={isIncognito}
                    >
                        <AttachFile fontSize="small" />
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept={SUPPORTED_FILE_ACCEPT}
                            style={{ display: 'none' }}
                            onChange={onFileChange}
                            disabled={isBusy}
                        />
                    </ActionButton>
                </Tooltip>

                <Search isIncognito={isIncognito}>
                    {file && (
                        <FileInfo data-testid="composer-attachment-preview" isIncognito={isIncognito}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flex: 1 }}>
                                {isImage && localPreviewUrl && !previewError ? (
                                    <PreviewThumb
                                        src={localPreviewUrl}
                                        alt={file.name}
                                        isIncognito={isIncognito}
                                        onError={() => setPreviewError(true)}
                                    />
                                ) : (
                                    <AttachmentIconBox isIncognito={isIncognito}>
                                        {isPdf ? (
                                            <PictureAsPdf sx={{ fontSize: 20, color: isIncognito ? tokens.incognito.danger : tokens.colors.danger }} />
                                        ) : isImage ? (
                                            <ImageOutlined sx={{ fontSize: 20, color: isIncognito ? tokens.incognito.accent : tokens.colors.primary }} />
                                        ) : (
                                            <InsertDriveFile sx={{ fontSize: 20, color: isIncognito ? tokens.incognito.accent : tokens.colors.primary }} />
                                        )}
                                    </AttachmentIconBox>
                                )}

                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                    <Typography
                                        variant="caption"
                                        noWrap
                                        title={file.name}
                                        sx={{
                                            display: 'block',
                                            color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
                                            fontSize: '12.5px',
                                            fontWeight: 600
                                        }}
                                    >
                                        {file.name}
                                    </Typography>
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            display: 'block',
                                            color: isIncognito ? tokens.incognito.textMuted : tokens.colors.textMuted,
                                            fontSize: '11px'
                                        }}
                                    >
                                        {isUploading
                                            ? 'Uploading attachment...'
                                            : isPdf
                                                ? `PDF Document${formattedSize ? ` · ${formattedSize}` : ''}`
                                                : isImage
                                                    ? `Image${formattedSize ? ` · ${formattedSize}` : ''}`
                                                    : `Document${formattedSize ? ` · ${formattedSize}` : ''}`}
                                    </Typography>
                                </Box>

                                {isBusy && <CircularProgress size={16} sx={isIncognito ? { color: tokens.incognito.accent } : undefined} />}
                            </Box>

                            <IconButton
                                size="small"
                                aria-label="Remove attachment"
                                onClick={handleRemoveAttachment}
                                disabled={isBusy}
                                sx={{ p: 0.4, color: isIncognito ? tokens.incognito.textMuted : tokens.colors.textMuted }}
                            >
                                <Close sx={{ fontSize: 16 }} />
                            </IconButton>
                        </FileInfo>
                    )}

                    <InputField
                        isIncognito={isIncognito}
                        placeholder={
                            file
                                ? "Add a caption (optional)..."
                                : isIncognito
                                    ? "Type an incognito message..."
                                    : "Type a message..."
                        }
                        onChange={(e) => {
                            setValue(e.target.value);
                            if (sendError && onClearSendError) {
                                onClearSendError();
                            }
                        }}
                        onKeyDown={(e) => sendText(e)}
                        value={value}
                        disabled={isBusy}
                        inputProps={{ 'aria-label': 'type a message' }}
                    />

                    <EmojiPicker
                        anchorEl={emojiAnchorEl}
                        isIncognito={isIncognito}
                        onSelect={(emoji) => {
                            setValue(value + emoji);
                        }}
                        onClose={closeEmojiPicker}
                    />

                    {fileError && (
                        <HelperText role="alert" isIncognito={isIncognito}>
                            <ErrorOutline fontSize="small" />
                            <span>{fileError}</span>
                        </HelperText>
                    )}
                    {!fileError && sendError && (
                        <HelperText role="alert" isIncognito={isIncognito}>
                            <ErrorOutline fontSize="small" />
                            <span>{sendError}</span>
                        </HelperText>
                    )}
                </Search>
            </InputContainer>

            <Tooltip title={isBusy ? "Sending message..." : canSend ? "Send message" : "Type a message first"} arrow>
                <span>
                    <SendButton
                        onClick={handleSend}
                        disabled={!canSend}
                        size="small"
                        isIncognito={isIncognito}
                        aria-label="Send message"
                    >
                        <Send sx={{ fontSize: 18 }} />
                    </SendButton>
                </span>
            </Tooltip>
        </Container>
    );
};

export default Footer;
