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

const DeleteMessageConfirmationModal = ({
    open,
    isSubmitting = false,
    isIncognito = false,
    onCancel,
    onConfirm
}) => {
    const handleDialogClose = (_event, reason) => {
        if (isSubmitting || reason === 'backdropClick') {
            return;
        }
        onCancel?.();
    };

    return (
        <ConfirmDialog
            open={open}
            onClose={handleDialogClose}
            fullWidth
            maxWidth="xs"
            isIncognito={isIncognito}
            aria-labelledby="delete-message-dialog-title"
        >
            <ConfirmDialogHeader>
                <ConfirmIconBox isIncognito={isIncognito}>
                    <DeleteOutline sx={{ fontSize: 18 }} />
                </ConfirmIconBox>
                <ConfirmTitleText id="delete-message-dialog-title" isIncognito={isIncognito}>
                    Delete this message for everyone?
                </ConfirmTitleText>
            </ConfirmDialogHeader>
            <ConfirmContentBox isIncognito={isIncognito}>
                <DialogContentText>
                    This message will be deleted for all participants in the conversation.
                </DialogContentText>
            </ConfirmContentBox>
            <ConfirmActionBox isIncognito={isIncognito}>
                <ConfirmCancelButton
                    variant="outlined"
                    onClick={onCancel}
                    disabled={isSubmitting}
                    isIncognito={isIncognito}
                >
                    Cancel
                </ConfirmCancelButton>
                <ConfirmDestructiveButton
                    variant="contained"
                    color="error"
                    onClick={onConfirm}
                    disabled={isSubmitting}
                >
                    Delete for everyone
                </ConfirmDestructiveButton>
            </ConfirmActionBox>
        </ConfirmDialog>
    );
};

export default DeleteMessageConfirmationModal;
