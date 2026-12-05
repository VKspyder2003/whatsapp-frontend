import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, act, fireEvent, waitFor, within } from '@testing-library/react';
import { toast } from 'react-toastify';

import Conversations from '../../menu/Conversations';
import ChatBox from '../ChatBox';
import EmptyChat from '../EmptyChat';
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
const bob = { _id: 'mongo-bob', sub: 'user-2', name: 'Bob', picture: '', joinedAt: '2026-01-15T00:00:00.000Z' };

const msgTime = new Date(2026, 11, 5, 10, 30, 0).toISOString();
const postClearMsgTime = new Date(2026, 11, 5, 11, 15, 0).toISOString();

const renderWorkspace = ({
    initialAccount = alice,
    initialPartner = bob,
    initialSummaries = null,
    initialMessages = null
} = {}) => {
    const { socketRef, trigger } = createMockSocketRef();

    getUsers.mockResolvedValue([alice, bob]);
    getUserConversations.mockResolvedValue(
        initialSummaries ?? [
            {
                conversation: { _id: 'conv-ab', members: ['user-1', 'user-2'], message: '' },
                user: bob,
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
        ]
    );
    getConversation.mockResolvedValue({
        _id: 'conv-ab',
        members: ['user-1', 'user-2'],
        message: 'How are you',
        updatedAt: msgTime
    });
    getMessages.mockResolvedValue(
        initialMessages ?? [
            {
                _id: 'msg-old-1',
                conversationId: 'conv-ab',
                senderId: 'user-2',
                receiverId: 'user-1',
                type: 'text',
                text: 'How are you',
                createdAt: msgTime
            }
        ]
    );
    markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });

    const Harness = () => {
        const [person, setPerson] = useState(initialPartner || {});
        const [readConversationId, setReadConversationId] = useState(null);
        const [lastSentMessage, setLastSentMessage] = useState(null);
        const [readSyncEvent, setReadSyncEvent] = useState(null);
        const [messageDeletionEvent, setMessageDeletionEvent] = useState(null);
        const [chatClearedEvent, setChatClearedEvent] = useState(null);
        const [conversationDeletedEvent, setConversationDeletedEvent] = useState(null);
        const [updateMessage, setUpdateMessage] = useState(false);

        const hasActiveChat = Boolean(person && Object.keys(person).length);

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
                conversationDeletedEvent,
                setConversationDeletedEvent,
                updateMessage,
                setUpdateMessage
            }}>
                <div data-testid="sidebar">
                    <Conversations text="" />
                </div>
                <div data-testid="chat-box">
                    {hasActiveChat ? <ChatBox /> : <EmptyChat />}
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

    test('moves cleared conversation from Your Chats to Start New Chat after page reload, shows EmptyChat welcome state, reuses existing conversationId on re-select, and promotes back on new message', async () => {
        clearConversation.mockResolvedValue({
            message: 'Conversation cleared successfully',
            conversationId: 'conv-ab',
            userSub: 'user-1',
            clearedAt: new Date(2026, 11, 5, 11, 0, 0).toISOString()
        });

        // 1. Pre-reload: Alice clears Bob chat -> stays in Your Chats with 'No messages yet'
        const firstMount = renderWorkspace();
        const sidebar1 = screen.getByTestId('sidebar');
        const chatBox1 = screen.getByTestId('chat-box');

        await within(sidebar1).findByText('How are you');
        await within(chatBox1).findByText('How are you');

        fireEvent.click(within(chatBox1).getByRole('button', { name: 'More Options' }));
        fireEvent.click(await screen.findByText('Clear Chat'));
        fireEvent.click(await screen.findByRole('button', { name: 'Clear Chat' }));

        await waitFor(() => {
            expect(within(sidebar1).getByText('No messages yet')).toBeInTheDocument();
        });
        expect(within(sidebar1).getByText('Your chats')).toBeInTheDocument();
        expect(within(sidebar1).queryByText('Start new chat')).not.toBeInTheDocument();

        // 2. Simulate full browser reload:
        //    - Backend GET /conversations/user-1 omits cleared conversation (returns [])
        //    - Backend GET /message/get/conv-ab returns []
        //    - Initial person state starts empty {}
        firstMount.unmount();

        const promotedMessage = {
            _id: 'msg-reused-conv-1',
            conversationId: 'conv-ab',
            senderId: 'user-1',
            receiverId: 'user-2',
            type: 'text',
            text: 'Fresh hello after reload',
            createdAt: postClearMsgTime
        };
        newMessage.mockResolvedValue({ data: promotedMessage });

        const secondMount = renderWorkspace({
            initialPartner: {},
            initialSummaries: [],
            initialMessages: []
        });

        const sidebar2 = screen.getByTestId('sidebar');
        const chatBox2 = screen.getByTestId('chat-box');

        // Contact is absent from Your Chats and appears under Start New Chat without stale preview/timestamp
        await within(sidebar2).findByText('Start new chat');
        expect(within(sidebar2).getByText('Bob')).toBeInTheDocument();
        expect(within(sidebar2).queryByText('Your chats')).not.toBeInTheDocument();
        expect(within(sidebar2).queryByText('How are you')).not.toBeInTheDocument();
        expect(within(sidebar2).queryByText('No messages yet')).not.toBeInTheDocument();
        expect(within(sidebar2).queryByText('10:30')).not.toBeInTheDocument();

        // Empty welcome state is shown; cleared conversation is NOT automatically opened
        expect(within(chatBox2).getByText(/Select a conversation from the sidebar or start a new chat/i)).toBeInTheDocument();

        // 3. Select Bob from Start New Chat -> reuses existing conversationId 'conv-ab' and keeps old history empty
        fireEvent.click(within(sidebar2).getByText('Bob'));
        await waitFor(() => {
            expect(setConversation).toHaveBeenCalledWith({ senderId: 'user-1', receiverId: 'user-2' });
            expect(getMessages).toHaveBeenCalledWith('conv-ab');
        });
        expect(within(chatBox2).queryByText('How are you')).not.toBeInTheDocument();

        // 4. Send a new message -> reuses 'conv-ab', promotes Bob to Your Chats with NO duplicate entry
        const input = await within(chatBox2).findByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Fresh hello after reload' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(newMessage).toHaveBeenCalledWith(expect.objectContaining({
                conversationId: 'conv-ab',
                senderId: 'user-1',
                receiverId: 'user-2',
                text: 'Fresh hello after reload'
            }));
        });

        await within(chatBox2).findByText('Fresh hello after reload');
        await within(sidebar2).findByText('Your chats');
        expect(within(sidebar2).getByText('Fresh hello after reload')).toBeInTheDocument();
        expect(within(sidebar2).getByText('11:15')).toBeInTheDocument();
        expect(within(sidebar2).queryByText('Start new chat')).not.toBeInTheDocument();
        expect(within(sidebar2).getAllByText('Bob')).toHaveLength(1);

        // 5. Second reload retains promoted summary and new message under Your Chats
        secondMount.unmount();

        renderWorkspace({
            initialPartner: {},
            initialSummaries: [
                {
                    conversation: { _id: 'conv-ab', members: ['user-1', 'user-2'], message: '' },
                    user: bob,
                    lastMessage: promotedMessage,
                    unreadCount: 0,
                    updatedAt: postClearMsgTime
                }
            ],
            initialMessages: [promotedMessage]
        });

        const sidebar3 = screen.getByTestId('sidebar');
        await within(sidebar3).findByText('Your chats');
        expect(within(sidebar3).getByText('Fresh hello after reload')).toBeInTheDocument();
        expect(within(sidebar3).queryByText('Start new chat')).not.toBeInTheDocument();
    });

    test('mutual Clear Chat triggers conversationDeleted for both participants, closes active chats to EmptyChat, moves contacts to Start New Chat, and creates a fresh conversation ID on re-select', async () => {
        // 1. Account B clears second (achieving mutual clear): API responds conversationDeleted: true
        clearConversation.mockResolvedValue({
            success: true,
            conversationId: 'conv-ab',
            userSub: 'user-1',
            clearedAt: new Date(2026, 11, 5, 11, 30, 0).toISOString(),
            conversationDeleted: true
        });

        const aliceWorkspace = renderWorkspace();
        const sidebarA = screen.getByTestId('sidebar');
        const chatBoxA = screen.getByTestId('chat-box');

        await within(sidebarA).findByText('How are you');
        await within(chatBoxA).findByText('How are you');

        // Confirm mutual Clear Chat -> removes from Your chats, closes chat to EmptyChat, moves Bob to Start new chat
        fireEvent.click(within(chatBoxA).getByRole('button', { name: 'More Options' }));
        fireEvent.click(await screen.findByText('Clear Chat'));
        fireEvent.click(await screen.findByRole('button', { name: 'Clear Chat' }));

        await waitFor(() => {
            expect(within(sidebarA).queryByText('Your chats')).not.toBeInTheDocument();
            expect(within(sidebarA).getByText('Start new chat')).toBeInTheDocument();
            expect(within(chatBoxA).getByText(/Select a conversation from the sidebar or start a new chat/i)).toBeInTheDocument();
        });
        expect(within(sidebarA).queryByText('How are you')).not.toBeInTheDocument();
        expect(within(sidebarA).queryByText('No messages yet')).not.toBeInTheDocument();
        expect(within(sidebarA).getAllByText('Bob')).toHaveLength(1);

        // Selecting Bob again creates a fresh conversation ID and starts empty
        getConversation.mockResolvedValueOnce({
            _id: 'conv-ab-fresh-2',
            members: ['user-1', 'user-2'],
            historyGeneration: 0
        });
        getMessages.mockResolvedValueOnce([]);
        const freshMsg = {
            _id: 'msg-fresh-1',
            conversationId: 'conv-ab-fresh-2',
            senderId: 'user-1',
            receiverId: 'user-2',
            type: 'text',
            text: 'Brand new conversation!',
            createdAt: postClearMsgTime
        };
        newMessage.mockResolvedValueOnce({ data: freshMsg });

        fireEvent.click(within(sidebarA).getByText('Bob'));
        await waitFor(() => {
            expect(setConversation).toHaveBeenCalledWith({ senderId: 'user-1', receiverId: 'user-2' });
            expect(getMessages).toHaveBeenCalledWith('conv-ab-fresh-2');
        });

        const inputA = await within(chatBoxA).findByLabelText('type a message');
        fireEvent.change(inputA, { target: { value: 'Brand new conversation!' } });
        fireEvent.keyDown(inputA, { key: 'Enter', keyCode: 13, which: 13 });

        await within(sidebarA).findByText('Brand new conversation!');
        expect(newMessage).toHaveBeenCalledWith(expect.objectContaining({
            conversationId: 'conv-ab-fresh-2',
            text: 'Brand new conversation!'
        }));
        expect(within(sidebarA).getAllByText('Bob')).toHaveLength(1);

        aliceWorkspace.unmount();

        // 2. Receiving socket conversationDeleted event on the other participant's tab closes their active chat & moves contact idempotently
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

        const { trigger } = renderWorkspace();
        const sidebarB = screen.getByTestId('sidebar');
        const chatBoxB = screen.getByTestId('chat-box');

        await within(sidebarB).findByText('How are you');
        await within(chatBoxB).findByText('How are you');

        // Emit duplicate conversationDeleted events to verify idempotence
        act(() => {
            trigger('conversationDeleted', { conversationId: 'conv-ab', reason: 'mutual-clear' });
            trigger('conversationDeleted', { conversationId: 'conv-ab', reason: 'mutual-clear' });
        });

        await waitFor(() => {
            expect(within(chatBoxB).getByText(/Select a conversation from the sidebar or start a new chat/i)).toBeInTheDocument();
        });
        expect(within(sidebarB).queryByText('Your chats')).not.toBeInTheDocument();
        expect(within(sidebarB).getByText('Start new chat')).toBeInTheDocument();
        expect(within(sidebarB).queryByText('How are you')).not.toBeInTheDocument();
        expect(within(sidebarB).getAllByText('Bob')).toHaveLength(1);
    });
});
