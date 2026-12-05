import '@testing-library/jest-dom';
import { useContext } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { io } from 'socket.io-client';

import AccountProvider, { AccountContext } from '../AccountProvider';
import Messenger from '../../components/Messenger';
import { getAuthToken } from '../../service/auth-session';
import { getUsers } from '../../service/api';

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
    getUsers: jest.fn()
}));

const AuthHarness = () => {
    const ctx = useContext(AccountContext);

    return (
        <div>
            <div data-testid="auth-state">{ctx.isAuthenticated ? 'authenticated' : 'logged-out'}</div>
            <div data-testid="account-sub">{ctx.account?.sub || 'none'}</div>
            <button
                type="button"
                onClick={() => ctx.setAuthSession({
                    token: 'jwt-stage0b-token-1',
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

describe('Stage 0B: AccountProvider memory-only JWT and Socket.IO auth lifecycle', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockSocketInstances.length = 0;
        io.mockImplementation(() => createMockSocketInstance());
        window.localStorage.clear();
        window.sessionStorage.clear();
        document.cookie = '';
    });

    test('retires legacy localStorage profile on startup, keeps login screen without Socket.IO or API calls, and requires login after refresh', () => {
        window.localStorage.setItem('unrelated-pref', 'keep-me');
        window.localStorage.setItem('whatsapp-clone-account', JSON.stringify({
            sub: 'cached-spoof-user',
            name: 'Cached User'
        }));

        const { unmount } = render(
            <AccountProvider>
                <AuthHarness />
                <Messenger />
            </AccountProvider>
        );

        expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
        expect(screen.getByText(/Use WhatsApp on your computer/i)).toBeInTheDocument();
        expect(screen.queryByTestId('authenticated-chat')).not.toBeInTheDocument();

        expect(window.localStorage.getItem('whatsapp-clone-account')).toBeNull();
        expect(window.localStorage.getItem('unrelated-pref')).toBe('keep-me');
        expect(getAuthToken()).toBeNull();
        expect(getUsers).not.toHaveBeenCalled();

        const socketInstance = mockSocketInstances[0];
        expect(socketInstance.connect).not.toHaveBeenCalled();

        // Simulate logging in cleanly
        fireEvent.click(screen.getByRole('button', { name: 'Complete Login' }));
        expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated');
        expect(screen.getByTestId('authenticated-chat')).toBeInTheDocument();
        expect(getAuthToken()).toBe('jwt-stage0b-token-1');

        // Token never leaks into localStorage or sessionStorage
        const dumpLocalStorage = JSON.stringify(window.localStorage);
        const dumpSessionStorage = JSON.stringify(window.sessionStorage);
        expect(dumpLocalStorage).not.toContain('jwt-stage0b-token-1');
        expect(dumpSessionStorage).not.toContain('jwt-stage0b-token-1');

        // Re-mounting (browser refresh) loses memory state and requires Google login again
        unmount();
        render(
            <AccountProvider>
                <AuthHarness />
                <Messenger />
            </AccountProvider>
        );

        expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
        expect(screen.getByText(/Use WhatsApp on your computer/i)).toBeInTheDocument();
        expect(getAuthToken()).toBeNull();
    });

    test('connects Socket.IO only with handshake auth token, updates credentials on reauthentication, and clears everything on logout or AUTH_EXPIRED', () => {
        render(
            <AccountProvider>
                <AuthHarness />
                <Messenger />
            </AccountProvider>
        );

        const socketInstance = mockSocketInstances[0];
        expect(socketInstance.connect).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Complete Login' }));

        expect(socketInstance.auth).toEqual({ token: 'jwt-stage0b-token-1' });
        expect(socketInstance.connect).toHaveBeenCalledTimes(1);
        expect(socketInstance.emit).toHaveBeenCalledWith(
            'addUser',
            expect.objectContaining({ sub: 'verified-alice', name: 'Alice' })
        );
        const emittedPayload = socketInstance.emit.mock.calls[0][1];
        expect('token' in emittedPayload).toBe(false);

        // Reauthentication updates socket.auth and reconnects with the new JWT
        fireEvent.click(screen.getByRole('button', { name: 'Reauthenticate' }));
        expect(socketInstance.auth).toEqual({ token: 'jwt-stage0b-token-2' });
        expect(socketInstance.disconnect).toHaveBeenCalled();
        expect(socketInstance.connect).toHaveBeenCalledTimes(2);

        // Explicit logout clears token, account state, and disconnects socket
        fireEvent.click(screen.getByRole('button', { name: 'Logout Now' }));
        expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
        expect(getAuthToken()).toBeNull();
        expect(socketInstance.auth).toEqual({});
        expect(socketInstance.disconnect).toHaveBeenCalled();

        // Log back in then simulate Socket.IO rejecting expired JWT during handshake
        fireEvent.click(screen.getByRole('button', { name: 'Complete Login' }));
        expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated');

        act(() => {
            socketInstance.trigger('connect_error', {
                message: 'Authentication token has expired.',
                data: { code: 'AUTH_EXPIRED' }
            });
        });

        expect(screen.getByTestId('auth-state')).toHaveTextContent('logged-out');
        expect(getAuthToken()).toBeNull();
        expect(socketInstance.auth).toEqual({});
    });
});
