import { useContext, lazy, Suspense } from 'react';
import { Paper, styled, Box } from '@mui/material';

import Menu from './menu/Menu';
import ChatBox from './chat/ChatBox';
import { AccountContext } from '../../context/AccountProvider';
import TitleManager from '../../title/TitleManager';
import Loader from '../Loader/Loader';
import { tokens } from '../../theme/theme';

const EmptyChat = lazy(() => import('./chat/EmptyChat'));

const Shell = styled(Paper)(({ theme }) => ({
    position: 'relative',
    zIndex: 1,
    display: 'flex',
    width: 'calc(100% - 32px)',
    maxWidth: '1540px',
    height: 'calc(100dvh - 32px)',
    borderRadius: tokens.radii.lg,
    overflow: 'hidden',
    backgroundColor: tokens.colors.surface,
    boxShadow: tokens.shadows.shell,
    border: `1px solid ${tokens.colors.border}`,
    [theme.breakpoints.down('lg')]: {
        width: '100%',
        maxWidth: '100%',
        height: '100dvh',
        borderRadius: 0,
        border: 'none',
        boxShadow: 'none',
    },
}));

const LeftComponent = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'hasActiveChat',
})(({ theme, hasActiveChat }) => ({
    width: tokens.layout.sidebarWidth.lg,
    flexShrink: 0,
    height: '100%',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: tokens.colors.surface,
    borderRight: `1px solid ${tokens.colors.border}`,
    [theme.breakpoints.down('lg')]: {
        width: tokens.layout.sidebarWidth.md,
    },
    [theme.breakpoints.down('md')]: {
        width: '100%',
        borderRight: 'none',
        display: hasActiveChat ? 'none' : 'flex',
    },
}));

const RightComponent = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'hasActiveChat',
})(({ theme, hasActiveChat }) => ({
    flex: 1,
    minWidth: 0,
    height: '100%',
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: tokens.colors.chatCanvas,
    [theme.breakpoints.down('md')]: {
        width: '100%',
        display: hasActiveChat ? 'flex' : 'none',
    },
}));

const ChatDialog = () => {
    const { account, person } = useContext(AccountContext);

    const hasActiveChat = Boolean(person && Object.keys(person).length);
    const pageTitle = `WhatsApp | ${account.name}`;

    return (
        <Shell elevation={0}>
            <TitleManager title={pageTitle} />
            <LeftComponent hasActiveChat={hasActiveChat}>
                <Menu />
            </LeftComponent>
            <RightComponent hasActiveChat={hasActiveChat}>
                {hasActiveChat ? (
                    <ChatBox />
                ) : (
                    <Suspense fallback={<Loader fill message="Preparing chat area..." />}>
                        <EmptyChat />
                    </Suspense>
                )}
            </RightComponent>
        </Shell>
    );
};

export default ChatDialog;
