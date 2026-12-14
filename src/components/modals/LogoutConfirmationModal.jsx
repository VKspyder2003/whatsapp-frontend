import React from 'react';
import { DialogContentText } from '@mui/material';
import { LogoutOutlined } from '@mui/icons-material';
import { tokens } from '../../theme/theme';
import {
    ConfirmActionBox,
    ConfirmCancelButton,
    ConfirmContentBox,
    ConfirmDestructiveButton,
    ConfirmDialog,
    ConfirmDialogHeader,
    ConfirmIconBox,
    ConfirmTitleText
} from './ConfirmationDialogBase';

const LogoutConfirmationModal = ({ open, handleClose, handleLogout }) => {
    const handleDialogClose = (_event, reason) => {
        if (reason === 'backdropClick') {
            return;
        }
        handleClose?.();
    };

    return (
        <ConfirmDialog
            open={open}
            onClose={handleDialogClose}
            fullWidth
            maxWidth="xs"
            aria-labelledby="logout-dialog-title"
        >
            <ConfirmDialogHeader>
                <ConfirmIconBox tone="warning">
                    <LogoutOutlined sx={{ fontSize: 18 }} />
                </ConfirmIconBox>
                <ConfirmTitleText id="logout-dialog-title">
                    Log out?
                </ConfirmTitleText>
            </ConfirmDialogHeader>
            <ConfirmContentBox>
                <DialogContentText>
                    You will be signed out of your account on this browser. You can sign back in anytime with Google.
                </DialogContentText>
            </ConfirmContentBox>
            <ConfirmActionBox>
                <ConfirmCancelButton
                    variant="outlined"
                    onClick={handleClose}
                >
                    Stay Logged In
                </ConfirmCancelButton>
                <ConfirmDestructiveButton
                    variant="contained"
                    onClick={handleLogout}
                    sx={{
                        backgroundColor: tokens.colors.danger,
                        '&:hover': { backgroundColor: '#B91C1C' },
                    }}
                >
                    Logout
                </ConfirmDestructiveButton>
            </ConfirmActionBox>
        </ConfirmDialog>
    );
};

export default LogoutConfirmationModal;
