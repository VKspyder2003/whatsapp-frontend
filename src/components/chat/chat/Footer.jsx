import { useEffect, useRef, useState } from "react";
import { Box, InputBase, styled, Typography, CircularProgress, Tooltip, IconButton } from "@mui/material";
import { EmojiEmotionsOutlined, AttachFile, Send, Close, InsertDriveFile, PictureAsPdf, ImageOutlined, ErrorOutline } from "@mui/icons-material";

import { SUPPORTED_FILE_ACCEPT, formatFileSize, validateLocalAttachment } from "../../../utils/common-utils";
import { tokens } from "../../../theme/theme";

import EmojiPicker from "./EmojiPicker";

const Container = styled(Box)(({ theme }) => ({
    minHeight: '68px',
    backgroundColor: tokens.colors.surface,
    width: '100%',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    padding: '12px 18px',
    gap: '10px',
    borderTop: `1px solid ${tokens.colors.border}`,
    [theme.breakpoints.down('sm')]: {
        padding: '10px 10px',
        gap: '6px',
    },
}));

const InputContainer = styled(Box)`
    display: flex;
    align-items: flex-end;
    gap: 8px;
    flex: 1;
    min-width: 0;
`;

const Search = styled(Box)`
    border-radius: ${tokens.radii.lg};
    background-color: ${tokens.colors.surfaceMuted};
    flex: 1;
    min-width: 0;
    position: relative;
    display: flex;
    flex-direction: column;
    border: 1.5px solid transparent;
    transition: ${tokens.transitions.fast};

    &:hover {
        background-color: #EBEEF3;
    }

    &:focus-within {
        background-color: ${tokens.colors.surface};
        border-color: ${tokens.colors.primary};
        box-shadow: 0 0 0 3px rgba(13, 122, 111, 0.10);
    }
`;

const InputField = styled(InputBase)`
    width: 100%;
    padding: 8px 16px;
    font-size: 14px;
    color: ${tokens.colors.textPrimary};

    & .MuiInputBase-input {
        padding: 2px 0;
        line-height: 1.45;

        &::placeholder {
            color: ${tokens.colors.textMuted};
            opacity: 1;
        }
    }
`;

const HelperText = styled(Typography)`
    font-size: 12px;
    color: ${tokens.colors.danger};
    margin: 0 14px 8px;
    display: flex;
    align-items: center;
    gap: 6px;
`;

const FileInfo = styled(Box)`
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 10px;
    margin: 8px 8px 2px;
    background-color: ${tokens.colors.surface};
    border: 1px solid ${tokens.colors.border};
    border-radius: ${tokens.radii.md};
    gap: 10px;
`;

const PreviewThumb = styled('img')({
    width: 36,
    height: 36,
    borderRadius: '8px',
    objectFit: 'cover',
    flexShrink: 0,
    border: `1px solid ${tokens.colors.border}`,
});

const AttachmentIconBox = styled(Box)`
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background-color: ${tokens.colors.surfaceMuted};
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
`;

const ActionButton = styled(IconButton)`
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    color: ${tokens.colors.textSecondary};
    transition: ${tokens.transitions.fast};

    &:hover {
        background-color: ${tokens.colors.surfaceMuted};
        color: ${tokens.colors.primary};
    }
`;

const SendButton = styled(IconButton)`
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    background-color: ${tokens.colors.primary};
    color: #FFFFFF;
    transition: ${tokens.transitions.fast};

    &:hover:not(:disabled) {
        background-color: ${tokens.colors.primaryDark};
    }

    &:disabled {
        background-color: ${tokens.colors.surfaceMuted};
        color: ${tokens.colors.textSubtle};
        cursor: not-allowed;
    }
`;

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
    onClearSendError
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
        <Container>
            <InputContainer>
                <Tooltip title="Add emoji" arrow>
                    <ActionButton
                        size="small"
                        aria-label="Add emoji"
                        onClick={handleEmojiClick}
                        disabled={isBusy}
                        sx={emojiAnchorEl ? { color: tokens.colors.primary, backgroundColor: tokens.colors.primarySoft } : undefined}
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

                <Search>
                    {file && (
                        <FileInfo data-testid="composer-attachment-preview">
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flex: 1 }}>
                                {isImage && localPreviewUrl && !previewError ? (
                                    <PreviewThumb
                                        src={localPreviewUrl}
                                        alt={file.name}
                                        onError={() => setPreviewError(true)}
                                    />
                                ) : (
                                    <AttachmentIconBox>
                                        {isPdf ? (
                                            <PictureAsPdf sx={{ fontSize: 20, color: tokens.colors.danger }} />
                                        ) : isImage ? (
                                            <ImageOutlined sx={{ fontSize: 20, color: tokens.colors.primary }} />
                                        ) : (
                                            <InsertDriveFile sx={{ fontSize: 20, color: tokens.colors.primary }} />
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
                                            color: tokens.colors.textPrimary,
                                            fontSize: '12.5px',
                                            fontWeight: 600
                                        }}
                                    >
                                        {file.name}
                                    </Typography>
                                    <Typography
                                        variant="caption"
                                        sx={{ display: 'block', color: tokens.colors.textMuted, fontSize: '11px' }}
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

                                {isBusy && <CircularProgress size={16} />}
                            </Box>

                            <IconButton
                                size="small"
                                aria-label="Remove attachment"
                                onClick={handleRemoveAttachment}
                                disabled={isBusy}
                                sx={{ p: 0.4, color: tokens.colors.textMuted }}
                            >
                                <Close sx={{ fontSize: 16 }} />
                            </IconButton>
                        </FileInfo>
                    )}

                    <InputField
                        placeholder={file ? "Add a caption (optional)..." : "Type a message..."}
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
                        onSelect={(emoji) => {
                            setValue(value + emoji);
                        }}
                        onClose={closeEmojiPicker}
                    />

                    {fileError && (
                        <HelperText role="alert">
                            <ErrorOutline fontSize="small" />
                            <span>{fileError}</span>
                        </HelperText>
                    )}
                    {!fileError && sendError && (
                        <HelperText role="alert">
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
