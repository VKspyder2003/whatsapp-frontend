import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { toast } from 'react-toastify';

import Messages from '../Messages';
import { AccountContext } from '../../../../context/AccountProvider';
import { getMessages, markMessagesRead, newMessage } from '../../../../service/api';

jest.mock('../../../../service/api', () => ({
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

const createDeferred = () => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
};

const renderMessages = ({ isIncognito = false } = {}) => {
    const socketEmit = jest.fn();
    const socketOn = jest.fn();
    const socketOff = jest.fn();
    const socketRef = {
        current: {
            emit: socketEmit,
            on: socketOn,
            off: socketOff
        }
    };

    const account = { sub: 'user-1', name: 'Alice' };
    const person = { _id: 'mongo-user-2', sub: 'user-2', name: 'Bob' };
    const conversation = { _id: 'conv-123', members: ['user-1', 'user-2'] };

    const Harness = () => {
        const [messages, setMessages] = useState([]);
        return (
            <AccountContext.Provider value={{ account, socket: socketRef }}>
                <Messages
                    person={person}
                    conversation={conversation}
                    messages={messages}
                    setMessages={setMessages}
                    isIncognito={isIncognito}
                />
            </AccountContext.Provider>
        );
    };

    const utils = render(<Harness />);
    return { ...utils, socketEmit };
};

describe('Messages normal and incognito sending lifecycle (Step F1)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();
        getMessages.mockResolvedValue([]);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });
    });

    test('persists normal message via REST before broadcasting over Socket.IO and clears input on success', async () => {
        const deferred = createDeferred();
        newMessage.mockReturnValueOnce(deferred.promise);

        const { socketEmit } = renderMessages({ isIncognito: false });

        await screen.findByText(/Ready when you are/i);
        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Hello Bob' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        expect(newMessage).toHaveBeenCalledTimes(1);
        expect(newMessage).toHaveBeenCalledWith(expect.objectContaining({
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-123',
            type: 'text',
            text: 'Hello Bob',
            isIncognito: false
        }));
        expect(socketEmit).not.toHaveBeenCalled();
        expect(input).toHaveValue('Hello Bob');

        const savedMessage = {
            _id: 'saved-msg-1',
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-123',
            type: 'text',
            text: 'Hello Bob',
            createdAt: '2026-12-03T18:00:00.000Z'
        };

        await act(async () => {
            deferred.resolve({ data: savedMessage });
        });

        await waitFor(() => {
            expect(socketEmit).toHaveBeenCalledTimes(1);
        });
        expect(socketEmit).toHaveBeenCalledWith('sendMessage', savedMessage);
        expect(screen.getByText('Hello Bob')).toBeInTheDocument();
        expect(input).toHaveValue('');
    });

    test('preserves draft, skips Socket.IO broadcast, shows error, and allows retry when persistence fails', async () => {
        newMessage.mockRejectedValueOnce(new Error('Unable to reach the server.'));

        const { socketEmit } = renderMessages({ isIncognito: false });

        await screen.findByText(/Ready when you are/i);
        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Unsent draft' } });

        const sendButton = screen.getByTestId('SendIcon').closest('button');
        fireEvent.click(sendButton);

        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent('Unable to reach the server.');
        });

        expect(socketEmit).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalledWith('Unable to reach the server.');
        expect(input).toHaveValue('Unsent draft');
        expect(screen.queryByText('Unsent draft')).not.toBeInTheDocument();

        // Retry clicking the Send button without retyping
        const savedRetry = {
            _id: 'saved-msg-2',
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-123',
            type: 'text',
            text: 'Unsent draft',
            createdAt: '2026-12-03T18:01:00.000Z'
        };
        newMessage.mockResolvedValueOnce({ data: savedRetry });

        fireEvent.click(sendButton);

        await waitFor(() => {
            expect(socketEmit).toHaveBeenCalledWith('sendMessage', savedRetry);
        });
        expect(screen.getByText('Unsent draft')).toBeInTheDocument();
        expect(input).toHaveValue('');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    test('prevents duplicate submissions while a normal send is already in flight', async () => {
        const deferred = createDeferred();
        newMessage.mockReturnValueOnce(deferred.promise);

        const { socketEmit } = renderMessages({ isIncognito: false });

        await screen.findByText(/Ready when you are/i);
        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Single send only' } });

        const sendButton = screen.getByTestId('SendIcon').closest('button');
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });
        fireEvent.click(sendButton);

        expect(newMessage).toHaveBeenCalledTimes(1);
        expect(sendButton).toBeDisabled();

        await act(async () => {
            deferred.resolve({
                data: {
                    _id: 'saved-msg-3',
                    senderId: 'user-1',
                    receiverId: 'user-2',
                    conversationId: 'conv-123',
                    type: 'text',
                    text: 'Single send only',
                    createdAt: '2026-12-03T18:02:00.000Z'
                }
            });
        });

        await waitFor(() => {
            expect(socketEmit).toHaveBeenCalledTimes(1);
        });
        expect(input).toHaveValue('');
    });

    test('keeps incognito messages ephemeral without calling REST persistence', async () => {
        const { socketEmit } = renderMessages({ isIncognito: true });

        await screen.findByText(/Ready when you are/i);
        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Secret note' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(socketEmit).toHaveBeenCalledTimes(1);
        });
        expect(newMessage).not.toHaveBeenCalled();
        expect(socketEmit).toHaveBeenCalledWith('sendMessage', expect.objectContaining({
            _id: expect.stringMatching(/^local-/),
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-123',
            type: 'text',
            text: 'Secret note',
            isIncognito: true
        }));
        expect(screen.getByText('Secret note')).toBeInTheDocument();
        expect(input).toHaveValue('');
    });
});
