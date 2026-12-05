import { useContext, useEffect, useState } from "react";
import { Box, IconButton, Typography, styled } from "@mui/material";
import { GetApp, InsertDriveFile, PictureAsPdf } from "@mui/icons-material";
import { toast } from "react-toastify";

import { downloadMedia, formatDate, formatFileSize, getMessageAttachmentInfo } from "../../../utils/common-utils";
import { AccountContext } from "../../../context/AccountProvider";
import { tokens } from "../../../theme/theme";
import AuthenticatedImage from "./AuthenticatedImage";

const IncomingBubble = styled(Box)(({ theme }) => ({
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

const Text = styled(Typography)`
    font-size: 14px;
    color: ${tokens.colors.textPrimary};
    line-height: 1.48;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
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

const Message = ({ message }) => {
    const { account } = useContext(AccountContext);
    const Bubble = account.sub === message.senderId ? OutgoingBubble : IncomingBubble;

    return (
        <Bubble>
            {message.type === 'file' ? <AttachmentMessage message={message} /> : <TextMessage message={message} />}
        </Bubble>
    );
};

const TextMessage = ({ message }) => (
    <>
        <Text>{message.text}</Text>
        <Time>{formatDate(message.createdAt)}</Time>
    </>
);

const AttachmentMessage = ({ message }) => {
    const [imageFailed, setImageFailed] = useState(false);

    const attachmentInfo = getMessageAttachmentInfo(message);
    const { url, filename, mimeType, size, isPdf, isImage, caption } = attachmentInfo;
    const formattedSize = formatFileSize(size);
    const showImageThumbnail = isImage && Boolean(url) && !imageFailed;

    useEffect(() => {
        setImageFailed(false);
    }, [url]);

    const handleDownload = async (event) => {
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
            <MediaWrapper>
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
