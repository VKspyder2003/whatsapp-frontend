import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, act, fireEvent, waitFor, within } from '@testing-library/react';
import { toast } from 'react-toastify';

import Conversations from '../../menu/Conversations';
import ChatBox from '../ChatBox';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    clearConversation,
    getUsers,
    getUserConversations,
    getConversation,
    setConversation,
    getMessages,
    markMessagesRead,
    newMessage
} from '../../../../service/api';

jest.mock('../../../../service/api', () => ({
    clearConversation: jest.fn(),
    getUsers: jest.fn(),
    getUserConversations: jest.fn(),
    getConversation: jest.fn(),
    setConversation: jest.fn(),
    getMessages: jest.fn(),
    markMessagesRead: jest.fn(),
    newMessage: jest.fn(),
    uploadFile: jest.fn(),
    deleteMessageForMe: jest.fn(),
    deleteMessageForEveryone: jest.fn()
}));

jest.mock('react-toastify', () => {
    const toastFn = jest.fn();
    toastFn.info = jest.fn();
    toastFn.error = jest.fn();
    toastFn.success = jest.fn();
    return {
        toast: toastFn,
        ToastContainer: () => null
    };
});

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

    return {
        socketRef: { current: socket },
        trigger: (event, payload) => {
            const handlers = Array.from(listeners.get(event) || []);
            handlers.forEach((handler) => handler(payload));
        }
    };
};

const alice = { _id: 'mongo-alice', sub: 'user-1', name: 'Alice', picture: '' };
const bob = { _id: 'mongo-bob', sub: 'user-2', name: 'Bob', picture: '' };

const msgTime = new Date(2026, 11, 5, 10, 30, 0).toISOString();
const postClearMsgTime = new Date(2026, 11, 5, 11, 15, 0).toISOString();

const renderWorkspace = ({ initialAccount = alice, initialPartner = bob } = {}) => {
    const { socketRef, trigger } = createMockSocketRef();

    getUsers.mockResolvedValue([alice, bob]);
    getUserConversations.mockResolvedValue([
        {
            conversation: { _id: 'conv-ab', members: ['user-1', 'user-2'], message: '' },
            user: initialPartner,
            lastMessage: {
                _id: 'msg-old-1',
                conversationId: 'conv-ab',
                senderId: 'user-2',
                receiverId: 'user-1',
                type: 'text',
                text: 'How are you',
                createdAt: msgTime
            },
            unreadCount: 0,
            updatedAt: msgTime
        }
    ]);
    getConversation.mockResolvedValue({
        _id: 'conv-ab',
        members: ['user-1', 'user-2'],
        message: 'How are you',
        updatedAt: msgTime
    });
    getMessages.mockResolvedValue([
        {
            _id: 'msg-old-1',
            conversationId: 'conv-ab',
            senderId: 'user-2',
            receiverId: 'user-1',
            type: 'text',
            text: 'How are you',
            createdAt: msgTime
        }
    ]);
    markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });

    const Harness = () => {
        const [person, setPerson] = useState(initialPartner);
        const [readConversationId, setReadConversationId] = useState(null);
        const [lastSentMessage, setLastSentMessage] = useState(null);
        const [readSyncEvent, setReadSyncEvent] = useState(null);
        const [messageDeletionEvent, setMessageDeletionEvent] = useState(null);
        const [chatClearedEvent, setChatClearedEvent] = useState(null);
        const [updateMessage, setUpdateMessage] = useState(false);

        return (
            <AccountContext.Provider value={{
                account: initialAccount,
                person,
                setPerson,
                socket: socketRef,
                activeUsers: [],
                readConversationId,
                setReadConversationId,
                lastSentMessage,
                setLastSentMessage,
                readSyncEvent,
                setReadSyncEvent,
                messageDeletionEvent,
                setMessageDeletionEvent,
                chatClearedEvent,
                setChatClearedEvent,
                updateMessage,
                setUpdateMessage
            }}>
                <div data-testid="sidebar">
                    <Conversations text="" />
                </div>
                <div data-testid="chat-box">
                    <ChatBox />
                </div>
            </AccountContext.Provider>
        );
    };

    const utils = render(<Harness />);
    return { ...utils, trigger };
};

describe('Part A Frontend: Per-User Clear Chat History', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();
        newMessage.mockResolvedValue({ data: null });
        setConversation.mockResolvedValue({});
    });

    test('opens Clear Chat confirmation, cancel makes no changes, and confirm clears view + sidebar to No messages yet with no stale timestamp while preserving post-clear messages', async () => {
        clearConversation.mockResolvedValue({
            message: 'Conversation cleared successfully',
            conversationId: 'conv-ab',
            userSub: 'user-1',
            clearedAt: new Date(2026, 11, 5, 11, 0, 0).toISOString()
        });

        const { trigger } = renderWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        const chatBox = screen.getByTestId('chat-box');

        await within(sidebar).findByText('How are you');
        await within(chatBox).findByText('How are you');
        expect(within(sidebar).getByText('10:30')).toBeInTheDocument();

        // Open menu -> Clear Chat -> Cancel makes no changes
        fireEvent.click(within(chatBox).getByRole('button', { name: 'More Options' }));
        fireEvent.click(await screen.findByText('Clear Chat'));
        expect(await screen.findByText('Clear Chat?')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Keep Chat' }));
        await waitFor(() => {
            expect(screen.queryByText('Clear Chat?')).not.toBeInTheDocument();
        });
        expect(clearConversation).not.toHaveBeenCalled();
        expect(within(chatBox).getByText('How are you')).toBeInTheDocument();
        expect(within(sidebar).getByText('How are you')).toBeInTheDocument();

        // Open confirmation again -> Confirm Clear Chat
        fireEvent.click(within(chatBox).getByRole('button', { name: 'More Options' }));
        fireEvent.click(await screen.findByText('Clear Chat'));
        const confirmBtn = await screen.findByRole('button', { name: 'Clear Chat' });
        fireEvent.click(confirmBtn);

        await waitFor(() => {
            expect(clearConversation).toHaveBeenCalledWith('conv-ab');
        });

        // Chat window is emptied and sidebar shows 'No messages yet' with old preview & timestamp gone
        expect(within(chatBox).queryByText('How are you')).not.toBeInTheDocument();
        expect(within(sidebar).queryByText('How are you')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('No messages yet')).toBeInTheDocument();
        expect(within(sidebar).queryByText('10:30')).not.toBeInTheDocument();

        // New incoming message after clearing appears normally in both chat and sidebar
        act(() => {
            trigger('getMessage', {
                _id: 'msg-new-after',
                conversationId: 'conv-ab',
                senderId: 'user-2',
                receiverId: 'user-1',
                type: 'text',
                text: 'After clear hello!',
                createdAt: postClearMsgTime
            });
        });

        expect(await within(chatBox).findByText('After clear hello!')).toBeInTheDocument();
        expect(await within(sidebar).findByText('After clear hello!')).toBeInTheDocument();
        expect(within(sidebar).getByText('11:15')).toBeInTheDocument();
    });

    test('rolls back optimistic Clear Chat in both active chat and sidebar when API fails', async () => {
        clearConversation.mockRejectedValue(new Error('Network clear failure'));

        renderWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        const chatBox = screen.getByTestId('chat-box');

        await within(sidebar).findByText('How are you');
        await within(chatBox).findByText('How are you');

        fireEvent.click(within(chatBox).getByRole('button', { name: 'More Options' }));
        fireEvent.click(await screen.findByText('Clear Chat'));
        fireEvent.click(await screen.findByRole('button', { name: 'Clear Chat' }));

        await waitFor(() => {
            expect(clearConversation).toHaveBeenCalledWith('conv-ab');
        });

        await waitFor(() => {
            expect(within(chatBox).getByText('How are you')).toBeInTheDocument();
            expect(within(sidebar).getByText('How are you')).toBeInTheDocument();
            expect(within(sidebar).queryByText('No messages yet')).not.toBeInTheDocument();
        });
        expect(toast.error).toHaveBeenCalledWith('Network clear failure');
    });

    test('handles chatCleared Socket.IO event for same-user open tabs while ignoring events for other users', async () => {
        const { trigger } = renderWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        const chatBox = screen.getByTestId('chat-box');

        await within(sidebar).findByText('How are you');
        await within(chatBox).findByText('How are you');

        // Event addressed to another user must be ignored
        act(() => {
            trigger('chatCleared', {
                conversationId: 'conv-ab',
                userSub: 'user-2',
                partnerSub: 'user-1',
                clearedAt: new Date(2026, 11, 5, 11, 0, 0).toISOString()
            });
        });

        expect(within(chatBox).getByText('How are you')).toBeInTheDocument();
        expect(within(sidebar).getByText('How are you')).toBeInTheDocument();

        // Event addressed to Alice clears her active tab & sidebar idempotently
        const clearPayload = {
            conversationId: 'conv-ab',
            userSub: 'user-1',
            partnerSub: 'user-2',
            clearedAt: new Date(2026, 11, 5, 11, 0, 0).toISOString()
        };
        act(() => {
            trigger('chatCleared', clearPayload);
            trigger('chatCleared', clearPayload);
        });

        expect(within(chatBox).queryByText('How are you')).not.toBeInTheDocument();
        expect(within(sidebar).queryByText('How are you')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('No messages yet')).toBeInTheDocument();
    });
});
