import { Box, Button, Typography, styled } from '@mui/material';
import { Refresh, WarningAmber } from '@mui/icons-material';
import { tokens } from '../../theme/theme';

const Wrapper = styled(Box)`
    width: 100%;
    min-height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    box-sizing: border-box;
`;

const Content = styled(Box)`
    width: 100%;
    max-width: 340px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 10px;
    padding: 24px 20px;
    border: 1px solid ${tokens.colors.dangerBorder};
    border-radius: ${tokens.radii.md};
    background-color: ${tokens.colors.surface};
    box-shadow: ${tokens.shadows.sm};
`;

const IconWrap = styled(Box)`
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background-color: ${tokens.colors.dangerSoft};
    color: ${tokens.colors.danger};
`;

const Detail = styled(Typography)`
    color: ${tokens.colors.textSecondary};
    font-size: 13px;
    line-height: 1.5;
`;

const ErrorState = ({
    title = 'Something went wrong',
    message,
    detail,
    status,
    actionLabel = 'Try again',
    onRetry
}) => {
    return (
        <Wrapper>
            <Content>
                <IconWrap>
                    <WarningAmber fontSize="small" />
                </IconWrap>
                <Typography variant="subtitle1" sx={{ color: tokens.colors.textPrimary, fontWeight: 700, fontSize: '15px' }}>
                    {title}
                </Typography>
                {message && <Detail>{message}</Detail>}
                {(status || detail) && (
                    <Detail sx={{ color: tokens.colors.textMuted, fontSize: '12px' }}>
                        {status ? `Status ${status}` : ''}
                        {status && detail ? ' - ' : ''}
                        {detail}
                    </Detail>
                )}
                {onRetry && (
                    <Button
                        variant="contained"
                        color="primary"
                        startIcon={<Refresh />}
                        onClick={onRetry}
                        sx={{ mt: 1 }}
                    >
                        {actionLabel}
                    </Button>
                )}
            </Content>
        </Wrapper>
    );
};

export default ErrorState;
