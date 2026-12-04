import React from "react";
import { Popover, Box, IconButton, Typography, styled } from "@mui/material";
import { Close } from "@mui/icons-material";
import { tokens } from "../../../theme/theme";

const EMOJIS = [
    "😀", "😄", "😆", "😅", "😂", "🤣", "😊", "😍",
    "🥰", "😎", "😇", "🤔", "🙌", "👍", "👏", "🙏",
    "❤️", "🔥", "🎉", "✨", "💯", "✅", "🤝", "🚀"
];

const PickerHeader = styled(Box)`
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 10px 4px 14px;
    border-bottom: 1px solid ${tokens.colors.borderSubtle};
`;

const EmojiGrid = styled(Box)`
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 2px;
    padding: 8px;
`;

const EmojiButton = styled('button')({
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
        backgroundColor: tokens.colors.surfaceMuted,
        transform: 'scale(1.1)',
    },
});

const EmojiPicker = ({ anchorEl, onSelect, onClose }) => {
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
                    borderRadius: tokens.radii.md,
                    border: `1px solid ${tokens.colors.border}`,
                    boxShadow: tokens.shadows.popover,
                },
            }}
        >
            <PickerHeader>
                <Typography sx={{ fontSize: '12px', fontWeight: 600, color: tokens.colors.textSecondary }}>
                    Emojis
                </Typography>
                <IconButton size="small" aria-label="Close emoji picker" onClick={onClose} sx={{ p: 0.4 }}>
                    <Close sx={{ fontSize: 16 }} />
                </IconButton>
            </PickerHeader>
            <EmojiGrid>
                {EMOJIS.map((emoji) => (
                    <EmojiButton
                        key={emoji}
                        type="button"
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
