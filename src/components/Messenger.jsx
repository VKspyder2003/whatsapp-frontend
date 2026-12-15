import { useContext } from 'react';
import { Box, styled } from '@mui/material';

import { AccountContext } from '../context/AccountProvider';
import { tokens } from '../theme/theme';

import LoginDialog from './account/LoginDialog';
import ChatDialog from './chat/ChatDialog';
import Loader from './Loader/Loader';
import BackendStatusBanner from './common/BackendStatusBanner';

const Container = styled(Box)`
  position: relative;
  width: 100%;
  height: 100%;
  height: 100svh;
  height: 100dvh;
  min-height: 0;
  background-color: ${tokens.colors.appBg};
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const MainStage = styled(Box)`
  position: relative;
  flex: 1;
  min-height: 0;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
`;

const TopAccent = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'isLoggedIn',
})(({ theme, isLoggedIn }) => ({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  height: isLoggedIn ? '116px' : '210px',
  backgroundColor: tokens.colors.primary,
  zIndex: 0,
  [theme.breakpoints.down('lg')]: {
    display: isLoggedIn ? 'none' : 'block',
  },
}));

const Messenger = () => {
    const {
        account,
        authToken,
        isAuthBootstrapping,
        backendStatus,
        retryBackendConnection
    } = useContext(AccountContext);
    const isAuthenticated = Boolean(account?.sub && authToken);

    return (
        <Container>
            <BackendStatusBanner
                status={backendStatus}
                onRetry={retryBackendConnection}
            />
            <MainStage>
                <TopAccent isLoggedIn={isAuthenticated} />
                {isAuthBootstrapping ? (
                    <Box
                        role="status"
                        aria-label="Restoring session"
                        sx={{
                            position: 'relative',
                            zIndex: 1,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 'min(420px, calc(100vw - 32px))',
                            minHeight: '220px',
                            borderRadius: tokens.radii.lg,
                            backgroundColor: tokens.colors.surface,
                            border: `1px solid ${tokens.colors.border}`,
                            boxShadow: tokens.shadows.shell
                        }}
                    >
                        <Loader fill message="Restoring your session..." />
                    </Box>
                ) : isAuthenticated ? (
                    <ChatDialog />
                ) : (
                    <LoginDialog />
                )}
            </MainStage>
        </Container>
    );
};

export default Messenger;
