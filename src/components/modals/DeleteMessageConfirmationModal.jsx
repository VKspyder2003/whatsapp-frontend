import React from 'react';
import {
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    Button,
    Box,
    styled,
    Typography
} from '@mui/material';
import { DeleteOutline } from '@mui/icons-material';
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
    background-color: ${tokens.colors.dangerSoft};
    border: 1px solid ${tokens.colors.dangerBorder};
    border-radius: 50%;
    color: ${tokens.colors.danger};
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

const DeleteMessageConfirmationModal = ({
    open,
    isSubmitting = false,
    onCancel,
    onConfirm
}) => {
    return (
        <StyledDialog
            open={open}
            onClose={isSubmitting ? undefined : onCancel}
            fullWidth
            maxWidth="xs"
        >
            <DialogHeader>
                <IconBox>
                    <DeleteOutline fontSize="small" />
                </IconBox>
                <TitleText>Delete this message for everyone?</TitleText>
            </DialogHeader>
            <ContentBox>
                <DialogContentText>
                    This message will be deleted for all participants in the conversation.
                </DialogContentText>
            </ContentBox>
            <ActionButtonBox>
                <Button
                    variant="outlined"
                    onClick={onCancel}
                    disabled={isSubmitting}
                    sx={{
                        borderColor: tokens.colors.border,
                        color: tokens.colors.textPrimary,
                        '&:hover': { backgroundColor: tokens.colors.surfaceMuted, borderColor: tokens.colors.textSubtle },
                    }}
                >
                    Cancel
                </Button>
                <Button
                    variant="contained"
                    color="error"
                    onClick={onConfirm}
                    disabled={isSubmitting}
                >
                    Delete for everyone
                </Button>
            </ActionButtonBox>
        </StyledDialog>
    );
};

export default DeleteMessageConfirmationModal;
