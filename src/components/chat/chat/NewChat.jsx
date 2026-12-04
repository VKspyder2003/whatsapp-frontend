import React from "react";
import { Box, Typography, styled } from "@mui/material";
import { ChatBubbleOutline } from "@mui/icons-material";
import { tokens } from "../../../theme/theme";

const Wrapper = styled(Box)`
    flex: 1;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
`;

const Card = styled(Box)`
    background-color: rgba(255, 255, 255, 0.92);
    border: 1px solid ${tokens.colors.border};
    border-radius: ${tokens.radii.lg};
    box-shadow: ${tokens.shadows.sm};
    padding: 28px 24px;
    max-width: 380px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
`;

const IconWrap = styled(Box)`
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background-color: ${tokens.colors.primarySoft};
    color: ${tokens.colors.primary};
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 4px;
`;

const NewChat = () => {
    return (
        <Wrapper>
            <Card>
                <IconWrap>
                    <ChatBubbleOutline fontSize="small" />
                </IconWrap>
                <Typography sx={{ fontSize: '18px', fontWeight: 600, color: tokens.colors.textPrimary }}>
                    Ready when you are
                </Typography>
                <Typography sx={{ fontSize: '13.5px', color: tokens.colors.textSecondary, lineHeight: 1.55 }}>
                    Type a message below to start chatting, or attach an image or document with the paperclip icon.
                </Typography>
            </Card>
        </Wrapper>
    );
};

export default NewChat;
