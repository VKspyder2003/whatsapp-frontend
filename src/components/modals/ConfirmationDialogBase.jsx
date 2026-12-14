import {
    Dialog,
    DialogActions,
    DialogContent,
    Box,
    Button,
    Typography,
    styled
} from '@mui/material';
import { tokens } from '../../theme/theme';

export const ConfirmDialog = styled(Dialog, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    '& .MuiDialog-paper': {
        width: 'calc(100% - 32px)',
        maxWidth: '420px',
        margin: '16px',
        borderRadius: tokens.radii.lg,
        border: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.border}`,
        backgroundColor: isIncognito ? tokens.incognito.menuBg : tokens.colors.surface,
        boxShadow: tokens.shadows.shell,
        overflow: 'hidden',
        [theme.breakpoints.down('sm')]: {
            maxWidth: '380px',
            maxHeight: 'calc(100dvh - 32px)',
            borderRadius: tokens.radii.md,
        },
    },
}));

export const ConfirmDialogHeader = styled(Box)(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '18px 22px 10px',
    [theme.breakpoints.down('sm')]: {
        gap: '10px',
        padding: '16px 16px 8px',
    },
}));

export const ConfirmIconBox = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'tone' && prop !== 'isIncognito',
})(({ theme, tone = 'danger', isIncognito }) => {
    const isWarning = tone === 'warning';
    const backgroundColor = isIncognito
        ? tokens.incognito.dangerSoft
        : isWarning
            ? tokens.colors.warningSoft
            : tokens.colors.dangerSoft;
    const borderColor = isIncognito
        ? tokens.incognito.dangerBorder
        : isWarning
            ? tokens.colors.warningBorder
            : tokens.colors.dangerBorder;
    const color = isIncognito
        ? tokens.incognito.danger
        : isWarning
            ? tokens.colors.warning
            : tokens.colors.danger;

    return {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '38px',
        height: '38px',
        backgroundColor,
        border: `1px solid ${borderColor}`,
        borderRadius: '50%',
        color,
        flexShrink: 0,
        [theme.breakpoints.down('sm')]: {
            width: '32px',
            height: '32px',
        },
    };
});

export const ConfirmTitleText = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    fontSize: '16.5px',
    fontWeight: 700,
    lineHeight: 1.3,
    color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
    [theme.breakpoints.down('sm')]: {
        fontSize: '15.5px',
    },
}));

export const ConfirmContentBox = styled(DialogContent, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    padding: '2px 22px 18px',
    [theme.breakpoints.down('sm')]: {
        padding: '2px 16px 14px',
    },
    '& .MuiDialogContentText-root': {
        fontSize: '14px',
        color: isIncognito ? tokens.incognito.textSecondary : tokens.colors.textSecondary,
        lineHeight: 1.55,
        [theme.breakpoints.down('sm')]: {
            fontSize: '13.5px',
            lineHeight: 1.5,
        },
    },
}));

export const ConfirmActionBox = styled(DialogActions, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    display: 'flex',
    alignItems: 'stretch',
    justifyContent: 'flex-end',
    padding: '12px 22px',
    gap: '10px',
    backgroundColor: isIncognito ? tokens.incognito.headerBg : tokens.colors.surfaceSubtle,
    borderTop: `1px solid ${isIncognito ? tokens.incognito.menuBorder : tokens.colors.borderSubtle}`,
    '& > :not(style) ~ :not(style)': {
        marginLeft: 0,
    },
    [theme.breakpoints.down('sm')]: {
        padding: '12px 16px',
        gap: '8px',
        justifyContent: 'space-between',
    },
    '@media (max-width: 345px)': {
        flexDirection: 'column-reverse',
        alignItems: 'stretch',
    },
}));

export const ConfirmCancelButton = styled(Button, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ theme, isIncognito }) => ({
    minHeight: '38px',
    padding: '7px 16px',
    fontSize: '13.5px',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    flexShrink: 0,
    borderColor: isIncognito ? tokens.incognito.menuBorder : tokens.colors.border,
    color: isIncognito ? tokens.incognito.textPrimary : tokens.colors.textPrimary,
    backgroundColor: isIncognito ? 'rgba(255, 255, 255, 0.03)' : 'transparent',
    '&:hover': {
        backgroundColor: isIncognito ? tokens.incognito.menuHover : tokens.colors.surfaceMuted,
        borderColor: isIncognito ? tokens.incognito.accent : tokens.colors.textSubtle,
    },
    [theme.breakpoints.down('sm')]: {
        padding: '6px 14px',
        fontSize: '13.5px',
    },
    '@media (max-width: 345px)': {
        width: '100%',
    },
}));

export const ConfirmDestructiveButton = styled(Button)(({ theme }) => ({
    minHeight: '38px',
    padding: '7px 16px',
    fontSize: '13.5px',
    fontWeight: 600,
    whiteSpace: 'nowrap',
    [theme.breakpoints.down('sm')]: {
        flex: '1 1 auto',
        padding: '6px 14px',
        fontSize: '13.5px',
    },
    '@media (max-width: 345px)': {
        width: '100%',
        whiteSpace: 'normal',
    },
}));
