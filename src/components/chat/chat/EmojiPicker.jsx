import React from "react";
import { Popover, Box, IconButton, Typography, styled } from "@mui/material";
import { Close } from "@mui/icons-material";
import { tokens } from "../../../theme/theme";

const EMOJIS = [
    "😀", "😄", "😆", "😅", "😂", "🤣", "😊", "😍",
    "🥰", "😎", "😇", "🤔", "🙌", "👍", "👏", "🙏",
    "❤️", "🔥", "🎉", "✨", "💯", "✅", "🤝", "🚀"
];

const PickerHeader = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '8px 10px 4px 14px',
    borderBottom: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.borderSubtle}`,
}));

const EmojiGrid = styled(Box)(({ theme }) => ({
    display: 'grid',
    gridTemplateColumns: 'repeat(8, minmax(0, 1fr))',
    gap: '2px',
    padding: '8px',
    width: 'min(296px, calc(100vw - 24px))',
    [theme.breakpoints.down('sm')]: {
        gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
        width: 'min(264px, calc(100vw - 24px))',
    },
}));

const EmojiButton = styled('button', {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    border: 'none',
    background: 'transparent',
    borderRadius: tokens.radii.sm,
    fontSize: '21px',
    width: '34px',
    height: '34px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: tokens.transitions.fast,

    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.menuHover : tokens.colors.surfaceMuted,
        transform: 'scale(1.1)',
    },
}));

const EmojiPicker = ({ anchorEl, onSelect, onClose, isIncognito = false }) => {
    return (
        <Popover
            open={Boolean(anchorEl)}
            anchorEl={anchorEl}
            onClose={onClose}
            anchorOrigin={{ vertical: "top", horizontal: "left" }}
            transformOrigin={{ vertical: "bottom", horizontal: "left" }}
            PaperProps={{
                elevation: 0,
                sx: {
                    mb: 1,
                    maxWidth: 'calc(100vw - 24px)',
                    borderRadius: tokens.radii.md,
                    backgroundColor: isIncognito ? tokens.incognito.menuBg : tokens.colors.surface,
                    border: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.border}`,
                    boxShadow: tokens.shadows.popover,
                },
            }}
        >
            <PickerHeader isIncognito={isIncognito}>
                <Typography
                    sx={{
                        fontSize: '12px',
                        fontWeight: 600,
                        color: isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary,
                    }}
                >
                    Emojis
                </Typography>
                <IconButton
                    size="small"
                    aria-label="Close emoji picker"
                    onClick={onClose}
                    sx={{ p: 0.4, color: isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary }}
                >
                    <Close sx={{ fontSize: 16 }} />
                </IconButton>
            </PickerHeader>
            <EmojiGrid>
                {EMOJIS.map((emoji) => (
                    <EmojiButton
                        key={emoji}
                        type="button"
                        isIncognito={isIncognito}
                        onClick={() => onSelect(emoji)}
                    >
                        {emoji}
                    </EmojiButton>
                ))}
            </EmojiGrid>
        </Popover>
    );
};

export default EmojiPicker;
