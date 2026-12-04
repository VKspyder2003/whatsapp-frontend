import { useContext } from "react";
import { Box, IconButton, Typography, styled } from "@mui/material";
import { GetApp, PictureAsPdf } from "@mui/icons-material";

import { downloadMedia, formatDate } from "../../../utils/common-utils";
import { AccountContext } from "../../../context/AccountProvider";
import { tokens } from "../../../theme/theme";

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

const PdfCard = styled(Box)`
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 44px 8px 10px;
    border-radius: ${tokens.radii.sm};
    background-color: rgba(15, 23, 42, 0.04);
    border: 1px solid ${tokens.colors.border};
    min-width: 180px;
    max-width: 280px;
`;

const DownloadButton = styled(IconButton)`
    position: absolute;
    bottom: 8px;
    right: 8px;
    width: 30px;
    height: 30px;
    background-color: rgba(255, 255, 255, 0.92);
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
            {message.type === 'file' ? <ImageMessage message={message} /> : <TextMessage message={message} />}
        </Bubble>
    );
};

const TextMessage = ({ message }) => (
    <>
        <Text>{message.text}</Text>
        <Time>{formatDate(message.createdAt)}</Time>
    </>
);

const ImageMessage = ({ message }) => {
    const isPdf = message?.text?.toLowerCase().includes('.pdf');
    const filename = message?.text?.split('/').pop() || 'Attachment';

    return (
        <>
            <MediaWrapper>
                {isPdf ? (
                    <PdfCard>
                        <PictureAsPdf sx={{ fontSize: 32, color: tokens.colors.danger, flexShrink: 0 }} />
                        <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontSize: '13px', fontWeight: 600, color: tokens.colors.textPrimary }} noWrap>
                                {filename}
                            </Typography>
                            <Typography sx={{ fontSize: '11px', color: tokens.colors.textMuted }}>
                                PDF Document
                            </Typography>
                        </Box>
                    </PdfCard>
                ) : (
                    <PreviewImage src={message.text} alt={filename} />
                )}

                <DownloadButton
                    size="small"
                    aria-label="Download attachment"
                    title="Download"
                    onClick={(e) => downloadMedia(e, message.text)}
                >
                    <GetApp sx={{ fontSize: 16 }} />
                </DownloadButton>
            </MediaWrapper>
            <Time>{formatDate(message.createdAt)}</Time>
        </>
    );
};

export default Message;
