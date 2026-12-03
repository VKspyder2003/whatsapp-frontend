import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';

import Conversations from '../Conversations';
import Messages from '../../chat/Messages';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    getUsers,
    getUserConversations,
    getConversation,
    getMessages,
    markMessagesRead
} from '../../../../service/api';

jest.mock('../../../../service/api', () => ({
    getUsers: jest.fn(),
    getUserConversations: jest.fn(),
    getConversation: jest.fn(),
    setConversation: jest.fn(),
    getMessages: jest.fn(),
    markMessagesRead: jest.fn(),
    newMessage: jest.fn(),
    uploadFile: jest.fn()
}));

const createMockSocketRef = () => {
    const listeners = new Map();

    const socket = {
        on: jest.fn((event, handler) => {
            if (!listeners.has(event)) {
                listeners.set(event, new Set());
            }
            listeners.get(event).add(handler);
        }),
        off: jest.fn((event, handler) => {
            listeners.get(event)?.delete(handler);
        }),
        emit: jest.fn()
    };

    const trigger = (event, payload) => {
        const handlers = Array.from(listeners.get(event) || []);
        handlers.forEach((handler) => handler(payload));
    };

    return { socketRef: { current: socket }, trigger };
};

const account = { sub: 'user-1', name: 'Alice' };
const bob = { _id: 'mongo-bob', sub: 'user-2', name: 'Bob', picture: '' };
const charlie = { _id: 'mongo-charlie', sub: 'user-3', name: 'Charlie', picture: '' };

const normalInitialTime = new Date(2026, 11, 4, 10, 15, 0).toISOString();
const normalNewTime = new Date(2026, 11, 4, 10, 30, 0).toISOString();
const incognitoTime = new Date(2026, 11, 4, 11, 45, 0).toISOString();

describe('Conversations incognito sidebar preview guard', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();

        getUsers.mockResolvedValue([account, bob, charlie]);
        getUserConversations.mockResolvedValue([
            {
                conversation: { _id: 'conv-bob', members: ['user-1', 'user-2'] },
                user: bob,
                lastMessage: {
                    text: 'Normal persisted hello',
                    createdAt: normalInitialTime
                },
                unreadCount: 0,
                updatedAt: normalInitialTime
            }
        ]);
        // Charlie has no prior normal persisted messages.
        getConversation.mockResolvedValue(null);
        getMessages.mockResolvedValue([]);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });
    });

    const renderSidebar = () => {
        const { socketRef, trigger } = createMockSocketRef();

        const utils = render(
            <AccountContext.Provider value={{
                account,
                socket: socketRef,
                setPerson: jest.fn(),
                activeUsers: [],
                newMessageFlag: false,
                updateMessage: false,
                readConversationId: null
            }}>
                <Conversations text="" />
            </AccountContext.Provider>
        );

        return { ...utils, socketRef, trigger };
    };

    test('normal incoming message updates the sidebar preview and timestamp', async () => {
        const { trigger } = renderSidebar();

        await screen.findByText('Normal persisted hello');
        expect(screen.getByText('10:15')).toBeInTheDocument();

        act(() => {
            trigger('getMessage', {
                conversationId: 'conv-bob',
                senderId: 'user-2',
                receiverId: 'user-1',
                text: 'Latest normal update',
                createdAt: normalNewTime,
                isIncognito: false
            });
        });

        expect(screen.getByText('Latest normal update')).toBeInTheDocument();
        expect(screen.getByText('10:30')).toBeInTheDocument();
        expect(screen.queryByText('Normal persisted hello')).not.toBeInTheDocument();
    });

    test('incoming incognito message does not replace previous normal-message preview or timestamp', async () => {
        const { trigger } = renderSidebar();

        await screen.findByText('Normal persisted hello');
        expect(screen.getByText('10:15')).toBeInTheDocument();

        act(() => {
            trigger('getMessage', {
                conversationId: 'conv-bob',
                senderId: 'user-2',
                receiverId: 'user-1',
                text: 'Secret incognito message',
                createdAt: incognitoTime,
                isIncognito: true
            });
        });

        expect(screen.getByText('Normal persisted hello')).toBeInTheDocument();
        expect(screen.getByText('10:15')).toBeInTheDocument();
        expect(screen.queryByText('Secret incognito message')).not.toBeInTheDocument();
        expect(screen.queryByText('11:45')).not.toBeInTheDocument();
    });

    test('conversation with no previous normal message does not display an incognito message as its preview', async () => {
        const { trigger } = renderSidebar();

        await screen.findByText('Charlie');
        await waitFor(() => {
            expect(getConversation).toHaveBeenCalledWith({
                senderId: 'user-1',
                receiverId: 'user-3'
            });
        });

        act(() => {
            trigger('getMessage', {
                conversationId: 'conv-charlie',
                senderId: 'user-3',
                receiverId: 'user-1',
                text: 'Incognito with no history',
                createdAt: incognitoTime,
                isIncognito: true
            });
        });

        expect(screen.queryByText('Incognito with no history')).not.toBeInTheDocument();
        expect(screen.queryByText('11:45')).not.toBeInTheDocument();
    });

    test('incognito messages remain visible in the active chat for both sender and receiver without updating sidebar', async () => {
        const { socketRef, trigger } = createMockSocketRef();
        const conversation = { _id: 'conv-bob', members: ['user-1', 'user-2'] };

        const ActiveChatHarness = () => {
            const [messages, setMessages] = useState([]);
            return (
                <AccountContext.Provider value={{
                    account,
                    socket: socketRef,
                    setPerson: jest.fn(),
                    activeUsers: [],
                    newMessageFlag: false,
                    updateMessage: false,
                    readConversationId: null
                }}>
                    <Conversations text="" />
                    <Messages
                        person={bob}
                        conversation={conversation}
                        messages={messages}
                        setMessages={setMessages}
                        isIncognito={true}
                    />
                </AccountContext.Provider>
            );
        };

        render(<ActiveChatHarness />);

        await screen.findByText('Normal persisted hello');
        await screen.findByText(/Ready when you are/i);

        // Incoming incognito message renders in active chat, not in sidebar
        act(() => {
            trigger('getMessage', {
                _id: 'incog-in-1',
                conversationId: 'conv-bob',
                senderId: 'user-2',
                receiverId: 'user-1',
                text: 'Incoming incognito text',
                createdAt: incognitoTime,
                isIncognito: true
            });
        });

        expect(screen.getByText('Incoming incognito text')).toBeInTheDocument();
        expect(screen.getByText('Normal persisted hello')).toBeInTheDocument();
        expect(screen.getByText('10:15')).toBeInTheDocument();

        // Sending incognito message renders in active chat, leaves sidebar unchanged
        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Outgoing incognito text' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        expect(await screen.findByText('Outgoing incognito text')).toBeInTheDocument();
        expect(screen.getByText('Normal persisted hello')).toBeInTheDocument();
        expect(screen.getByText('10:15')).toBeInTheDocument();
    });
});
