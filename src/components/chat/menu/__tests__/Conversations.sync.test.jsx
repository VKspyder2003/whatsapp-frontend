import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, act, fireEvent, waitFor, within } from '@testing-library/react';
import { toast } from 'react-toastify';

import Conversations from '../Conversations';
import Messages from '../../chat/Messages';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    getUsers,
    getUserConversations,
    getConversation,
    getMessages,
    markMessagesRead,
    newMessage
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

jest.mock('react-toastify', () => ({
    toast: {
        error: jest.fn()
    }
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

    return { socketRef: { current: socket }, trigger, emit: socket.emit };
};

const alice = { _id: 'mongo-alice', sub: 'user-1', name: 'Alice', picture: '' };
const bob = { _id: 'mongo-bob', sub: 'user-2', name: 'Bob', picture: '' };
const charlie = { _id: 'mongo-charlie', sub: 'user-3', name: 'Charlie', picture: '' };

const bobInitialTime = new Date(2026, 11, 4, 10, 15, 0).toISOString();
const charlieFirstTime = new Date(2026, 11, 4, 10, 45, 0).toISOString();
const bobSecondTime = new Date(2026, 11, 4, 11, 0, 0).toISOString();
const incognitoTime = new Date(2026, 11, 4, 11, 30, 0).toISOString();

const renderSyncedWorkspace = ({
    initialSummaries = [
        {
            conversation: { _id: 'conv-bob', members: ['user-1', 'user-2'] },
            user: bob,
            lastMessage: {
                _id: 'msg-bob-0',
                senderId: 'user-2',
                receiverId: 'user-1',
                conversationId: 'conv-bob',
                text: 'Existing Bob message',
                createdAt: bobInitialTime
            },
            unreadCount: 0,
            updatedAt: bobInitialTime
        }
    ],
    activePerson = null,
    activeConversation = null,
    isIncognito = false,
    showMessages = false
} = {}) => {
    const { socketRef, trigger, emit } = createMockSocketRef();

    const Harness = () => {
        const [person, setPerson] = useState(activePerson || {});
        const [messages, setMessages] = useState([]);
        const [lastSentMessage, setLastSentMessage] = useState(null);

        return (
            <AccountContext.Provider value={{
                account: alice,
                person,
                setPerson,
                socket: socketRef,
                activeUsers: [],
                readConversationId: null,
                lastSentMessage,
                setLastSentMessage
            }}>
                <div data-testid="sidebar">
                    <Conversations text="" />
                </div>
                {showMessages && (
                    <div data-testid="chat-pane">
                        <Messages
                            person={person}
                            conversation={activeConversation}
                            messages={messages}
                            setMessages={setMessages}
                            isIncognito={isIncognito}
                        />
                    </div>
                )}
            </AccountContext.Provider>
        );
    };

    getUserConversations.mockResolvedValue(initialSummaries);
    const utils = render(<Harness />);
    return { ...utils, socketRef, trigger, emit };
};

describe('Conversations real-time promotion and synchronization', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();

        getUsers.mockResolvedValue([alice, bob, charlie]);
        getConversation.mockResolvedValue(null);
        getMessages.mockResolvedValue([]);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });
    });

    test('moves sender from START NEW CHAT into YOUR CHATS sorted first with preview and timestamp on first incoming normal message', async () => {
        const { trigger } = renderSyncedWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        await within(sidebar).findByText('Existing Bob message');
        expect(within(sidebar).getByText('Charlie')).toBeInTheDocument();
        expect(within(sidebar).getByText('Start new chat')).toBeInTheDocument();

        act(() => {
            trigger('getMessage', {
                _id: 'msg-charlie-1',
                conversationId: 'conv-charlie',
                senderId: 'user-3',
                receiverId: 'user-1',
                type: 'text',
                text: 'Hi Alice, first message!',
                createdAt: charlieFirstTime,
                isIncognito: false
            });
        });

        // Charlie moved into YOUR CHATS with preview & timestamp, and START NEW CHAT is gone
        expect(within(sidebar).getByText('Hi Alice, first message!')).toBeInTheDocument();
        expect(within(sidebar).getByText('10:45')).toBeInTheDocument();
        expect(within(sidebar).queryByText('Start new chat')).not.toBeInTheDocument();
        expect(within(sidebar).getAllByText('Charlie')).toHaveLength(1);

        // Most recently active conversation (Charlie at 10:45) sorts above Bob (10:15)
        const rows = within(sidebar).getAllByRole('button');
        expect(rows).toHaveLength(2);
        expect(within(rows[0]).getByText('Charlie')).toBeInTheDocument();
        expect(within(rows[1]).getByText('Bob')).toBeInTheDocument();
    });

    test('promotes recipient on sender sidebar after successful first normal message and updates existing row without duplicates on follow-up sends', async () => {
        const charlieConversation = { _id: 'conv-charlie', members: ['user-1', 'user-3'] };

        newMessage
            .mockResolvedValueOnce({
                data: {
                    _id: 'msg-sent-1',
                    conversationId: 'conv-charlie',
                    senderId: 'user-1',
                    receiverId: 'user-3',
                    type: 'text',
                    text: 'First hello to Charlie',
                    createdAt: charlieFirstTime
                }
            })
            .mockResolvedValueOnce({
                data: {
                    _id: 'msg-sent-2',
                    conversationId: 'conv-charlie',
                    senderId: 'user-1',
                    receiverId: 'user-3',
                    type: 'text',
                    text: 'Follow-up to Charlie',
                    createdAt: bobSecondTime
                }
            });

        renderSyncedWorkspace({
            activePerson: charlie,
            activeConversation: charlieConversation,
            showMessages: true
        });

        const sidebar = screen.getByTestId('sidebar');
        await within(sidebar).findByText('Existing Bob message');
        await screen.findByText(/Ready when you are/i);

        const input = screen.getByLabelText('type a message');

        // Send first normal message to Charlie (currently in START NEW CHAT)
        fireEvent.change(input, { target: { value: 'First hello to Charlie' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(within(sidebar).getByText('First hello to Charlie')).toBeInTheDocument();
        });
        expect(within(sidebar).getByText('10:45')).toBeInTheDocument();
        expect(within(sidebar).queryByText('Start new chat')).not.toBeInTheDocument();
        expect(within(sidebar).getAllByRole('button')).toHaveLength(2);

        // Send a second normal message in the now-existing Charlie conversation
        fireEvent.change(input, { target: { value: 'Follow-up to Charlie' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(within(sidebar).getByText('Follow-up to Charlie')).toBeInTheDocument();
        });
        expect(within(sidebar).queryByText('First hello to Charlie')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('11:00')).toBeInTheDocument();
        expect(within(sidebar).getAllByText('Charlie')).toHaveLength(1);
        expect(within(sidebar).getAllByRole('button')).toHaveLength(2);
    });

    test('updates and promotes sidebar conversation even while recipient is viewing a different active chat', async () => {
        const { trigger } = renderSyncedWorkspace({
            activePerson: bob,
            activeConversation: { _id: 'conv-bob', members: ['user-1', 'user-2'] },
            showMessages: true
        });

        const sidebar = screen.getByTestId('sidebar');
        const chatPane = screen.getByTestId('chat-pane');
        await within(sidebar).findByText('Existing Bob message');

        act(() => {
            trigger('getMessage', {
                _id: 'msg-charlie-other-view',
                conversationId: 'conv-charlie',
                senderId: 'user-3',
                receiverId: 'user-1',
                type: 'text',
                text: 'Ping while you chat with Bob',
                createdAt: charlieFirstTime,
                isIncognito: false
            });
        });

        // Sidebar promotes Charlie above Bob, while Bob's active chat does not render Charlie's message
        expect(within(sidebar).getByText('Ping while you chat with Bob')).toBeInTheDocument();
        expect(within(sidebar).queryByText('Start new chat')).not.toBeInTheDocument();
        expect(within(chatPane).queryByText('Ping while you chat with Bob')).not.toBeInTheDocument();

        const rows = within(sidebar).getAllByRole('button');
        expect(within(rows[0]).getByText('Charlie')).toBeInTheDocument();
        expect(within(rows[1]).getByText('Bob')).toBeInTheDocument();
    });

    test('duplicate Socket.IO getMessage events do not create duplicate conversation rows', async () => {
        const { trigger } = renderSyncedWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        await within(sidebar).findByText('Existing Bob message');

        const duplicatePayload = {
            _id: 'msg-charlie-dup',
            conversationId: 'conv-charlie',
            senderId: 'user-3',
            receiverId: 'user-1',
            type: 'text',
            text: 'Delivered twice',
            createdAt: charlieFirstTime,
            isIncognito: false
        };

        act(() => {
            trigger('getMessage', duplicatePayload);
            trigger('getMessage', duplicatePayload);
        });

        expect(within(sidebar).getAllByText('Charlie')).toHaveLength(1);
        expect(within(sidebar).getAllByText('Delivered twice')).toHaveLength(1);
        expect(within(sidebar).getAllByRole('button')).toHaveLength(2);
    });

    test('incognito messages neither promote START NEW CHAT users nor overwrite normal sidebar previews', async () => {
        const { trigger } = renderSyncedWorkspace({
            activePerson: charlie,
            activeConversation: { _id: 'conv-charlie', members: ['user-1', 'user-3'] },
            isIncognito: true,
            showMessages: true
        });

        const sidebar = screen.getByTestId('sidebar');
        await within(sidebar).findByText('Existing Bob message');
        expect(within(sidebar).getByText('Start new chat')).toBeInTheDocument();

        // Incoming incognito message from Charlie (who is in START NEW CHAT)
        act(() => {
            trigger('getMessage', {
                _id: 'incog-charlie-1',
                conversationId: 'conv-charlie',
                senderId: 'user-3',
                receiverId: 'user-1',
                type: 'text',
                text: 'Secret incoming hello',
                createdAt: incognitoTime,
                isIncognito: true
            });
        });

        // Outgoing incognito message to Charlie
        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Secret outgoing reply' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        expect(await screen.findByText('Secret outgoing reply')).toBeInTheDocument();
        expect(screen.getByText('Secret incoming hello')).toBeInTheDocument();

        // Charlie must stay in START NEW CHAT; YOUR CHATS must still only have Bob
        expect(within(sidebar).getByText('Start new chat')).toBeInTheDocument();
        expect(within(sidebar).queryByText('Secret incoming hello')).not.toBeInTheDocument();
        expect(within(sidebar).queryByText('Secret outgoing reply')).not.toBeInTheDocument();
        expect(within(sidebar).queryByText('11:30')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('Existing Bob message')).toBeInTheDocument();
    });

    test('failed normal message persistence preserves draft and does not promote START NEW CHAT contact', async () => {
        newMessage.mockRejectedValueOnce(new Error('Unable to reach the server.'));

        renderSyncedWorkspace({
            activePerson: charlie,
            activeConversation: { _id: 'conv-charlie', members: ['user-1', 'user-3'] },
            isIncognito: false,
            showMessages: true
        });

        const sidebar = screen.getByTestId('sidebar');
        await within(sidebar).findByText('Existing Bob message');
        await screen.findByText(/Ready when you are/i);

        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Failed first message' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent('Unable to reach the server.');
        });

        expect(toast.error).toHaveBeenCalledWith('Unable to reach the server.');
        expect(input).toHaveValue('Failed first message');
        expect(within(sidebar).getByText('Start new chat')).toBeInTheDocument();
        expect(within(sidebar).queryByText('Failed first message')).not.toBeInTheDocument();
    });
});
