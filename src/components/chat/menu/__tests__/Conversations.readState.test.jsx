import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, act, fireEvent, waitFor, within } from '@testing-library/react';

import Conversations from '../Conversations';
import ChatBox from '../../chat/ChatBox';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    getUsers,
    getUserConversations,
    getConversation,
    setConversation,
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

const alice = { _id: 'mongo-alice', sub: 'user-1', name: 'Alice', picture: '' };
const bob = { _id: 'mongo-bob', sub: 'user-2', name: 'Bob', picture: '' };
const charlie = { _id: 'mongo-charlie', sub: 'user-3', name: 'Charlie', picture: '' };

const time1015 = new Date(2026, 11, 4, 10, 15, 0).toISOString();
const time1030 = new Date(2026, 11, 4, 10, 30, 0).toISOString();
const time1045 = new Date(2026, 11, 4, 10, 45, 0).toISOString();
const time1100 = new Date(2026, 11, 4, 11, 0, 0).toISOString();

const renderWorkspace = ({
    initialSummaries = [
        {
            conversation: { _id: 'conv-bob', members: ['user-1', 'user-2'] },
            user: bob,
            lastMessage: {
                _id: 'msg-bob-unread-2',
                senderId: 'user-2',
                receiverId: 'user-1',
                conversationId: 'conv-bob',
                text: 'Bob unread hello',
                createdAt: time1030
            },
            unreadCount: 2,
            updatedAt: time1030
        },
        {
            conversation: { _id: 'conv-charlie', members: ['user-1', 'user-3'] },
            user: charlie,
            lastMessage: {
                _id: 'msg-charlie-read',
                senderId: 'user-3',
                receiverId: 'user-1',
                conversationId: 'conv-charlie',
                text: 'Charlie read message',
                createdAt: time1015
            },
            unreadCount: 0,
            updatedAt: time1015
        }
    ]
} = {}) => {
    const { socketRef, trigger } = createMockSocketRef();

    getUserConversations.mockResolvedValue(initialSummaries);

    const Harness = () => {
        const [person, setPerson] = useState({});
        const [readConversationId, setReadConversationId] = useState(null);
        const [lastSentMessage, setLastSentMessage] = useState(null);
        const [readSyncEvent, setReadSyncEvent] = useState(null);

        const hasActiveChat = Boolean(person && Object.keys(person).length);

        return (
            <AccountContext.Provider value={{
                account: alice,
                person,
                setPerson,
                socket: socketRef,
                activeUsers: [],
                readConversationId,
                setReadConversationId,
                lastSentMessage,
                setLastSentMessage,
                readSyncEvent,
                setReadSyncEvent
            }}>
                <div data-testid="sidebar">
                    <Conversations text="" />
                </div>
                {hasActiveChat && (
                    <div data-testid="active-chat">
                        <ChatBox />
                    </div>
                )}
            </AccountContext.Provider>
        );
    };

    const utils = render(<Harness />);
    return { ...utils, trigger };
};

describe('Unread styling and read-state synchronization', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();

        getUsers.mockResolvedValue([alice, bob, charlie]);
        getConversation.mockImplementation(async ({ receiverId }) => {
            if (receiverId === 'user-2') {
                return { _id: 'conv-bob', members: ['user-1', 'user-2'] };
            }
            if (receiverId === 'user-3') {
                return { _id: 'conv-charlie', members: ['user-1', 'user-3'] };
            }
            return null;
        });
        setConversation.mockResolvedValue({});
        getMessages.mockResolvedValue([]);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 2 } });
    });

    test('opening an unread conversation clears badge, changes preview from bold to normal, calls markMessagesRead, and stays read after switching away and returning', async () => {
        renderWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        const bobPreviewBefore = await within(sidebar).findByText('Bob unread hello');
        const bobRow = bobPreviewBefore.closest('[role="button"]');
        expect(bobPreviewBefore).toHaveStyle('font-weight: 600');
        expect(within(bobRow).getByText('2')).toBeInTheDocument();

        fireEvent.click(bobRow);

        // Immediately clears badge & normalizes preview weight
        expect(within(bobRow).queryByText('2')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('Bob unread hello')).toHaveStyle('font-weight: 400');

        await waitFor(() => {
            expect(markMessagesRead).toHaveBeenCalledWith({
                conversationId: 'conv-bob',
                receiverId: 'user-1'
            });
        });
        await screen.findByText(/Ready when you are/i);

        // Switch away to Charlie -> Bob must NOT restore unread badge or bold preview
        const charlieRow = within(sidebar).getByText('Charlie read message').closest('[role="button"]');
        fireEvent.click(charlieRow);

        await waitFor(() => {
            expect(markMessagesRead).toHaveBeenCalledWith({
                conversationId: 'conv-charlie',
                receiverId: 'user-1'
            });
        });
        await screen.findByText(/Ready when you are/i);
        expect(within(bobRow).queryByText('2')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('Bob unread hello')).toHaveStyle('font-weight: 400');

        // Return to Bob -> remains cleared and normal weight
        fireEvent.click(within(sidebar).getByText('Bob unread hello').closest('[role="button"]'));
        expect(within(bobRow).queryByText('2')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('Bob unread hello')).toHaveStyle('font-weight: 400');
    });

    test('receiving a normal message while that conversation is open keeps unreadCount at 0, preview normal, and marks it read; receiving for another chat increments its unread badge and bolds preview', async () => {
        const { trigger } = renderWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        const bobPreview = await within(sidebar).findByText('Bob unread hello');
        const bobRow = bobPreview.closest('[role="button"]');
        fireEvent.click(bobRow);

        await waitFor(() => {
            expect(markMessagesRead).toHaveBeenCalledWith({
                conversationId: 'conv-bob',
                receiverId: 'user-1'
            });
        });
        await screen.findByText(/Ready when you are/i);

        markMessagesRead.mockClear();

        // Message arrives from Bob while Bob's chat is currently open
        act(() => {
            trigger('getMessage', {
                _id: 'msg-bob-live',
                conversationId: 'conv-bob',
                senderId: 'user-2',
                receiverId: 'user-1',
                type: 'text',
                text: 'Live message in open chat',
                createdAt: time1045,
                isIncognito: false
            });
        });

        await waitFor(() => {
            expect(markMessagesRead).toHaveBeenCalledWith({
                conversationId: 'conv-bob',
                receiverId: 'user-1'
            });
        });
        const livePreview = within(sidebar).getByText('Live message in open chat');
        expect(livePreview).toHaveStyle('font-weight: 400');
        expect(within(bobRow).queryByText('1')).not.toBeInTheDocument();
        expect(within(screen.getByTestId('active-chat')).getByText('Live message in open chat')).toBeInTheDocument();

        // Message arrives from Charlie while viewing Bob -> Charlie moves first with bold preview and badge 1
        act(() => {
            trigger('getMessage', {
                _id: 'msg-charlie-bg-1',
                conversationId: 'conv-charlie',
                senderId: 'user-3',
                receiverId: 'user-1',
                type: 'text',
                text: 'Charlie ping while Bob open',
                createdAt: time1100,
                isIncognito: false
            });
        });

        const charliePreview = within(sidebar).getByText('Charlie ping while Bob open');
        const charlieRow = charliePreview.closest('[role="button"]');
        expect(charliePreview).toHaveStyle('font-weight: 600');
        expect(within(charlieRow).getByText('1')).toBeInTheDocument();

        const rows = within(sidebar).getAllByRole('button');
        expect(within(rows[0]).getByText('Charlie')).toBeInTheDocument();
    });

    test('incognito messages neither increment unread count nor mark normal messages read', async () => {
        const { trigger } = renderWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        const bobRow = (await within(sidebar).findByText('Bob unread hello')).closest('[role="button"]');
        const charlieRow = within(sidebar).getByText('Charlie read message').closest('[role="button"]');
        fireEvent.click(charlieRow);

        await waitFor(() => {
            expect(markMessagesRead).toHaveBeenCalledWith({
                conversationId: 'conv-charlie',
                receiverId: 'user-1'
            });
        });
        await screen.findByText(/Ready when you are/i);

        markMessagesRead.mockClear();

        // Incognito message arrives in active Charlie chat
        act(() => {
            trigger('getMessage', {
                _id: 'incog-charlie-1',
                conversationId: 'conv-charlie',
                senderId: 'user-3',
                receiverId: 'user-1',
                type: 'text',
                text: 'Secret open chat ping',
                createdAt: time1045,
                isIncognito: true
            });
        });

        // Incognito message arrives from Bob in background
        act(() => {
            trigger('getMessage', {
                _id: 'incog-bob-1',
                conversationId: 'conv-bob',
                senderId: 'user-2',
                receiverId: 'user-1',
                type: 'text',
                text: 'Secret background ping',
                createdAt: time1100,
                isIncognito: true
            });
        });

        expect(markMessagesRead).not.toHaveBeenCalled();
        expect(within(sidebar).queryByText('Secret open chat ping')).not.toBeInTheDocument();
        expect(within(sidebar).queryByText('Secret background ping')).not.toBeInTheDocument();
        // Bob still has his original 2 unread normal messages and Charlie stays at 0
        expect(within(bobRow).getByText('2')).toBeInTheDocument();
        expect(within(charlieRow).queryByText('1')).not.toBeInTheDocument();
        expect(within(sidebar).getByText('Charlie read message')).toHaveStyle('font-weight: 400');
    });

    test('failed markMessagesRead restores unconfirmed unread state and reconciles cleanly on retry', async () => {
        markMessagesRead
            .mockRejectedValueOnce(new Error('Failed to mark messages as read.'))
            .mockResolvedValueOnce({ data: { modifiedCount: 2 } });

        renderWorkspace();

        const sidebar = screen.getByTestId('sidebar');
        const bobRow = (await within(sidebar).findByText('Bob unread hello')).closest('[role="button"]');
        fireEvent.click(bobRow);

        // API failure should restore unread count and surface retry action
        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent('Failed to mark messages as read.');
            expect(within(bobRow).getByText('2')).toBeInTheDocument();
            expect(within(sidebar).getByText('Bob unread hello')).toHaveStyle('font-weight: 600');
        });

        // Reconcile via Retry button
        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

        await waitFor(() => {
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
            expect(within(bobRow).queryByText('2')).not.toBeInTheDocument();
            expect(within(sidebar).getByText('Bob unread hello')).toHaveStyle('font-weight: 400');
        });
        expect(markMessagesRead).toHaveBeenCalledTimes(2);
    });
});
