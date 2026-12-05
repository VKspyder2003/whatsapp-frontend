import '@testing-library/jest-dom';
import { useCallback, useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import { toast } from 'react-toastify';

import Messages from '../Messages';
import Message from '../Message';
import Conversations from '../../menu/Conversations';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    deleteMessageForEveryone,
    deleteMessageForMe,
    getConversation,
    getMessages,
    getUserConversations,
    getUsers,
    markMessagesRead,
    newMessage,
    uploadFile
} from '../../../../service/api';
import {
    applyDeleteForEveryoneToMessage,
    applyDeleteForMeToMessage,
    getDeletedMessageLabel,
    getMessageDeletionActions
} from '../../../../utils/message-deletion';

jest.mock('../../../../service/api', () => {
    const actual = jest.requireActual('../../../../service/api');
    return {
        ...actual,
        getMessages: jest.fn(),
        getUsers: jest.fn(),
        getUserConversations: jest.fn(),
        getConversation: jest.fn(),
        setConversation: jest.fn(),
        markMessagesRead: jest.fn(),
        newMessage: jest.fn(),
        uploadFile: jest.fn(),
        deleteMessageForMe: jest.fn(),
        deleteMessageForEveryone: jest.fn()
    };
});

jest.mock('react-toastify', () => ({
    toast: {
        error: jest.fn(),
        success: jest.fn(),
        info: jest.fn()
    }
}));

const alice = { _id: 'mongo-1', sub: 'alice-sub', name: 'Alice', picture: '' };
const bob = { _id: 'mongo-2', sub: 'bob-sub', name: 'Bob', picture: '' };
const charlie = { _id: 'mongo-3', sub: 'charlie-sub', name: 'Charlie', picture: '' };
const conversation = { _id: 'conv-123', members: ['alice-sub', 'bob-sub'] };

const renderChatAndSidebar = ({
    initialMessages = [],
    initialConversations = [],
    isIncognito = false
} = {}) => {
    let latestMessagesRef = { current: initialMessages };
    const socketListeners = {};
    const socketEmit = jest.fn();
    const socketRef = {
        current: {
            on: jest.fn((event, handler) => {
                socketListeners[event] = socketListeners[event] || [];
                socketListeners[event].push(handler);
            }),
            off: jest.fn((event, handler) => {
                if (!socketListeners[event]) return;
                socketListeners[event] = socketListeners[event].filter((fn) => fn !== handler);
            }),
            emit: socketEmit
        }
    };

    const triggerSocket = (event, payload) => {
        (socketListeners[event] || []).forEach((fn) => fn(payload));
    };

    getMessages.mockResolvedValue(initialMessages);
    getUsers.mockResolvedValue([alice, bob, charlie]);
    getUserConversations.mockResolvedValue(initialConversations);

    const Harness = () => {
        const [messages, setMessagesState] = useState(initialMessages);
        const [person, setPerson] = useState(bob);
        const [lastSentMessage, setLastSentMessage] = useState(null);
        const [readSyncEvent, setReadSyncEvent] = useState(null);
        const [messageDeletionEvent, setMessageDeletionEvent] = useState(null);
        const latestRef = useRef(messages);

        const setMessages = useCallback((updater) => {
            setMessagesState((prev) => {
                const next = typeof updater === 'function' ? updater(prev) : updater;
                latestRef.current = next;
                latestMessagesRef.current = next;
                return next;
            });
        }, []);

        return (
            <AccountContext.Provider value={{
                account: alice,
                authToken: 'test-jwt',
                person,
                setPerson,
                socket: socketRef,
                activeUsers: [],
                lastSentMessage,
                setLastSentMessage,
                readSyncEvent,
                setReadSyncEvent,
                messageDeletionEvent,
                setMessageDeletionEvent
            }}>
                <div data-testid="sidebar">
                    <Conversations text="" />
                </div>
                <div data-testid="chat-pane">
                    <Messages
                        person={bob}
                        conversation={conversation}
                        messages={messages}
                        setMessages={setMessages}
                        isIncognito={isIncognito}
                    />
                </div>
            </AccountContext.Provider>
        );
    };

    const utils = render(<Harness />);
    return {
        ...utils,
        socketEmit,
        triggerSocket,
        getLatestMessages: () => latestMessagesRef.current
    };
};

describe('WhatsApp-style frontend message deletion', () => {
    const originalFetch = global.fetch;
    const originalCreateObjectURL = window.URL.createObjectURL;
    const originalRevokeObjectURL = window.URL.revokeObjectURL;

    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();
        getConversation.mockResolvedValue(null);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });
        deleteMessageForMe.mockImplementation(async (messageId) => ({
            _id: messageId,
            conversationId: 'conv-123',
            deletedFor: ['alice-sub'],
            isDeletedForEveryone: false,
            text: '',
            type: 'text'
        }));
        deleteMessageForEveryone.mockImplementation(async (messageId) => ({
            _id: messageId,
            conversationId: 'conv-123',
            senderId: 'alice-sub',
            deletedFor: [],
            isDeletedForEveryone: true,
            deletedAt: '2026-12-05T15:40:00.000Z',
            deletedBy: 'alice-sub',
            text: '',
            type: 'text'
        }));
    });

    afterEach(() => {
        cleanup();
        global.fetch = originalFetch;
        window.URL.createObjectURL = originalCreateObjectURL;
        window.URL.revokeObjectURL = originalRevokeObjectURL;
    });

    test('pure deletion helpers enforce permissions, unlimited age for Delete for everyone, labels, and identity/timestamp preservation', () => {
        const sentOldMsg = {
            _id: 'msg-old-1',
            conversationId: 'conv-1',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'text',
            text: 'Message from 2020',
            createdAt: '2020-01-10T09:15:00.000Z'
        };
        const receivedMsg = {
            _id: 'msg-recv-1',
            conversationId: 'conv-1',
            senderId: 'bob-sub',
            receiverId: 'alice-sub',
            type: 'text',
            text: 'Hi Alice',
            createdAt: '2026-12-05T10:00:00.000Z'
        };
        const incognitoMsg = {
            _id: 'local-170000',
            conversationId: 'conv-1',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'text',
            text: 'Ephemeral',
            isIncognito: true,
            createdAt: '2026-12-05T10:05:00.000Z'
        };

        // Sent message (regardless of age) offers Delete for me and Delete for everyone
        expect(getMessageDeletionActions(sentOldMsg, 'alice-sub').map((a) => a.key)).toEqual([
            'deleteForMe',
            'deleteForEveryone'
        ]);

        // Received message offers only Delete for me
        expect(getMessageDeletionActions(receivedMsg, 'alice-sub').map((a) => a.key)).toEqual([
            'deleteForMe'
        ]);

        // Incognito message has no deletion actions
        expect(getMessageDeletionActions(incognitoMsg, 'alice-sub')).toEqual([]);

        // Delete for me preserves ID and timestamp and produces sender-only label
        const deletedForAliceOnly = applyDeleteForMeToMessage(receivedMsg, 'alice-sub');
        expect(deletedForAliceOnly._id).toBe('msg-recv-1');
        expect(deletedForAliceOnly.createdAt).toBe('2026-12-05T10:00:00.000Z');
        expect(deletedForAliceOnly.deletedFor).toEqual(['alice-sub']);
        expect(deletedForAliceOnly.text).toBe('');
        expect(getDeletedMessageLabel(deletedForAliceOnly, 'alice-sub')).toBe('You deleted this message');
        expect(getDeletedMessageLabel(deletedForAliceOnly, 'bob-sub')).toBe('');

        // Delete for everyone preserves ID/timestamp and yields distinct sender vs recipient labels
        const deletedForAll = applyDeleteForEveryoneToMessage(sentOldMsg, 'alice-sub', '2026-12-05T11:00:00.000Z');
        expect(deletedForAll._id).toBe('msg-old-1');
        expect(deletedForAll.createdAt).toBe('2020-01-10T09:15:00.000Z');
        expect(deletedForAll.isDeletedForEveryone).toBe(true);
        expect(deletedForAll.deletedBy).toBe('alice-sub');
        expect(deletedForAll.text).toBe('');
        expect(getDeletedMessageLabel(deletedForAll, 'alice-sub')).toBe('You deleted this message');
        expect(getDeletedMessageLabel(deletedForAll, 'bob-sub')).toBe('This message was deleted');
    });

    test('Delete for me works on received and sent text messages, preserves IDs/timestamps, and recalculates sidebar preview to previous visible message', async () => {
        const msg1 = {
            _id: 'msg-1',
            conversationId: 'conv-123',
            senderId: 'bob-sub',
            receiverId: 'alice-sub',
            type: 'text',
            text: 'Earlier note from Bob',
            createdAt: '2026-12-05T08:10:00.000Z'
        };
        const msg2 = {
            _id: 'msg-2',
            conversationId: 'conv-123',
            senderId: 'bob-sub',
            receiverId: 'alice-sub',
            type: 'text',
            text: 'Latest received message',
            createdAt: '2026-12-05T08:15:00.000Z'
        };
        const msg3 = {
            _id: 'msg-3',
            conversationId: 'conv-123',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'text',
            text: 'Sent reply from Alice',
            createdAt: '2026-12-05T08:20:00.000Z'
        };

        const bobTimestamp = '2026-12-05T08:20:00.000Z';
        const charlieTimestamp = '2026-12-05T08:25:00.000Z';

        const { getLatestMessages } = renderChatAndSidebar({
            initialMessages: [msg1, msg2, msg3],
            initialConversations: [
                {
                    conversation: { _id: 'conv-charlie', members: ['alice-sub', 'charlie-sub'] },
                    user: charlie,
                    lastMessage: {
                        _id: 'msg-c1',
                        senderId: 'charlie-sub',
                        receiverId: 'alice-sub',
                        text: 'Charlie ping',
                        createdAt: charlieTimestamp
                    },
                    unreadCount: 0,
                    updatedAt: charlieTimestamp
                },
                {
                    conversation,
                    user: bob,
                    lastMessage: msg3,
                    unreadCount: 0,
                    updatedAt: bobTimestamp
                }
            ]
        });

        const chatPane = screen.getByTestId('chat-pane');
        const sidebar = screen.getByTestId('sidebar');

        await within(chatPane).findByText('Earlier note from Bob');
        expect(await within(sidebar).findByText('Sent reply from Alice')).toBeInTheDocument();

        // 1. Delete for me on SENT latest message (msg3)
        const sentMenuButtons = within(chatPane).getAllByRole('button', { name: 'Message options' });
        fireEvent.click(sentMenuButtons[2]);
        expect(screen.getByText('Delete for me')).toBeInTheDocument();
        expect(screen.getByText('Delete for everyone')).toBeInTheDocument();

        fireEvent.click(screen.getByText('Delete for me'));

        await waitFor(() => {
            expect(deleteMessageForMe).toHaveBeenCalledWith('msg-3');
            expect(within(chatPane).queryByText('Sent reply from Alice')).not.toBeInTheDocument();
            expect(within(chatPane).getByText('You deleted this message')).toBeInTheDocument();
        });

        // Sidebar recalculates to msg2 (most recent remaining visible message) while Charlie stays above Bob
        expect(await within(sidebar).findByText('Latest received message')).toBeInTheDocument();
        const sidebarButtons = within(sidebar).getAllByRole('button');
        expect(sidebarButtons[0]).toHaveTextContent('Charlie');
        expect(sidebarButtons[1]).toHaveTextContent('Bob');

        // 2. Delete for me on RECEIVED message (msg2); Delete for everyone must NOT appear
        const updatedButtons = within(chatPane).getAllByRole('button', { name: 'Message options' });
        expect(updatedButtons).toHaveLength(2);
        fireEvent.click(updatedButtons[1]);
        expect(screen.getByText('Delete for me')).toBeInTheDocument();
        expect(screen.queryByText('Delete for everyone')).not.toBeInTheDocument();

        fireEvent.click(screen.getByText('Delete for me'));

        await waitFor(() => {
            expect(deleteMessageForMe).toHaveBeenCalledWith('msg-2');
            expect(within(chatPane).queryByText('Latest received message')).not.toBeInTheDocument();
            expect(within(chatPane).getAllByText('You deleted this message')).toHaveLength(2);
        });

        // Sidebar recalculates to msg1
        expect(await within(sidebar).findByText('Earlier note from Bob')).toBeInTheDocument();

        // Underlying message objects retain original IDs & timestamps
        const stateAfter = getLatestMessages();
        expect(stateAfter.map((m) => m._id)).toEqual(['msg-1', 'msg-2', 'msg-3']);
        expect(stateAfter[1].createdAt).toBe('2026-12-05T08:15:00.000Z');
        expect(stateAfter[2].createdAt).toBe('2026-12-05T08:20:00.000Z');
        expect(within(chatPane).queryByRole('status')).not.toBeInTheDocument();
        expect(toast.success).not.toHaveBeenCalled();
    });

    test('Delete for everyone works on both new and old sent messages without time limit, confirms before deleting, and updates sidebar', async () => {
        const veryOldSentMsg = {
            _id: 'msg-very-old',
            conversationId: 'conv-123',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'text',
            text: 'Sent years ago',
            createdAt: '2019-03-14T04:05:00.000Z'
        };
        const freshSentMsg = {
            _id: 'msg-fresh',
            conversationId: 'conv-123',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'text',
            text: 'Brand new message',
            createdAt: '2026-12-05T15:30:00.000Z'
        };

        const { getLatestMessages, socketEmit } = renderChatAndSidebar({
            initialMessages: [veryOldSentMsg, freshSentMsg],
            initialConversations: [
                {
                    conversation,
                    user: bob,
                    lastMessage: freshSentMsg,
                    unreadCount: 0,
                    updatedAt: freshSentMsg.createdAt
                }
            ]
        });

        const chatPane = screen.getByTestId('chat-pane');
        const sidebar = screen.getByTestId('sidebar');

        await within(chatPane).findByText('Sent years ago');

        // First open Delete for everyone on old sent message, then Cancel -> NO changes
        const menuButtons = within(chatPane).getAllByRole('button', { name: 'Message options' });
        fireEvent.click(menuButtons[0]);
        fireEvent.click(screen.getByText('Delete for everyone'));

        expect(await screen.findByText('Delete this message for everyone?')).toBeInTheDocument();
        expect(screen.getByText('This message will be deleted for all participants in the conversation.')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => {
            expect(screen.queryByText('Delete this message for everyone?')).not.toBeInTheDocument();
        });
        expect(deleteMessageForEveryone).not.toHaveBeenCalled();
        expect(within(chatPane).getByText('Sent years ago')).toBeInTheDocument();

        // Confirm Delete for everyone on the 2019 message (proving no time restriction)
        fireEvent.click(within(chatPane).getAllByRole('button', { name: 'Message options' })[0]);
        fireEvent.click(screen.getByText('Delete for everyone'));
        fireEvent.click(screen.getByRole('button', { name: 'Delete for everyone' }));

        await waitFor(() => {
            expect(deleteMessageForEveryone).toHaveBeenCalledWith('msg-very-old');
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(within(chatPane).queryByText('Sent years ago')).not.toBeInTheDocument();
        });
        expect(within(chatPane).getByText('You deleted this message')).toBeInTheDocument();
        // Fresh message is still visible, so sidebar keeps fresh message preview
        expect(await within(sidebar).findByText('Brand new message')).toBeInTheDocument();

        // Now confirm Delete for everyone on the newest message -> sidebar preview becomes tombstone
        const nextMenuBtn = await within(chatPane).findByRole('button', { name: 'Message options' });
        fireEvent.click(nextMenuBtn);
        fireEvent.click(screen.getByText('Delete for everyone'));
        fireEvent.click(screen.getByRole('button', { name: 'Delete for everyone' }));

        await waitFor(() => {
            expect(deleteMessageForEveryone).toHaveBeenCalledWith('msg-fresh');
            expect(within(chatPane).queryByText('Brand new message')).not.toBeInTheDocument();
            expect(within(sidebar).getByText('You deleted this message')).toBeInTheDocument();
        });

        const stateAfter = getLatestMessages();
        expect(stateAfter[0]).toMatchObject({
            _id: 'msg-very-old',
            createdAt: '2019-03-14T04:05:00.000Z',
            isDeletedForEveryone: true,
            deletedBy: 'alice-sub'
        });
        expect(socketEmit).not.toHaveBeenCalled();
    });

    test('renders recipient-side tombstone label for messages deleted for everyone by sender', () => {
        const deletedByBob = {
            _id: 'msg-bob-del',
            conversationId: 'conv-123',
            senderId: 'bob-sub',
            receiverId: 'alice-sub',
            type: 'text',
            text: 'Secret original text',
            isDeletedForEveryone: true,
            deletedAt: '2026-12-05T11:10:00.000Z',
            deletedBy: 'bob-sub',
            createdAt: '2026-12-05T11:00:00.000Z'
        };

        render(
            <AccountContext.Provider value={{ account: alice }}>
                <Message message={deletedByBob} />
            </AccountContext.Provider>
        );

        expect(screen.getByText('This message was deleted')).toBeInTheDocument();
        expect(screen.queryByText('Secret original text')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Message options' })).not.toBeInTheDocument();
    });

    test('deletes image and PDF attachment messages without leaving preview images, filenames, or download controls', async () => {
        window.URL.createObjectURL = jest.fn(() => 'blob:http://localhost/img-preview-1');
        window.URL.revokeObjectURL = jest.fn();
        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            headers: { get: () => 'image/png' },
            blob: async () => new Blob(['png-bytes'], { type: 'image/png' })
        });

        const imageMsg = {
            _id: 'msg-img-del',
            conversationId: 'conv-123',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'file',
            text: '',
            createdAt: '2026-12-05T09:00:00.000Z',
            attachment: {
                fileId: 'file-img-1',
                url: 'http://localhost:8000/file/file-img-1',
                filename: 'holiday.png',
                mimeType: 'image/png',
                size: 1500
            }
        };
        const pdfMsg = {
            _id: 'msg-pdf-del',
            conversationId: 'conv-123',
            senderId: 'bob-sub',
            receiverId: 'alice-sub',
            type: 'file',
            text: 'Contract',
            createdAt: '2026-12-05T09:05:00.000Z',
            attachment: {
                fileId: 'file-pdf-1',
                url: 'http://localhost:8000/file/file-pdf-1',
                filename: 'secret-contract.pdf',
                mimeType: 'application/pdf',
                size: 4096
            }
        };

        renderChatAndSidebar({
            initialMessages: [imageMsg, pdfMsg],
            initialConversations: [
                {
                    conversation,
                    user: bob,
                    lastMessage: pdfMsg,
                    unreadCount: 0,
                    updatedAt: pdfMsg.createdAt
                }
            ]
        });

        const chatPane = screen.getByTestId('chat-pane');
        await within(chatPane).findByRole('img', { name: 'holiday.png' });
        expect(within(chatPane).getByRole('button', { name: 'Download secret-contract.pdf' })).toBeInTheDocument();

        // Clicking PDF Download button does NOT open the message options menu
        fireEvent.click(within(chatPane).getByRole('button', { name: 'Download secret-contract.pdf' }));
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();

        // Delete image for everyone
        fireEvent.click(within(chatPane).getAllByRole('button', { name: 'Message options' })[0]);
        fireEvent.click(screen.getByText('Delete for everyone'));
        fireEvent.click(screen.getByRole('button', { name: 'Delete for everyone' }));

        await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(within(chatPane).queryByRole('img', { name: 'holiday.png' })).not.toBeInTheDocument();
            expect(within(chatPane).queryByRole('button', { name: 'Download holiday.png' })).not.toBeInTheDocument();
        });

        // Delete PDF for me
        const pdfMenuBtn = await within(chatPane).findByRole('button', { name: 'Message options' });
        fireEvent.click(pdfMenuBtn);
        fireEvent.click(screen.getByText('Delete for me'));

        await waitFor(() => {
            expect(within(chatPane).queryByText('secret-contract.pdf')).not.toBeInTheDocument();
            expect(within(chatPane).queryByText('Contract')).not.toBeInTheDocument();
            expect(within(chatPane).queryByRole('button', { name: 'Download secret-contract.pdf' })).not.toBeInTheDocument();
        });
        expect(within(chatPane).getAllByText('You deleted this message')).toHaveLength(2);
    });

    test('incognito messages expose no deletion options while normal messaging continues working', async () => {
        const incognitoMsg = {
            _id: 'local-12345',
            conversationId: 'conv-123',
            senderId: 'alice-sub',
            receiverId: 'bob-sub',
            type: 'text',
            text: 'Off the record',
            isIncognito: true,
            createdAt: '2026-12-05T12:00:00.000Z'
        };

        const { socketEmit } = renderChatAndSidebar({
            initialMessages: [incognitoMsg],
            isIncognito: true
        });

        const chatPane = screen.getByTestId('chat-pane');
        await within(chatPane).findByText('Off the record');
        expect(within(chatPane).queryByRole('button', { name: 'Message options' })).not.toBeInTheDocument();

        // Existing incognito send keeps working
        const input = within(chatPane).getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Another secret' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(socketEmit).toHaveBeenCalledWith('sendMessage', expect.objectContaining({
                text: 'Another secret',
                isIncognito: true
            }));
        });
        expect(within(chatPane).getByText('Another secret')).toBeInTheDocument();
        expect(within(chatPane).queryByRole('button', { name: 'Message options' })).not.toBeInTheDocument();
    });

    test('rolls back optimistic deletion in chat and sidebar and surfaces error when backend API fails', async () => {
        deleteMessageForMe.mockRejectedValueOnce(new Error('Failed to delete message for me.'));

        const msg = {
            _id: 'msg-err-1',
            conversationId: 'conv-123',
            senderId: 'bob-sub',
            receiverId: 'alice-sub',
            type: 'text',
            text: 'Keep me intact',
            createdAt: '2026-12-05T13:00:00.000Z'
        };

        renderChatAndSidebar({
            initialMessages: [msg],
            initialConversations: [{
                conversation,
                user: bob,
                lastMessage: msg,
                unreadCount: 0,
                updatedAt: msg.createdAt
            }]
        });

        const chatPane = screen.getByTestId('chat-pane');
        const sidebar = screen.getByTestId('sidebar');
        await within(chatPane).findByText('Keep me intact');
        expect(await within(sidebar).findByText('Keep me intact')).toBeInTheDocument();

        fireEvent.click(within(chatPane).getByRole('button', { name: 'Message options' }));
        fireEvent.click(screen.getByText('Delete for me'));

        await waitFor(() => {
            expect(toast.error).toHaveBeenCalledWith('Failed to delete message for me.');
            expect(within(chatPane).getByText('Keep me intact')).toBeInTheDocument();
            expect(within(sidebar).getByText('Keep me intact')).toBeInTheDocument();
        });
        expect(within(chatPane).queryByText('You deleted this message')).not.toBeInTheDocument();
    });

    test('applies real-time Socket.IO messageDeleted updates to open chat and background sidebar without duplicate updates', async () => {
        const { act } = require('@testing-library/react');
        const msgFromBob = {
            _id: 'msg-rt-1',
            conversationId: 'conv-123',
            senderId: 'bob-sub',
            receiverId: 'alice-sub',
            type: 'text',
            text: 'Bob live message',
            createdAt: '2026-12-05T14:00:00.000Z'
        };
        const msgFromCharlie = {
            _id: 'msg-charlie-latest',
            conversationId: 'conv-charlie',
            senderId: 'charlie-sub',
            receiverId: 'alice-sub',
            type: 'text',
            text: 'Charlie unread secret',
            createdAt: '2026-12-05T14:05:00.000Z'
        };

        const { triggerSocket } = renderChatAndSidebar({
            initialMessages: [msgFromBob],
            initialConversations: [
                {
                    conversation,
                    user: bob,
                    lastMessage: msgFromBob,
                    unreadCount: 0,
                    updatedAt: msgFromBob.createdAt
                },
                {
                    conversation: { _id: 'conv-charlie', members: ['alice-sub', 'charlie-sub'] },
                    user: charlie,
                    lastMessage: msgFromCharlie,
                    unreadCount: 1,
                    updatedAt: msgFromCharlie.createdAt
                }
            ]
        });

        const chatPane = screen.getByTestId('chat-pane');
        const sidebar = screen.getByTestId('sidebar');
        await within(chatPane).findByText('Bob live message');
        expect(await within(sidebar).findByText('Charlie unread secret')).toBeInTheDocument();

        // Bob deletes his message for everyone -> Alice's open chat & sidebar update immediately
        act(() => {
            triggerSocket('messageDeleted', {
                _id: 'msg-rt-1',
                messageId: 'msg-rt-1',
                conversationId: 'conv-123',
                senderId: 'bob-sub',
                receiverId: 'alice-sub',
                mode: 'deleteForEveryone',
                isDeletedForEveryone: true,
                deletedBy: 'bob-sub',
                deletedAt: '2026-12-05T14:01:00.000Z',
                createdAt: '2026-12-05T14:00:00.000Z'
            });
            // Duplicate event is safely ignored cleanly without duplicated nodes
            triggerSocket('messageDeleted', {
                _id: 'msg-rt-1',
                messageId: 'msg-rt-1',
                conversationId: 'conv-123',
                senderId: 'bob-sub',
                receiverId: 'alice-sub',
                mode: 'deleteForEveryone',
                isDeletedForEveryone: true,
                deletedBy: 'bob-sub',
                deletedAt: '2026-12-05T14:01:00.000Z',
                createdAt: '2026-12-05T14:00:00.000Z'
            });
        });

        await waitFor(() => {
            expect(within(chatPane).queryByText('Bob live message')).not.toBeInTheDocument();
            expect(within(chatPane).getAllByText('This message was deleted')).toHaveLength(1);
            expect(within(sidebar).getByText('This message was deleted')).toBeInTheDocument();
        });

        // Charlie (background chat) deletes his unread message for everyone -> background sidebar preview updates & unread count reconciles
        act(() => {
            triggerSocket('messageDeleted', {
                _id: 'msg-charlie-latest',
                messageId: 'msg-charlie-latest',
                conversationId: 'conv-charlie',
                senderId: 'charlie-sub',
                receiverId: 'alice-sub',
                mode: 'deleteForEveryone',
                isDeletedForEveryone: true,
                deletedBy: 'charlie-sub',
                deletedAt: '2026-12-05T14:06:00.000Z',
                createdAt: '2026-12-05T14:05:00.000Z'
            });
        });

        await waitFor(() => {
            expect(within(sidebar).queryByText('Charlie unread secret')).not.toBeInTheDocument();
            expect(within(sidebar).getAllByText('This message was deleted')).toHaveLength(2);
            expect(within(sidebar).queryByText('1')).not.toBeInTheDocument();
        });
    });

    test('real API deletion boundary sends authenticated PATCH requests and propagates backend errors', async () => {
        const realApi = jest.requireActual('../../../../service/api');
        const origAdapter = axios.defaults.adapter;
        const calls = [];

        axios.defaults.adapter = async (config) => {
            calls.push({ url: config.url, method: config.method });
            if (config.url.endsWith('/delete-for-everyone')) {
                const err = new Error('Forbidden');
                err.config = config;
                err.response = {
                    status: 403,
                    statusText: 'Forbidden',
                    data: { message: 'Only the message sender can delete this message for everyone.' },
                    config
                };
                throw err;
            }
            return {
                data: { _id: 'msg-1', deletedFor: ['alice-sub'], text: '' },
                status: 200,
                statusText: 'OK',
                headers: {},
                config
            };
        };

        try {
            const okRes = await realApi.deleteMessageForMe('msg-1');
            expect(okRes).toEqual({ _id: 'msg-1', deletedFor: ['alice-sub'], text: '' });
            expect(calls[0]).toEqual({ url: expect.stringMatching(/\/message\/msg-1\/delete-for-me$/), method: 'patch' });

            await expect(realApi.deleteMessageForEveryone('msg-2')).rejects.toMatchObject({
                status: 403,
                message: 'Only the message sender can delete this message for everyone.'
            });
        } finally {
            axios.defaults.adapter = origAdapter;
        }
    });
});
