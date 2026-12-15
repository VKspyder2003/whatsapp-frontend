import React from 'react';
import { Box, Button, CircularProgress, Typography, styled } from '@mui/material';
import { CloudOffOutlined, Refresh } from '@mui/icons-material';
import { READINESS_STATES } from '../../service/backend-readiness';
import { tokens } from '../../theme/theme';

const BannerBar = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'status',
})(({ theme, status }) => {
    const isUnavailable = status === READINESS_STATES.UNAVAILABLE;
    const isWaking = status === READINESS_STATES.WAKING;

    return {
        width: '100%',
        flexShrink: 0,
        zIndex: 3,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px',
        padding: '5px 14px',
        minHeight: '34px',
        backgroundColor: isUnavailable
            ? tokens.colors.dangerSoft
            : isWaking
                ? tokens.colors.warningSoft
                : tokens.colors.surfaceSubtle,
        borderBottom: `1px solid ${
            isUnavailable
                ? tokens.colors.dangerBorder
                : isWaking
                    ? tokens.colors.warningBorder
                    : tokens.colors.border
        }`,
        color: tokens.colors.textPrimary,
        boxSizing: 'border-box',
        [theme.breakpoints.down('sm')]: {
            padding: '5px 10px',
            gap: '8px',
            justifyContent: 'space-between',
        },
    };
});

const StatusMessage = styled(Typography)`
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.35;
    color: ${tokens.colors.textPrimary};
`;

const BackendStatusBanner = ({ status = READINESS_STATES.READY, onRetry }) => {
    if (!status || status === READINESS_STATES.READY) {
        return null;
    }

    const isUnavailable = status === READINESS_STATES.UNAVAILABLE;
    const isWaking = status === READINESS_STATES.WAKING;
    const showRetry = (isUnavailable || isWaking) && typeof onRetry === 'function';

    const message = isUnavailable
        ? 'Server is unavailable right now.'
        : isWaking
            ? 'Waking up server... First load after inactivity may take up to a minute.'
            : 'Checking server connection...';

    return (
        <BannerBar
            status={status}
            role="status"
            aria-live="polite"
            data-testid="backend-status-indicator"
            data-backend-status={status}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                {isUnavailable ? (
                    <CloudOffOutlined sx={{ fontSize: 16, color: tokens.colors.danger, flexShrink: 0 }} />
                ) : (
                    <CircularProgress
                        size={14}
                        thickness={5}
                        sx={{ color: isWaking ? tokens.colors.warning : tokens.colors.primary, flexShrink: 0 }}
                    />
                )}
                <StatusMessage>{message}</StatusMessage>
            </Box>

            {showRetry && (
                <Button
                    size="small"
                    variant="outlined"
                    onClick={onRetry}
                    startIcon={<Refresh sx={{ fontSize: '14px !important' }} />}
                    sx={{
                        minHeight: '26px',
                        py: '2px',
                        px: '10px',
                        fontSize: '12px',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        borderColor: isUnavailable ? tokens.colors.dangerBorder : tokens.colors.warningBorder,
                        color: isUnavailable ? tokens.colors.danger : tokens.colors.textPrimary,
                        backgroundColor: 'rgba(255, 255, 255, 0.72)',
                        '&:hover': {
                            backgroundColor: '#FFFFFF',
                            borderColor: isUnavailable ? tokens.colors.danger : tokens.colors.warning,
                        },
                    }}
                >
                    Retry
                </Button>
            )}
        </BannerBar>
    );
};

export default BackendStatusBanner;
