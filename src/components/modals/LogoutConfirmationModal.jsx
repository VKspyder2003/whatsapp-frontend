import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogActions,
    Button,
    Box,
    styled,
    Typography,
    DialogContentText
} from '@mui/material';
import { LogoutOutlined } from '@mui/icons-material';
import { tokens } from '../../theme/theme';

const StyledDialog = styled(Dialog)(() => ({
    '& .MuiDialog-paper': {
        borderRadius: tokens.radii.lg,
        border: `1px solid ${tokens.colors.border}`,
        boxShadow: tokens.shadows.shell,
    }
}));

const DialogHeader = styled(Box)`
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 20px 24px 12px;
`;

const IconBox = styled(Box)`
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    background-color: ${tokens.colors.warningSoft};
    border: 1px solid ${tokens.colors.warningBorder};
    border-radius: 50%;
    color: ${tokens.colors.warning};
    flex-shrink: 0;
`;

const TitleText = styled(Typography)`
    font-size: 17px;
    font-weight: 700;
    color: ${tokens.colors.textPrimary};
`;

const ContentBox = styled(DialogContent)`
    padding: 4px 24px 20px;

    & .MuiDialogContentText-root {
        font-size: 14px;
        color: ${tokens.colors.textSecondary};
        line-height: 1.6;
    }
`;

const ActionButtonBox = styled(DialogActions)`
    padding: 14px 24px;
    gap: 10px;
    background-color: ${tokens.colors.surfaceSubtle};
    border-top: 1px solid ${tokens.colors.borderSubtle};
`;

const LogoutConfirmationModal = ({ open, handleClose, handleLogout }) => {
    return (
        <StyledDialog open={open} onClose={handleClose} fullWidth maxWidth="xs">
            <DialogHeader>
                <IconBox>
                    <LogoutOutlined fontSize="small" />
                </IconBox>
                <TitleText>Log out?</TitleText>
            </DialogHeader>
            <ContentBox>
                <DialogContentText>
                    You will be signed out of your account on this browser. You can sign back in anytime with Google.
                </DialogContentText>
            </ContentBox>
            <ActionButtonBox>
                <Button
                    variant="outlined"
                    onClick={handleClose}
                    sx={{
                        borderColor: tokens.colors.border,
                        color: tokens.colors.textPrimary,
                        '&:hover': { backgroundColor: tokens.colors.surfaceMuted, borderColor: tokens.colors.textSubtle },
                    }}
                >
                    Stay Logged In
                </Button>
                <Button
                    variant="contained"
                    onClick={handleLogout}
                    sx={{
                        backgroundColor: tokens.colors.danger,
                        '&:hover': { backgroundColor: '#B91C1C' },
                    }}
                >
                    Logout
                </Button>
            </ActionButtonBox>
        </StyledDialog>
    );
};

export default LogoutConfirmationModal;
