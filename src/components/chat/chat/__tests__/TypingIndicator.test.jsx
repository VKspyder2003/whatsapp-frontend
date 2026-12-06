import '@testing-library/jest-dom';
import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { io } from 'socket.io-client';

import AccountProvider, { AccountContext } from '../../../../context/AccountProvider';
import ChatHeader from '../ChatHeader';
import Messages from '../Messages';
import {
    getMessages,
    logoutSession,
    newMessage,
    refreshSession,
    uploadFile
} from '../../../../service/api';
import {
    TYPING_HEARTBEAT_INTERVAL_MS,
    TYPING_INACTIVITY_DEBOUNCE_MS
} from '../../../../utils/typing-utils';

const mockSocketInstances = [];

jest.mock('socket.io-client', () => ({
    io: jest.fn()
}));

const createMockSocketInstance = () => {
    const listeners = {};
    const instance = {
        id: `sock-${mockSocketInstances.length + 1}`,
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

jest.mock('../../../../service/api', () => ({
    getMessages: jest.fn(),
    newMessage: jest.fn(),
    uploadFile: jest.fn(),
    markMessagesRead: jest.fn(),
    deleteMessageForMe: jest.fn(),
    deleteMessageForEveryone: jest.fn(),
    clearConversation: jest.fn(),
    refreshSession: jest.fn(),
    logoutSession: jest.fn()
}));

jest.mock('react-toastify', () => {
    const toastFn = jest.fn();
    toastFn.info = jest.fn();
    toastFn.error = jest.fn();
    return {
        toast: toastFn,
        ToastContainer: () => null
    };
});

const alice = { _id: 'u1', sub: 'alice-sub', name: 'Alice', picture: '' };
const bob = { _id: 'u2', sub: 'bob-sub', name: 'Bob', picture: '' };
const charlie = { _id: 'u3', sub: 'charlie-sub', name: 'Charlie', picture: '' };
const convAB = { _id: 'conv-ab', members: ['alice-sub', 'bob-sub'] };
const convAC = { _id: 'conv-ac', members: ['alice-sub', 'charlie-sub'] };

const renderHarness = ({ initialPartner = bob, initialConversation = convAB, mountMessages = true } = {}) => {
    const Harness = () => {
        const [partner, setPartner] = useState(initialPartner);
        const [conversation, setConversation] = useState(initialConversation);
        const [messages, setMessages] = useState([]);
        const [showMessages, setShowMessages] = useState(mountMessages);

        return (
            <AccountProvider>
                <ChatHeader
                    person={partner}
                    conversation={conversation}
                    messages={messages}
                    setMessages={setMessages}
                    isIncognito={false}
                    setIsIncognito={jest.fn()}
                />
                {showMessages && (
                    <Messages
                        person={partner}
                        conversation={conversation}
                        messages={messages}
                        setMessages={setMessages}
                        isIncognito={false}
                    />
                )}
                <button
                    type="button"
                    onClick={() => {
                        setPartner(charlie);
                        setConversation(convAC);
                    }}
                >
                    Switch To Charlie
                </button>
                <button type="button" onClick={() => setShowMessages(false)}>
                    Unmount Messages
                </button>
                <AccountContext.Consumer>
                    {(ctx) => (
                        <button
                            type="button"
                            onClick={() => ctx.setAuthSession({
                                token: 'jwt-typing-1',
                                expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
                                user: alice
                            })}
                        >
                            Authenticate Alice
                        </button>
                    )}
                </AccountContext.Consumer>
            </AccountProvider>
        );
    };

    const utils = render(<Harness />);
    return utils;
};

describe('Frontend Real-Time Typing Indicator', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockSocketInstances.length = 0;
        io.mockImplementation(() => createMockSocketInstance());
        Element.prototype.scrollIntoView = jest.fn();
        getMessages.mockResolvedValue([]);
        refreshSession.mockResolvedValue({
            token: 'jwt-typing-1',
            expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            user: alice
        });
        logoutSession.mockResolvedValue({ message: 'Logged out' });
        newMessage.mockImplementation(async (msg) => ({
            data: { ...msg, _id: 'saved-1', createdAt: new Date().toISOString() }
        }));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    test('emits typing:start once on input, heartbeats while active, debounces typing:stop on idle or clear, and stops immediately on send', async () => {
        renderHarness();

        await waitFor(() => {
            expect(mockSocketInstances[0]?.connected).toBe(true);
        });
        const sock = mockSocketInstances[0];
        const input = await screen.findByLabelText('type a message');

        jest.useFakeTimers();

        // 1. Typing begins with non-empty text -> emits typing:start once
        fireEvent.change(input, { target: { value: 'H' } });
        fireEvent.change(input, { target: { value: 'He' } });
        fireEvent.change(input, { target: { value: 'Hel' } });

        const startCalls = sock.emit.mock.calls.filter(([ev]) => ev === 'typing:start');
        expect(startCalls).toHaveLength(1);
        expect(startCalls[0][1]).toEqual({ conversationId: 'conv-ab' });
        expect('senderId' in startCalls[0][1]).toBe(false);
        expect('userSub' in startCalls[0][1]).toBe(false);

        // 2. Keep typing across heartbeat interval -> typing:heartbeat fires without duplicate typing:start
        act(() => {
            jest.advanceTimersByTime(1000);
        });
        fireEvent.change(input, { target: { value: 'Hell' } });
        act(() => {
            jest.advanceTimersByTime(1600);
        });
        const heartbeatCalls = sock.emit.mock.calls.filter(([ev]) => ev === 'typing:heartbeat');
        expect(heartbeatCalls.length).toBeGreaterThanOrEqual(1);
        expect(heartbeatCalls[0][1]).toEqual({ conversationId: 'conv-ab' });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:start')).toHaveLength(1);

        // 3. Stop typing -> typing:stop fires after 1800ms debounce
        act(() => {
            jest.advanceTimersByTime(TYPING_INACTIVITY_DEBOUNCE_MS);
        });
        const stopCalls1 = sock.emit.mock.calls.filter(([ev]) => ev === 'typing:stop');
        expect(stopCalls1).toHaveLength(1);
        expect(stopCalls1[0][1]).toEqual({ conversationId: 'conv-ab' });

        // Heartbeats must NOT continue firing after inactivity stop
        const hbCountAfterStop = sock.emit.mock.calls.filter(([ev]) => ev === 'typing:heartbeat').length;
        act(() => {
            jest.advanceTimersByTime(TYPING_HEARTBEAT_INTERVAL_MS * 2);
        });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:heartbeat').length).toBe(hbCountAfterStop);

        // 4. Clearing the composer emits typing:stop immediately
        fireEvent.change(input, { target: { value: 'Draft' } });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:start')).toHaveLength(2);
        fireEvent.change(input, { target: { value: '' } });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:stop')).toHaveLength(2);

        // 5. Sending message emits typing:stop immediately
        fireEvent.change(input, { target: { value: 'Hello Bob' } });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:start')).toHaveLength(3);

        jest.useRealTimers();
        await act(async () => {
            fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });
        });

        await waitFor(() => {
            expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:stop')).toHaveLength(3);
        });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'sendMessage')).toHaveLength(1);
    });

    test('stops typing on conversation switch, component unmount, and hidden browser tab', async () => {
        renderHarness();

        await waitFor(() => {
            expect(mockSocketInstances[0]?.connected).toBe(true);
        });
        const sock = mockSocketInstances[0];
        const input = await screen.findByLabelText('type a message');

        jest.useFakeTimers();

        // Start typing in conv-ab, then switch to Charlie (conv-ac)
        fireEvent.change(input, { target: { value: 'Switching soon' } });
        fireEvent.click(screen.getByRole('button', { name: 'Switch To Charlie' }));

        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:stop').at(-1)[1]).toEqual({
            conversationId: 'conv-ab'
        });

        // Switch back to real timers briefly so Messages re-loads conv-ac cleanly, then back to fake timers
        jest.useRealTimers();
        const inputAfterSwitch = await screen.findByLabelText('type a message');
        jest.useFakeTimers();

        fireEvent.change(inputAfterSwitch, { target: { value: 'Tab hidden test' } });
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        act(() => {
            document.dispatchEvent(new Event('visibilitychange'));
        });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:stop').at(-1)[1]).toEqual({
            conversationId: 'conv-ac'
        });
        Object.defineProperty(document, 'hidden', { configurable: true, value: false });

        // Type again then unmount Messages -> stops typing and clears timers
        fireEvent.change(inputAfterSwitch, { target: { value: 'Unmount test' } });
        fireEvent.click(screen.getByRole('button', { name: 'Unmount Messages' }));
        const stopCountOnUnmount = sock.emit.mock.calls.filter(([ev]) => ev === 'typing:stop').length;
        expect(stopCountOnUnmount).toBeGreaterThanOrEqual(3);

        act(() => {
            jest.advanceTimersByTime(TYPING_HEARTBEAT_INTERVAL_MS * 3);
        });
        expect(sock.emit.mock.calls.filter(([ev]) => ev === 'typing:stop')).toHaveLength(stopCountOnUnmount);
    });

    test('renders typing indicator for incoming typing:update, ignores own & inactive-conversation events, clears on stop/disconnect, and preserves attachment captions', async () => {
        renderHarness();

        await waitFor(() => {
            expect(mockSocketInstances[0].connected).toBe(true);
        });
        const sock = mockSocketInstances[0];

        // Initially shows Offline/Online subtitle
        expect(screen.getByText('Offline')).toBeInTheDocument();
        expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument();

        // 1. Events originating from current user MUST be ignored
        act(() => {
            sock.trigger('typing:update', {
                conversationId: 'conv-ab',
                userSub: 'alice-sub',
                isTyping: true
            });
        });
        expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument();

        // 2. Events for inactive conversations MUST NOT appear in current header
        act(() => {
            sock.trigger('typing:update', {
                conversationId: 'conv-ac',
                userSub: 'charlie-sub',
                isTyping: true
            });
        });
        expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument();

        // 3. Partner typing event in active conversation displays 'typing...' in ChatHeader
        act(() => {
            sock.trigger('typing:update', {
                conversationId: 'conv-ab',
                userSub: 'bob-sub',
                isTyping: true
            });
        });
        expect(screen.getByTestId('typing-indicator')).toHaveTextContent('typing...');
        expect(screen.queryByText('Offline')).not.toBeInTheDocument();

        // 4. Stop clears indicator back to status subtitle
        act(() => {
            sock.trigger('typing:update', {
                conversationId: 'conv-ab',
                userSub: 'bob-sub',
                isTyping: false
            });
        });
        expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument();
        expect(screen.getByText('Offline')).toBeInTheDocument();

        // 5. Socket disconnect clears stale typing state
        act(() => {
            sock.trigger('typing:update', {
                conversationId: 'conv-ab',
                userSub: 'bob-sub',
                isTyping: true
            });
        });
        expect(screen.getByTestId('typing-indicator')).toBeInTheDocument();

        act(() => {
            sock.disconnect();
        });
        expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument();

        // Reconnect without emitting typing:update -> still clean, no stale typing restored
        act(() => {
            sock.connect();
        });
        expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument();

        // 6. Existing attachment + caption flow remains unaffected while typing events fire
        uploadFile.mockResolvedValue({
            data: {
                fileId: 'file-1',
                url: 'http://localhost:8000/file/file-1',
                filename: 'notes.pdf',
                mimeType: 'application/pdf',
                size: 1024
            }
        });

        const file = new File(['%PDF-1.4'], 'notes.pdf', { type: 'application/pdf' });
        const fileInput = document.querySelector('input[type="file"]');
        fireEvent.change(fileInput, { target: { files: [file] } });

        const captionInput = await screen.findByPlaceholderText('Add a caption (optional)...');
        fireEvent.change(captionInput, { target: { value: 'Here are the notes' } });
        expect(sock.emit.mock.calls.some(([ev]) => ev === 'typing:start')).toBe(true);

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
        });

        await waitFor(() => {
            expect(uploadFile).toHaveBeenCalledTimes(1);
            expect(newMessage).toHaveBeenCalledWith(expect.objectContaining({
                type: 'file',
                text: 'Here are the notes',
                attachment: expect.objectContaining({ filename: 'notes.pdf' })
            }));
        });
        expect(sock.emit.mock.calls.some(([ev]) => ev === 'typing:stop')).toBe(true);
    });
});
