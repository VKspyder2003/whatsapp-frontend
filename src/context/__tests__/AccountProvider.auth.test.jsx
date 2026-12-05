import '@testing-library/jest-dom';
import { useContext } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';

import AccountProvider, { AccountContext } from '../AccountProvider';
import Messenger from '../../components/Messenger';
import { getAuthToken } from '../../service/auth-session';
import { getUsers, logoutSession, refreshSession } from '../../service/api';

const mockSocketInstances = [];

jest.mock('socket.io-client', () => ({
    io: jest.fn()
}));

const createMockSocketInstance = () => {
    const listeners = {};
    const instance = {
        id: `socket-${mockSocketInstances.length + 1}`,
        connected: false,
        auth: {},
        connect: jest.fn(function connect() {
            this.connected = true;
            (listeners.connect || []).forEach((fn) => fn());
        }),
        disconnect: jest.fn(function disconnect() {
            this.connected = false;
            (listeners.disconnect || []).forEach((fn) => fn());
        }),
        emit: jest.fn(),
        on: jest.fn((event, handler) => {
            listeners[event] = listeners[event] || [];
            listeners[event].push(handler);
        }),
        off: jest.fn((event, handler) => {
            if (!listeners[event]) return;
            listeners[event] = listeners[event].filter((fn) => fn !== handler);
        }),
        trigger(event, payload) {
            (listeners[event] || []).forEach((fn) => fn(payload));
        }
    };
    mockSocketInstances.push(instance);
    return instance;
};

jest.mock('@react-oauth/google', () => ({
    GoogleLogin: () => <button type="button">Google Login Button</button>
}));

jest.mock('../../components/chat/ChatDialog', () => () => <div data-testid="authenticated-chat">Chat Shell</div>);
jest.mock('../../service/api', () => ({
    loginWithGoogle: jest.fn(),
    refreshSession: jest.fn(),
    logoutSession: jest.fn(),
    getUsers: jest.fn()
}));

const AuthHarness = () => {
    const ctx = useContext(AccountContext);

    return (
        <div>
            <div data-testid="bootstrap-state">{ctx.isAuthBootstrapping ? 'bootstrapping' : 'ready'}</div>
            <div data-testid="auth-state">{ctx.isAuthenticated ? 'authenticated' : 'logged-out'}</div>
            <div data-testid="account-sub">{ctx.account?.sub || 'none'}</div>
            <button
                type="button"
                onClick={() => ctx.setAuthSession({
                    token: 'jwt-stage0b-token-1',
                    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
                    user: {
                        _id: 'mongo-1',
                        sub: 'verified-alice',
                        name: 'Alice',
                        email: 'alice@example.com'
                    }
                })}
            >
                Complete Login
            </button>
            <button
                type="button"
                onClick={() => ctx.setAuthSession({
                    token: 'jwt-stage0b-token-2',
                    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
                    user: {
                        _id: 'mongo-1',
                        sub: 'verified-alice',
                        name: 'Alice',
                        email: 'alice@example.com'
                    }
                })}
            >
                Reauthenticate
            </button>
            <button type="button" onClick={() => ctx.logout()}>
                Logout Now
            </button>
        </div>
    );
};

describe('Part B: Persistent HttpOnly Cookie Session Restore, Memory JWT, Socket.IO Sync, and Logout', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockSocketInstances.length = 0;
        io.mockImplementation(() => createMockSocketInstance());
        window.localStorage.clear();
        window.sessionStorage.clear();
        document.cookie = '';
        logoutSession.mockResolvedValue({ message: 'Logged out successfully.' });
    });

    test('retires legacy localStorage profile, shows bootstrap loader until invalid refresh finishes, and returns to Google login without Socket.IO or storage leaks', async () => {
        window.localStorage.setItem('unrelated-pref', 'keep-me');
        window.localStorage.setItem('whatsapp-clone-account', JSON.stringify({
            sub: 'cached-spoof-user',
            name: 'Cached User'
        }));

        let rejectRefresh;
        refreshSession.mockImplementation(() => new Promise((_resolve, reject) => {
            rejectRefresh = reject;
        }));

        render(
            <AccountProvider>
                <AuthHarness />
                <Messenger />
            </AccountProvider>
        );

        // While refresh is pending, UI shows bootstrap state instead of briefly flashing LoginDialog
        expect(screen.getByTestId('bootstrap-state')).toHaveTextContent('bootstrapping');
        expect(screen.getByText(/Restoring your session/i)).toBeInTheDocument();
        expect(screen.queryByText(/Use WhatsApp on your computer/i)).not.toBeInTheDocument();
        expect(window.localStorage.getItem('whatsapp-clone-account')).toBeNull();
        expect(window.localStorage.getItem('unrelated-pref')).toBe('keep-me');
        expect(getUsers).not.toHaveBeenCalled();

        await act(async () => {
            const err = new Error('Refresh session is missing.');
            err.status = 401;
            rejectRefresh(err);
        });

        await waitFor(() => {
            expect(screen.getByTestId('bootstrap-state')).toHaveTextContent('ready');
        });
        expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
        expect(screen.getByText(/Use WhatsApp on your computer/i)).toBeInTheDocument();
        expect(screen.queryByTestId('authenticated-chat')).not.toBeInTheDocument();
        expect(getAuthToken()).toBeNull();
        expect(mockSocketInstances[0].connect).not.toHaveBeenCalled();
        // Should not loop on failed startup refresh
        expect(refreshSession).toHaveBeenCalledTimes(1);
    });

    test('restores authenticated session across page reload via refresh cookie without persisting tokens to storage', async () => {
        refreshSession.mockResolvedValue({
            token: 'restored-access-jwt-1',
            expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            user: {
                _id: 'mongo-1',
                sub: 'verified-alice',
                name: 'Alice',
                email: 'alice@example.com'
            }
        });

        const { unmount } = render(
            <AccountProvider>
                <AuthHarness />
                <Messenger />
            </AccountProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId('bootstrap-state')).toHaveTextContent('ready');
        });
        expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated');
        expect(screen.getByTestId('authenticated-chat')).toBeInTheDocument();
        expect(getAuthToken()).toBe('restored-access-jwt-1');

        const firstSocket = mockSocketInstances[0];
        await waitFor(() => {
            expect(firstSocket.auth).toEqual({ token: 'restored-access-jwt-1' });
            expect(firstSocket.connect).toHaveBeenCalledTimes(1);
        });

        // Simulate browser refresh (unmount & mount new AccountProvider with valid cookie on server)
        refreshSession.mockResolvedValueOnce({
            token: 'restored-access-jwt-2',
            expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            user: {
                _id: 'mongo-1',
                sub: 'verified-alice',
                name: 'Alice',
                email: 'alice@example.com'
            }
        });

        unmount();
        render(
            <AccountProvider>
                <AuthHarness />
                <Messenger />
            </AccountProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated');
        });
        expect(getAuthToken()).toBe('restored-access-jwt-2');
        expect(screen.getByTestId('authenticated-chat')).toBeInTheDocument();

        const dumpLocalStorage = JSON.stringify(window.localStorage);
        const dumpSessionStorage = JSON.stringify(window.sessionStorage);
        expect(dumpLocalStorage).not.toContain('restored-access-jwt');
        expect(dumpSessionStorage).not.toContain('restored-access-jwt');
        expect(document.cookie).toBe('');
    });

    test('updates Socket.IO on refresh, calls logout endpoint on explicit logout, and prevents infinite loops when refresh session is revoked', async () => {
        const failedStartupErr = new Error('No cookie yet');
        failedStartupErr.status = 401;
        refreshSession.mockRejectedValueOnce(failedStartupErr);

        render(
            <AccountProvider>
                <AuthHarness />
                <Messenger />
            </AccountProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId('bootstrap-state')).toHaveTextContent('ready');
        });

        const socketInstance = mockSocketInstances[0];
        fireEvent.click(screen.getByRole('button', { name: 'Complete Login' }));

        expect(socketInstance.auth).toEqual({ token: 'jwt-stage0b-token-1' });
        expect(socketInstance.connect).toHaveBeenCalledTimes(1);
        const emittedPayload = socketInstance.emit.mock.calls[0][1];
        expect('token' in emittedPayload).toBe(false);

        // Socket authExpired triggers silent single-flight refresh and reconnects socket cleanly with renewed JWT
        refreshSession.mockResolvedValueOnce({
            token: 'jwt-refreshed-socket',
            expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            user: {
                _id: 'mongo-1',
                sub: 'verified-alice',
                name: 'Alice',
                email: 'alice@example.com'
            }
        });

        await act(async () => {
            socketInstance.trigger('authExpired');
        });

        await waitFor(() => {
            expect(getAuthToken()).toBe('jwt-refreshed-socket');
        });
        expect(socketInstance.auth).toEqual({ token: 'jwt-refreshed-socket' });
        expect(socketInstance.connect).toHaveBeenCalledTimes(2);

        // Explicit logout calls /auth/logout, clears memory token & account state, and disconnects socket
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Logout Now' }));
        });
        await waitFor(() => {
            expect(logoutSession).toHaveBeenCalledTimes(1);
        });
        expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
        expect(getAuthToken()).toBeNull();
        expect(socketInstance.auth).toEqual({});

        // Log back in, then simulate both socket AUTH_EXPIRED AND failing refresh (revoked refresh cookie)
        fireEvent.click(screen.getByRole('button', { name: 'Complete Login' }));
        expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated');

        const revokedErr = new Error('Refresh session has been revoked.');
        revokedErr.status = 401;
        refreshSession.mockRejectedValueOnce(revokedErr);

        const refreshCallsBefore = refreshSession.mock.calls.length;
        await act(async () => {
            socketInstance.trigger('connect_error', {
                message: 'Authentication token has expired.',
                data: { code: 'AUTH_EXPIRED' }
            });
        });

        await waitFor(() => {
            expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
        });
        expect(getAuthToken()).toBeNull();
        expect(socketInstance.auth).toEqual({});
        expect(refreshSession.mock.calls.length - refreshCallsBefore).toBe(1);
    });
});
