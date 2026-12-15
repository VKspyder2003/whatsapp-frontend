import { useContext, useState } from 'react';
import { Paper, Box, Typography, styled } from '@mui/material';
import { ErrorOutline, LockOutlined } from '@mui/icons-material';
import { GoogleLogin } from '@react-oauth/google';

import { qrCodeImage } from '../../constants/data';
import { AccountContext } from '../../context/AccountProvider';
import { loginWithGoogle } from '../../service/api';
import { isTransientColdStartError } from '../../service/backend-readiness';
import { tokens } from '../../theme/theme';
import TitleManager from '../../title/TitleManager';
import Loader from '../Loader/Loader';

const Card = styled(Paper)(({ theme }) => ({
    position: 'relative',
    zIndex: 1,
    width: 'min(900px, calc(100vw - 32px))',
    maxHeight: 'calc(100dvh - 32px)',
    borderRadius: tokens.radii.lg,
    border: `1px solid ${tokens.colors.border}`,
    boxShadow: tokens.shadows.shell,
    backgroundColor: tokens.colors.surface,
    overflow: 'hidden',
    display: 'flex',
    [theme.breakpoints.down('md')]: {
        flexDirection: 'column',
        overflowY: 'auto',
    },
    [theme.breakpoints.down('sm')]: {
        width: 'calc(100vw - 24px)',
        maxHeight: 'calc(100dvh - 24px)',
        borderRadius: tokens.radii.md,
    },
}));

const LeftPanel = styled(Box)(({ theme }) => ({
    flex: 1.15,
    padding: '48px 44px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    [theme.breakpoints.down('md')]: {
        padding: '32px 28px 24px',
    },
    [theme.breakpoints.down('sm')]: {
        padding: '24px 20px 18px',
    },
}));

const BrandBadge = styled(Box)`
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 12px;
    border-radius: ${tokens.radii.pill};
    background-color: ${tokens.colors.primarySoft};
    color: ${tokens.colors.primary};
    font-size: 12px;
    font-weight: 600;
    width: fit-content;
    margin-bottom: 18px;
`;

const Title = styled(Typography)(({ theme }) => ({
    fontSize: '28px',
    fontWeight: 700,
    color: tokens.colors.textPrimary,
    lineHeight: 1.2,
    letterSpacing: '-0.02em',
    marginBottom: '14px',
    [theme.breakpoints.down('sm')]: {
        fontSize: '22px',
        marginBottom: '10px',
    },
}));

const Description = styled(Typography)`
    font-size: 14.5px;
    line-height: 1.65;
    color: ${tokens.colors.textSecondary};
    margin-bottom: 24px;
`;

const StepList = styled(Box)`
    display: flex;
    flex-direction: column;
    gap: 12px;
`;

const StepItem = styled(Box)`
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 14px;
    color: ${tokens.colors.textPrimary};
`;

const StepNumber = styled(Box)`
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background-color: ${tokens.colors.surfaceMuted};
    border: 1px solid ${tokens.colors.border};
    color: ${tokens.colors.primary};
    font-size: 12px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
`;

const RightPanel = styled(Box)(({ theme }) => ({
    flex: 0.85,
    backgroundColor: tokens.colors.surfaceSubtle,
    borderLeft: `1px solid ${tokens.colors.border}`,
    padding: '40px 32px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    [theme.breakpoints.down('md')]: {
        borderLeft: 'none',
        borderTop: `1px solid ${tokens.colors.border}`,
        padding: '28px 24px 32px',
    },
}));

const QRFrame = styled(Box)`
    padding: 12px;
    background-color: ${tokens.colors.surface};
    border: 1px solid ${tokens.colors.border};
    border-radius: ${tokens.radii.md};
    box-shadow: ${tokens.shadows.xs};
    margin-bottom: 20px;
`;

const QRCode = styled('img')({
    height: 'min(200px, 48vw)',
    width: 'min(200px, 48vw)',
    display: 'block',
    borderRadius: tokens.radii.sm,
    objectFit: 'cover',
});

const HelpText = styled(Typography)`
    font-size: 13px;
    color: ${tokens.colors.textMuted};
    max-width: 260px;
    line-height: 1.5;
    margin-bottom: 18px;
`;

const ErrorBox = styled(Box)`
    color: ${tokens.colors.danger};
    margin-top: 14px;
    font-size: 13px;
    text-align: left;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border-radius: ${tokens.radii.sm};
    background-color: ${tokens.colors.dangerSoft};
    border: 1px solid ${tokens.colors.dangerBorder};
    max-width: 280px;
`;

const LoginDialog = () => {
    const { setAuthSession, reportBackendTransientFailure } = useContext(AccountContext);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const onLoginSuccess = async (res) => {
        const credential = typeof res?.credential === 'string' ? res.credential.trim() : '';
        if (!credential) {
            setError('Google credential was not provided. Please try again.');
            return;
        }

        try {
            setLoading(true);
            setError('');
            const authData = await loginWithGoogle(credential);
            if (!authData?.token || !authData?.user?.sub) {
                throw new Error('Authentication response was incomplete. Please try again.');
            }
            setAuthSession({
                token: authData.token,
                user: authData.user,
                expiresAt: authData.expiresAt
            });
        } catch (err) {
            if (isTransientColdStartError(err)) {
                reportBackendTransientFailure?.();
                setError('Server is waking up. Please wait a moment and try signing in again.');
            } else {
                setError(err?.message || 'Unable to sign in. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };

    const onLoginError = () => {
        setLoading(false);
        setError('Login failed. Please refresh and try again.');
    };

    return (
        <Card elevation={0} role="region" aria-labelledby="login-dialog-title">
            <TitleManager title="WhatsApp Login" />
            <LeftPanel>
                <BrandBadge>
                    <LockOutlined sx={{ fontSize: 14 }} />
                    <span>WhatsApp Clone</span>
                </BrandBadge>
                <Title id="login-dialog-title">Use WhatsApp on your computer</Title>
                <Description>
                    Sign in with your Google account for fast real-time messaging, incognito conversations, and media sharing.
                </Description>
                <StepList>
                    <StepItem>
                        <StepNumber>1</StepNumber>
                        <span>Sign in securely with your Google account</span>
                    </StepItem>
                    <StepItem>
                        <StepNumber>2</StepNumber>
                        <span>Pick any contact to start or resume a chat</span>
                    </StepItem>
                    <StepItem>
                        <StepNumber>3</StepNumber>
                        <span>Share messages and files in real time</span>
                    </StepItem>
                </StepList>
            </LeftPanel>

            <RightPanel>
                <QRFrame>
                    <QRCode src={qrCodeImage} alt="qr code" />
                </QRFrame>
                <HelpText>
                    Sign in with Google below to open your conversations.
                </HelpText>
                {loading ? (
                    <Loader compact message="Signing you in..." />
                ) : (
                    <GoogleLogin
                        onSuccess={onLoginSuccess}
                        onError={onLoginError}
                    />
                )}
                {error && (
                    <ErrorBox role="alert">
                        <ErrorOutline fontSize="small" />
                        <Typography variant="body2" sx={{ fontSize: '13px' }}>{error}</Typography>
                    </ErrorBox>
                )}
            </RightPanel>
        </Card>
    );
};

export default LoginDialog;
