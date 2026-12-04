import { useEffect, useState } from "react";
import { Box, InputBase, styled, Typography, CircularProgress, Tooltip, IconButton } from "@mui/material";
import { EmojiEmotionsOutlined, AttachFile, Send, Close, InsertDriveFile, ErrorOutline } from "@mui/icons-material";

import { uploadFile } from "../../../service/api";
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
    padding: 8px 12px;
    margin: 0 6px 6px;
    background-color: ${tokens.colors.surface};
    border: 1px solid ${tokens.colors.border};
    border-radius: ${tokens.radii.md};
    gap: 8px;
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
    setFile,
    setImage,
    isSending = false,
    sendError = '',
    onClearSendError
}) => {
    const [emojiAnchorEl, setEmojiAnchorEl] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [fileError, setFileError] = useState('');
    const [fileName, setFileName] = useState('');

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'application/pdf'];

    useEffect(() => {
        const getImage = async () => {
            if (file) {
                setUploading(true);
                setFileError('');
                try {
                    const data = new FormData();
                    data.append("name", file.name);
                    data.append("file", file);

                    const response = await uploadFile(data);
                    setImage(response.data);
                    setFileName(file.name);
                } catch (error) {
                    setFileError('Unable to upload file. Please try a different file.');
                    setFile(null);
                    setValue('');
                } finally {
                    setUploading(false);
                }
            }
        };
        getImage();
    }, [file, setFile, setImage, setValue]);

    const onFileChange = (e) => {
        const selectedFile = e.target.files[0];
        if (!selectedFile) {
            return;
        }

        if (!allowedTypes.includes(selectedFile.type)) {
            setFileError('Only JPG, PNG, and PDF files are supported.');
            setFile(null);
            setValue('');
            setFileName('');
            return;
        }

        setFileError('');
        setValue(selectedFile.name);
        setFile(selectedFile);
        setFileName(selectedFile.name);
    };

    const canSend = (value.trim() !== '' || fileName) && !uploading && !fileError && !isSending;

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

    const handleRemoveFile = () => {
        setFile(null);
        setFileName('');
        setValue('');
        setFileError('');
    };

    return (
        <Container>
            <InputContainer>
                <Tooltip title="Add emoji" arrow>
                    <ActionButton
                        size="small"
                        aria-label="Add emoji"
                        onClick={handleEmojiClick}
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
                    >
                        <AttachFile fontSize="small" />
                        <input
                            type="file"
                            style={{ display: 'none' }}
                            onChange={onFileChange}
                        />
                    </ActionButton>
                </Tooltip>

                <Search>
                    <InputField
                        placeholder="Type a message..."
                        onChange={(e) => {
                            setValue(e.target.value);
                            if (sendError && onClearSendError) {
                                onClearSendError();
                            }
                            if (file) {
                                setFile(null);
                                setFileName('');
                            }
                        }}
                        onKeyDown={(e) => sendText(e)}
                        value={value}
                        inputProps={{ 'aria-label': 'type a message' }}
                    />
                    <EmojiPicker
                        anchorEl={emojiAnchorEl}
                        onSelect={(emoji) => {
                            setValue(value + emoji);
                        }}
                        onClose={closeEmojiPicker}
                    />
                    {fileName && (
                        <FileInfo>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flex: 1 }}>
                                <InsertDriveFile sx={{ fontSize: 17, color: tokens.colors.primary, flexShrink: 0 }} />
                                <Typography variant="caption" noWrap sx={{ color: tokens.colors.textPrimary, fontSize: '12.5px', fontWeight: 500 }}>
                                    {fileName}
                                </Typography>
                                {uploading && <CircularProgress size={14} />}
                            </Box>
                            <IconButton size="small" aria-label="Remove attachment" onClick={handleRemoveFile} sx={{ p: 0.4, color: tokens.colors.textMuted }}>
                                <Close sx={{ fontSize: 16 }} />
                            </IconButton>
                        </FileInfo>
                    )}
                    {fileError && (
                        <HelperText>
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

            <Tooltip title={isSending ? "Sending message..." : canSend ? "Send message" : "Type a message first"} arrow>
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
