import React from 'react';
import { DialogContentText } from '@mui/material';
import { DeleteOutline } from '@mui/icons-material';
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

const ClearChatConfirmationModal = ({ open, isIncognito = false, handleClose, handleClearChat }) => {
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
            isIncognito={isIncognito}
            aria-labelledby="clear-chat-dialog-title"
        >
            <ConfirmDialogHeader>
                <ConfirmIconBox isIncognito={isIncognito}>
                    <DeleteOutline sx={{ fontSize: 18 }} />
                </ConfirmIconBox>
                <ConfirmTitleText id="clear-chat-dialog-title" isIncognito={isIncognito}>
                    Clear Chat?
                </ConfirmTitleText>
            </ConfirmDialogHeader>
            <ConfirmContentBox isIncognito={isIncognito}>
                <DialogContentText>
                    This will clear the messages in this chat. This action cannot be undone.
                </DialogContentText>
            </ConfirmContentBox>
            <ConfirmActionBox isIncognito={isIncognito}>
                <ConfirmCancelButton
                    variant="outlined"
                    onClick={handleClose}
                    isIncognito={isIncognito}
                >
                    Keep Chat
                </ConfirmCancelButton>
                <ConfirmDestructiveButton
                    variant="contained"
                    color="error"
                    onClick={() => {
                        handleClearChat();
                        handleClose();
                    }}
                >
                    Clear Chat
                </ConfirmDestructiveButton>
            </ConfirmActionBox>
        </ConfirmDialog>
    );
};

export default ClearChatConfirmationModal;
