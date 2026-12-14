import { createTheme } from '@mui/material/styles';

export const tokens = {
    colors: {
        primary: '#0D7A6F',
        primaryDark: '#095C54',
        primaryLight: '#149688',
        primarySoft: '#E6F4F1',
        primaryBorder: '#BFE3DC',

        appBg: '#E9EEF2',
        surface: '#FFFFFF',
        surfaceSubtle: '#F8FAFC',
        surfaceMuted: '#F1F5F9',
        chatCanvas: '#F3F5F7',

        bubbleIncoming: '#FFFFFF',
        bubbleIncomingBorder: '#E5E9F0',
        bubbleOutgoing: '#DCF5EC',
        bubbleOutgoingBorder: '#BDE7D8',

        textPrimary: '#0F172A',
        textSecondary: '#475569',
        textMuted: '#64748B',
        textSubtle: '#94A3B8',

        border: '#E2E8F0',
        borderSubtle: '#EDF2F7',

        online: '#10B981',
        offline: '#94A3B8',
        danger: '#DC2626',
        dangerSoft: '#FEF2F2',
        dangerBorder: '#FECACA',
        warning: '#D97706',
        warningSoft: '#FFFBEB',
        warningBorder: '#FDE68A',
        incognitoBg: '#1E293B',
        incognitoText: '#F8FAFC',
        incognitoSoft: '#F1F5F9',
        incognitoBorder: '#CBD5E1',
    },
    incognito: {
        canvas: '#171525',
        canvasDot: 'rgba(185, 163, 255, 0.08)',
        headerBg: '#211D35',
        headerBorder: '#352F52',
        composerBg: '#211D35',
        composerBorder: '#352F52',
        inputBg: '#2B2545',
        inputHoverBg: '#322B50',
        inputFocusBg: '#362F57',
        inputBorder: '#433B66',
        inputFocusBorder: '#B9A3FF',
        inputFocusRing: 'rgba(185, 163, 255, 0.20)',
        bubbleIncoming: '#302B45',
        bubbleIncomingBorder: '#433D61',
        bubbleOutgoing: '#6046A8',
        bubbleOutgoingBorder: '#795FC7',
        accent: '#B9A3FF',
        accentStrong: '#8E72E8',
        accentSoft: 'rgba(185, 163, 255, 0.16)',
        accentBorder: 'rgba(185, 163, 255, 0.36)',
        textPrimary: '#F5F2FF',
        textSecondary: '#C3BDD3',
        textMuted: '#AFA6C7',
        outgoingTextMuted: '#DDD6F7',
        bannerBg: '#292246',
        bannerBorder: '#43396B',
        bannerText: '#EFEAFF',
        cardBg: 'rgba(23, 21, 37, 0.42)',
        cardBorder: 'rgba(185, 163, 255, 0.24)',
        menuBg: '#26213D',
        menuBorder: '#3E365E',
        menuHover: '#342E52',
        danger: '#F87171',
        dangerSoft: 'rgba(248, 113, 113, 0.16)',
        dangerBorder: 'rgba(248, 113, 113, 0.36)',
        dateBadgeBg: 'rgba(42, 36, 68, 0.94)',
        dateBadgeBorder: '#43396B',
    },
    radii: {
        xs: '6px',
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '20px',
        pill: '9999px',
    },
    shadows: {
        xs: '0 1px 2px rgba(15, 23, 42, 0.04)',
        sm: '0 2px 6px rgba(15, 23, 42, 0.06)',
        md: '0 8px 24px rgba(15, 23, 42, 0.08)',
        shell: '0 12px 36px rgba(15, 23, 42, 0.10)',
        popover: '0 10px 30px rgba(15, 23, 42, 0.12)',
    },
    transitions: {
        fast: 'all 0.16s cubic-bezier(0.4, 0, 0.2, 1)',
        base: 'all 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
    },
    layout: {
        headerHeight: '64px',
        sidebarWidth: { md: '340px', lg: '380px' },
    },
};

export const appTheme = createTheme({
    palette: {
        mode: 'light',
        primary: {
            main: tokens.colors.primary,
            dark: tokens.colors.primaryDark,
            light: tokens.colors.primaryLight,
        },
        error: {
            main: tokens.colors.danger,
        },
        warning: {
            main: tokens.colors.warning,
        },
        background: {
            default: tokens.colors.appBg,
            paper: tokens.colors.surface,
        },
        text: {
            primary: tokens.colors.textPrimary,
            secondary: tokens.colors.textSecondary,
        },
        divider: tokens.colors.border,
    },
    shape: {
        borderRadius: 10,
    },
    typography: {
        fontFamily: [
            'Inter',
            '-apple-system',
            'BlinkMacSystemFont',
            '"Segoe UI"',
            'Roboto',
            'sans-serif',
        ].join(','),
        button: {
            textTransform: 'none',
            fontWeight: 600,
        },
    },
    components: {
        MuiButton: {
            styleOverrides: {
                root: {
                    borderRadius: tokens.radii.sm,
                    boxShadow: 'none',
                    '&:hover': {
                        boxShadow: 'none',
                    },
                },
            },
        },
        MuiTooltip: {
            styleOverrides: {
                tooltip: {
                    backgroundColor: '#0F172A',
                    fontSize: '12px',
                    fontWeight: 500,
                    borderRadius: '6px',
                    padding: '6px 10px',
                },
            },
        },
    },
});

export default appTheme;
