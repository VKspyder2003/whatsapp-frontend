import '@testing-library/jest-dom';
import { useContext, useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { io } from 'socket.io-client';

import {
    READINESS_STATES,
    computeBackoffDelayMs,
    createBackendReadinessManager,
    isTransientColdStartError
} from '../backend-readiness';
import AccountProvider, { AccountContext } from '../../context/AccountProvider';
import Messenger from '../../components/Messenger';
import Conversations from '../../components/chat/menu/Conversations';
import Messages from '../../components/chat/chat/Messages';
import {
    checkBackendHealth,
    getMessages,
    getUserConversations,
    getUsers,
    loginWithGoogle,
    logoutSession,
    markMessagesRead,
    newMessage,
    refreshSession,
    uploadFile
} from '../api';
import { getAuthToken, setAuthToken, clearAuthToken } from '../auth-session';

const mockSockets = [];

jest.mock('socket.io-client', () => ({
    io: jest.fn()
}));

const createMockSocket = () => {
    const listeners = {};
    const instance = {
        id: `cold-sock-${mockSockets.length + 1}`,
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
        on: jest.fn((event, fn) => {
            listeners[event] = listeners[event] || [];
            listeners[event].push(fn);
        }),
        off: jest.fn((event, fn) => {
            if (!listeners[event]) return;
            listeners[event] = listeners[event].filter((cb) => cb !== fn);
        }),
        trigger(event, payload) {
            (listeners[event] || []).forEach((fn) => fn(payload));
        }
    };
    mockSockets.push(instance);
    return instance;
};

jest.mock('@react-oauth/google', () => ({
    GoogleLogin: (props) => (
        <button
            type="button"
            onClick={() => props.onSuccess?.({ credential: 'raw-google-cred-token' })}
        >
            Mock Google Button
        </button>
    )
}));

jest.mock('../../components/chat/ChatDialog', () => () => (
    <div data-testid="authenticated-chat">Chat Shell</div>
));

jest.mock('../api', () => {
    const actual = jest.requireActual('../api');
    return {
        ...actual,
        checkBackendHealth: jest.fn(),
        loginWithGoogle: jest.fn(),
        refreshSession: jest.fn(),
        logoutSession: jest.fn(),
        getUsers: jest.fn(),
        getUserConversations: jest.fn(),
        getMessages: jest.fn(),
        markMessagesRead: jest.fn(),
        newMessage: jest.fn(),
        uploadFile: jest.fn()
    };
});

jest.mock('react-toastify', () => ({
    toast: {
        error: jest.fn(),
        success: jest.fn(),
        info: jest.fn()
    }
}));

const alice = { _id: 'u-alice', sub: 'alice-sub', name: 'Alice', email: 'alice@example.com' };
const bob = { _id: 'u-bob', sub: 'bob-sub', name: 'Bob', picture: '' };

const makeJwtWithExpSeconds = (expSeconds) => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(JSON.stringify({ sub: 'alice-sub', exp: expSeconds }));
    return `${header}.${payload}.sig`;
};

const flushMicrotasks = async () => {
    await act(async () => {
        for (let i = 0; i < 8; i += 1) {
            await Promise.resolve();
        }
    });
};

describe('Render Free-Tier Cold-Start Resilience', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.useRealTimers();
        Element.prototype.scrollIntoView = jest.fn();
        mockSockets.length = 0;
        io.mockImplementation(() => createMockSocket());
        logoutSession.mockResolvedValue({ message: 'Logged out.' });
        checkBackendHealth.mockResolvedValue({ status: 'ok' });
        getUsers.mockResolvedValue([alice, bob]);
        getUserConversations.mockResolvedValue([]);
        getMessages.mockResolvedValue([]);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });
    });

    test('transitions checking -> waking -> ready across 502/503/504 and timeout, deduplicates concurrent checks, and stops with no keep-alive loop', async () => {
        jest.useFakeTimers();

        let callCount = 0;
        const checkHealth = jest.fn(async () => {
            callCount += 1;
            if (callCount === 1) {
                const timeoutErr = new Error('timeout of 8000ms exceeded');
                timeoutErr.code = 'ECONNABORTED';
                timeoutErr.isTimeout = true;
                throw timeoutErr;
            }
            if (callCount === 2) {
                const err503 = new Error('Service Unavailable');
                err503.status = 503;
                throw err503;
            }
            return { status: 'ok' };
        });

        const manager = createBackendReadinessManager({
            checkHealth,
            maxAutoRetries: 4,
            attemptTimeoutMs: 5000,
            baseDelayMs: 1000,
            maxDelayMs: 4000,
            jitterRatio: 0.2,
            random: () => 0.5 // deterministic jitter multiplier 1.0
        });

        const observed = [];
        manager.subscribe((snap) => observed.push(snap.status));

        // Concurrent starts share a single cycle (no duplicate health requests)
        const p1 = manager.start();
        const p2 = manager.start();
        expect(p1).toBe(p2);

        await flushMicrotasks();
        expect(callCount).toBe(1);
        expect(manager.getSnapshot().status).toBe(READINESS_STATES.WAKING);

        // Retry 1 after 1000ms -> hits 503 -> stays waking
        await act(async () => {
            jest.advanceTimersByTime(1000);
        });
        await flushMicrotasks();
        expect(callCount).toBe(2);
        expect(manager.getSnapshot().status).toBe(READINESS_STATES.WAKING);

        // Retry 2 after 2000ms -> succeeds -> ready
        await act(async () => {
            jest.advanceTimersByTime(2000);
        });
        await p1;
        expect(callCount).toBe(3);
        expect(manager.getSnapshot().status).toBe(READINESS_STATES.READY);
        expect(observed[0]).toBe(READINESS_STATES.CHECKING);
        expect(observed).toContain(READINESS_STATES.WAKING);
        expect(observed[observed.length - 1]).toBe(READINESS_STATES.READY);

        // Advance time far ahead: zero keep-alive polling loops occur once ready
        await act(async () => {
            jest.advanceTimersByTime(120000);
        });
        expect(callCount).toBe(3);

        // Helper checks transient vs auth status errors accurately
        expect(isTransientColdStartError({ status: 502 })).toBe(true);
        expect(isTransientColdStartError({ status: 504 })).toBe(true);
        expect(isTransientColdStartError({ status: 401 })).toBe(false);
        expect(isTransientColdStartError({ status: 403 })).toBe(false);

        const d0 = computeBackoffDelayMs(0, { baseDelayMs: 2000, maxDelayMs: 15000, jitterRatio: 0.25, random: () => 0 });
        const d0High = computeBackoffDelayMs(0, { baseDelayMs: 2000, maxDelayMs: 15000, jitterRatio: 0.25, random: () => 1 });
        expect(d0).toBe(1500);
        expect(d0High).toBe(2500);

        manager.dispose();
        jest.useRealTimers();
    });

    test('handles retry exhaustion into unavailable, keeps login shell usable, and recovers on manual Retry', async () => {
        jest.useFakeTimers();

        let shouldSucceed = false;
        const healthSpy = jest.fn(async () => {
            if (!shouldSucceed) {
                const netErr = new Error('Unable to reach the server.');
                netErr.isNetworkError = true;
                throw netErr;
            }
            return { status: 'ok' };
        });

        const manager = createBackendReadinessManager({
            checkHealth: healthSpy,
            maxAutoRetries: 2,
            baseDelayMs: 500,
            maxDelayMs: 2000,
            random: () => 0.5
        });

        const failedRefresh = new Error('Unable to reach the server.');
        failedRefresh.isNetworkError = true;
        refreshSession.mockRejectedValue(failedRefresh);

        render(
            <AccountProvider readinessManager={manager}>
                <Messenger />
            </AccountProvider>
        );

        await flushMicrotasks();
        expect(screen.getByTestId('backend-status-indicator')).toHaveAttribute('data-backend-status', 'waking');
        expect(screen.getByRole('button', { name: 'Mock Google Button' })).toBeInTheDocument();

        // Exhaust automatic retries cleanly (2 retries -> 3 total attempts)
        await act(async () => {
            jest.advanceTimersByTime(500);
        });
        await flushMicrotasks();
        await act(async () => {
            jest.advanceTimersByTime(1000);
        });
        await flushMicrotasks();

        expect(healthSpy).toHaveBeenCalledTimes(3);
        const unavailableBanner = screen.getByTestId('backend-status-indicator');
        expect(unavailableBanner).toHaveAttribute('data-backend-status', 'unavailable');
        expect(unavailableBanner).toHaveTextContent(/unavailable/i);

        // No further automatic retries happen once unavailable
        await act(async () => {
            jest.advanceTimersByTime(60000);
        });
        expect(healthSpy).toHaveBeenCalledTimes(3);

        // Manual retry wakes and marks ready without page reload
        shouldSucceed = true;
        fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
        await flushMicrotasks();

        expect(healthSpy).toHaveBeenCalledTimes(4);
        expect(screen.queryByTestId('backend-status-indicator')).not.toBeInTheDocument();

        manager.dispose();
        jest.useRealTimers();
    });

    test('preserves auth session on transient failures, completes pending cold-start refresh on wake, and never auto-duplicates Google login', async () => {
        jest.useFakeTimers();

        let backendAwake = false;
        const healthSpy = jest.fn(async () => {
            if (!backendAwake) {
                const err502 = new Error('Bad Gateway');
                err502.status = 502;
                throw err502;
            }
            return { status: 'ok' };
        });

        const manager = createBackendReadinessManager({
            checkHealth: healthSpy,
            maxAutoRetries: 3,
            baseDelayMs: 1000,
            maxDelayMs: 4000,
            random: () => 0.5
        });

        // Startup refresh fails transiently (503) while backend is asleep
        const coldErr = new Error('Service Unavailable');
        coldErr.status = 503;
        refreshSession.mockRejectedValueOnce(coldErr);

        const futureJwt = makeJwtWithExpSeconds(Math.floor(Date.now() / 1000) + 1800);
        refreshSession.mockResolvedValueOnce({
            token: futureJwt,
            expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            user: alice
        });

        // Google login attempt while waking fails with 503 -> shown once, NOT automatically retried
        loginWithGoogle.mockRejectedValueOnce(coldErr);

        render(
            <AccountProvider readinessManager={manager}>
                <Messenger />
            </AccountProvider>
        );

        await flushMicrotasks();
        expect(screen.getByTestId('backend-status-indicator')).toHaveAttribute('data-backend-status', 'waking');

        // User tries Google Login while backend is waking -> called strictly once, shows friendly message
        fireEvent.click(screen.getByRole('button', { name: 'Mock Google Button' }));
        await flushMicrotasks();
        expect(loginWithGoogle).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('alert')).toHaveTextContent(/waking up/i);

        // Backend wakes on next readiness retry -> pending startup refresh restores authenticated session
        backendAwake = true;
        await act(async () => {
            jest.advanceTimersByTime(1000);
        });
        await flushMicrotasks();

        expect(loginWithGoogle).toHaveBeenCalledTimes(1);
        expect(refreshSession).toHaveBeenCalledTimes(2);
        expect(getAuthToken()).toBe(futureJwt);
        expect(screen.getByTestId('authenticated-chat')).toBeInTheDocument();

        // While already authenticated, a transient socket transport connect_error does NOT wipe JWT/session
        const sock = mockSockets[0];
        expect(sock.connect).toHaveBeenCalledTimes(1);
        await act(async () => {
            sock.connected = false;
            sock.trigger('connect_error', { message: 'websocket error' });
        });
        expect(getAuthToken()).toBe(futureJwt);
        expect(screen.getByTestId('authenticated-chat')).toBeInTheDocument();

        manager.dispose();
        jest.useRealTimers();
    });

    test('reconnects socket on wake, respects JWT expiry, restores presence/typing, and refreshes conversations without duplicate listeners', async () => {
        jest.useFakeTimers();

        let backendHealthy = true;
        const manager = createBackendReadinessManager({
            checkHealth: jest.fn(async () => {
                if (!backendHealthy) {
                    const err504 = new Error('Gateway Timeout');
                    err504.status = 504;
                    throw err504;
                }
                return { status: 'ok' };
            }),
            maxAutoRetries: 3,
            baseDelayMs: 500,
            maxDelayMs: 2000,
            random: () => 0.5
        });

        const validJwt = makeJwtWithExpSeconds(Math.floor(Date.now() / 1000) + 1800);
        refreshSession.mockResolvedValue({
            token: validJwt,
            expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            user: alice
        });

        const TypingAndStatusProbe = () => {
            const ctx = useContext(AccountContext);
            return (
                <div>
                    <div data-testid="typing-count">{Object.keys(ctx.typingStates || {}).length}</div>
                    <div data-testid="reconnect-count">{ctx.socketReconnectCount}</div>
                    <button
                        type="button"
                        onClick={() => ctx.setTypingStates({ conv1: { 'bob-sub': Date.now() + 5000 } })}
                    >
                        Set Stale Typing
                    </button>
                </div>
            );
        };

        const { unmount } = render(
            <AccountProvider readinessManager={manager}>
                <TypingAndStatusProbe />
                <Conversations text="" />
            </AccountProvider>
        );

        await flushMicrotasks();
        const sock = mockSockets[0];
        expect(sock.connect).toHaveBeenCalledTimes(1);
        expect(sock.emit).toHaveBeenCalledWith('addUser', expect.objectContaining({ sub: 'alice-sub' }));
        expect(getUsers).toHaveBeenCalledTimes(1);
        expect(getUserConversations).toHaveBeenCalledTimes(1);

        // Set stale typing state, then simulate backend sleeping + disconnect/connect_error
        fireEvent.click(screen.getByRole('button', { name: 'Set Stale Typing' }));
        expect(screen.getByTestId('typing-count')).toHaveTextContent('1');

        backendHealthy = false;
        await act(async () => {
            sock.connected = false;
            sock.trigger('disconnect', 'transport close');
            sock.trigger('connect_error', { message: 'xhr poll error' });
        });
        await flushMicrotasks();

        // Typing state cleared on disconnect; auth preserved
        expect(screen.getByTestId('typing-count')).toHaveTextContent('0');
        expect(getAuthToken()).toBe(validJwt);

        // Backend wakes -> readiness returns ready -> socket reconnects once, restores presence, and refreshes conversations
        backendHealthy = true;
        await act(async () => {
            jest.advanceTimersByTime(500);
        });
        await flushMicrotasks();

        expect(sock.connect).toHaveBeenCalledTimes(2);
        expect(sock.emit).toHaveBeenCalledWith('addUser', expect.objectContaining({ sub: 'alice-sub' }));
        expect(screen.getByTestId('reconnect-count')).toHaveTextContent('1');
        expect(getUsers).toHaveBeenCalledTimes(2);
        expect(getUserConversations).toHaveBeenCalledTimes(2);

        // Verify socket listeners are registered only once (not duplicated on reconnect)
        const getMessageRegistrations = sock.on.mock.calls.filter(([eventName]) => eventName === 'getMessage');
        expect(getMessageRegistrations).toHaveLength(1);

        // Unmount first provider before testing an expired-token wake cycle
        unmount();
        manager.dispose();

        // If JWT expires while backend is sleeping, wake refreshes via refreshSession instead of reconnecting expired token
        jest.useRealTimers();

        const shortLivedJwt = makeJwtWithExpSeconds(Math.floor(Date.now() / 1000) + 1);
        const freshJwt = makeJwtWithExpSeconds(Math.floor(Date.now() / 1000) + 3600);
        const expiredManager = createBackendReadinessManager({
            checkHealth: jest.fn(async () => {
                if (!backendHealthy) {
                    const err504 = new Error('Gateway Timeout');
                    err504.status = 504;
                    throw err504;
                }
                return { status: 'ok' };
            }),
            maxAutoRetries: 12,
            baseDelayMs: 180,
            maxDelayMs: 180,
            random: () => 0.5
        });

        refreshSession.mockResolvedValueOnce({
            token: shortLivedJwt,
            expiresAt: new Date(Date.now() + 1000).toISOString(),
            user: alice
        });

        render(
            <AccountProvider readinessManager={expiredManager}>
                <TypingAndStatusProbe />
            </AccountProvider>
        );
        await waitFor(() => {
            expect(getAuthToken()).toBe(shortLivedJwt);
        });

        const sock2 = mockSockets[1];
        expect(sock2.connect).toHaveBeenCalledTimes(1);

        // Backend sleeps -> socket disconnects while token expires during the outage
        backendHealthy = false;
        const offlineErr = new Error('Gateway Timeout');
        offlineErr.status = 504;
        refreshSession.mockRejectedValueOnce(offlineErr);

        act(() => {
            sock2.connected = false;
            sock2.trigger('disconnect', 'transport close');
            sock2.trigger('connect_error', { message: 'xhr poll error' });
        });

        await waitFor(() => {
            expect(expiredManager.getSnapshot().attempt).toBeGreaterThanOrEqual(7);
        }, { timeout: 4000 });

        sock2.connect.mockClear();
        refreshSession.mockResolvedValueOnce({
            token: freshJwt,
            expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
            user: alice
        });

        backendHealthy = true;
        await waitFor(() => {
            expect(getAuthToken()).toBe(freshJwt);
        }, { timeout: 3000 });

        await waitFor(() => {
            expect(sock2.auth).toEqual({ token: freshJwt });
            expect(sock2.connect).toHaveBeenCalledTimes(1);
        });

        expiredManager.dispose();
    });

    test('never auto-retries POST message creation on unknown failure, preserves text/attachment drafts, and avoids duplicate messages', async () => {
        const reportTransient = jest.fn();
        const socketRef = { current: createMockSocket() };
        const conversation = { _id: 'conv-1', members: ['alice-sub', 'bob-sub'] };

        const err503 = new Error('Unable to reach the server.');
        err503.status = 503;
        newMessage.mockRejectedValueOnce(err503);

        const Harness = () => {
            const [messages, setMessages] = useState([]);
            return (
                <AccountContext.Provider value={{
                    account: alice,
                    socket: socketRef,
                    reportBackendTransientFailure: reportTransient
                }}>
                    <Messages
                        person={bob}
                        conversation={conversation}
                        messages={messages}
                        setMessages={setMessages}
                        isIncognito={false}
                    />
                </AccountContext.Provider>
            );
        };

        render(<Harness />);
        await screen.findByText(/Ready when you are/i);

        // Prepare draft text + PDF file attachment
        const fileInput = document.querySelector('input[type="file"]');
        const pdfFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'contract.pdf', { type: 'application/pdf' });
        fireEvent.change(fileInput, { target: { files: [pdfFile] } });

        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Unsent draft caption' } });

        uploadFile.mockResolvedValueOnce({
            data: {
                fileId: 'file-1',
                url: 'http://localhost:8000/file/file-1',
                filename: 'contract.pdf',
                mimeType: 'application/pdf',
                size: 4
            }
        });

        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(newMessage).toHaveBeenCalledTimes(1);
        });

        // Must NOT auto-retry newMessage, must report transient error, must preserve both caption & attachment
        await waitFor(() => {
            expect(reportTransient).toHaveBeenCalledTimes(1);
        });
        expect(newMessage).toHaveBeenCalledTimes(1);
        expect(input).toHaveValue('Unsent draft caption');
        expect(screen.getByTestId('composer-attachment-preview')).toHaveTextContent('contract.pdf');

        // Manual retry succeeds without re-uploading file or creating duplicate messages
        const saved = {
            _id: 'saved-cold-1',
            conversationId: 'conv-1',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'file',
            text: 'Unsent draft caption',
            attachment: {
                fileId: 'file-1',
                url: 'http://localhost:8000/file/file-1',
                filename: 'contract.pdf',
                mimeType: 'application/pdf',
                size: 4
            },
            createdAt: '2026-12-15T10:00:00.000Z'
        };
        newMessage.mockResolvedValueOnce({ data: saved });

        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(screen.getByText('Unsent draft caption')).toBeInTheDocument();
        });
        expect(uploadFile).toHaveBeenCalledTimes(1);
        expect(newMessage).toHaveBeenCalledTimes(2);
        expect(screen.getAllByText('contract.pdf')).toHaveLength(1);
        expect(input).toHaveValue('');
        expect(screen.queryByTestId('composer-attachment-preview')).not.toBeInTheDocument();

        // axios interceptor must NOT call /health with Bearer token even when an in-memory JWT exists
        const { checkBackendHealth: realCheckBackendHealth } = jest.requireActual('../api');
        setAuthToken('secret-jwt-should-not-leak-to-health');
        const originalAdapter = axios.defaults.adapter;
        let capturedHealthAuth = 'unset';
        axios.defaults.adapter = async (config) => {
            capturedHealthAuth = config.headers?.Authorization || config.headers?.get?.('Authorization') || null;
            return { data: { status: 'ok' }, status: 200, statusText: 'OK', headers: {}, config };
        };
        try {
            await realCheckBackendHealth();
            expect(capturedHealthAuth).toBeNull();
        } finally {
            clearAuthToken();
            axios.defaults.adapter = originalAdapter;
        }
    });
});
