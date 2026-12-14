import React from "react";
import { Box, Typography, styled } from "@mui/material";
import { ChatBubbleOutline, VisibilityOff } from "@mui/icons-material";
import { tokens } from "../../../theme/theme";

const Wrapper = styled(Box)(({ theme }) => ({
    flex: 1,
    minHeight: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    overflowY: 'auto',
    [theme.breakpoints.down('sm')]: {
        padding: '16px 12px',
    },
}));

const Card = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    backgroundColor: isIncognito ? tokens.incognito.headerBg : 'rgba(255, 255, 255, 0.92)',
    border: `1px solid ${isIncognito ? tokens.incognito.headerBorder : tokens.colors.border}`,
    borderRadius: tokens.radii.lg,
    boxShadow: tokens.shadows.sm,
    padding: '28px 24px',
    maxWidth: '380px',
    width: '100%',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '10px',
    transition: tokens.transitions.base,
    [theme.breakpoints.down('sm')]: {
        padding: '22px 18px',
        gap: '8px',
    },
}));

const IconWrap = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    width: '48px',
    height: '48px',
    borderRadius: '50%',
    backgroundColor: isIncognito ? tokens.incognito.accentSoft : tokens.colors.primarySoft,
    color: isIncognito ? tokens.incognito.accent : tokens.colors.primary,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '4px',
}));

const NewChat = ({ isIncognito = false }) => {
    return (
        <Wrapper>
            <Card isIncognito={isIncognito}>
                <IconWrap isIncognito={isIncognito}>
                    {isIncognito ? <VisibilityOff fontSize="small" /> : <ChatBubbleOutline fontSize="small" />}
                </IconWrap>
                <Typography
                    sx={{
                        fontSize: '18px',
                        fontWeight: 600,
                        color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
                    }}
                >
                    Ready when you are
                </Typography>
                <Typography
                    sx={{
                        fontSize: '13.5px',
                        color: isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary,
                        lineHeight: 1.55,
                    }}
                >
                    {isIncognito
                        ? 'Incognito chat active — messages sent here are temporary and are not stored in chat history.'
                        : 'Type a message below to start chatting, or attach an image or document with the paperclip icon.'}
                </Typography>
            </Card>
        </Wrapper>
    );
};

export default NewChat;
