import { useContext } from 'react';
import { Box, styled } from '@mui/material';

import { AccountContext } from '../context/AccountProvider';
import { tokens } from '../theme/theme';

import LoginDialog from './account/LoginDialog';
import ChatDialog from './chat/ChatDialog';

const Container = styled(Box)`
  position: relative;
  width: 100%;
  min-height: 100vh;
  height: 100dvh;
  background-color: ${tokens.colors.appBg};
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
    const { account, authToken } = useContext(AccountContext);
    const isAuthenticated = Boolean(account?.sub && authToken);

    return (
        <Container>
            <TopAccent isLoggedIn={isAuthenticated} />
            {isAuthenticated ? <ChatDialog /> : <LoginDialog />}
        </Container>
    );
};

export default Messenger;
