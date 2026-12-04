import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { toast } from 'react-toastify';

import Messages from '../Messages';
import Conversations from '../../menu/Conversations';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    getMessages,
    getUsers,
    getUserConversations,
    getConversation,
    markMessagesRead,
    newMessage,
    uploadFile
} from '../../../../service/api';
import { downloadMedia, formatConversationPreview, parseContentDispositionFilename } from '../../../../utils/common-utils';

jest.mock('../../../../service/api', () => ({
    getMessages: jest.fn(),
    getUsers: jest.fn(),
    getUserConversations: jest.fn(),
    getConversation: jest.fn(),
    setConversation: jest.fn(),
    markMessagesRead: jest.fn(),
    newMessage: jest.fn(),
    uploadFile: jest.fn()
}));

jest.mock('react-toastify', () => ({
    toast: {
        error: jest.fn()
    }
}));

const alice = { _id: 'mongo-1', sub: 'user-1', name: 'Alice', picture: '' };
const bob = { _id: 'mongo-2', sub: 'user-2', name: 'Bob', picture: '' };
const conversation = { _id: 'conv-123', members: ['user-1', 'user-2'] };

const renderChatWithSidebar = ({ isIncognito = false } = {}) => {
    const socketEmit = jest.fn();
    const socketRef = {
        current: {
            on: jest.fn(),
            off: jest.fn(),
            emit: socketEmit
        }
    };

    const Harness = () => {
        const [messages, setMessages] = useState([]);
        const [person, setPerson] = useState(bob);
        const [lastSentMessage, setLastSentMessage] = useState(null);

        return (
            <AccountContext.Provider value={{
                account: alice,
                person,
                setPerson,
                socket: socketRef,
                activeUsers: [],
                lastSentMessage,
                setLastSentMessage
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
    return { ...utils, socketEmit };
};

describe('File sharing lifecycle across composer, bubbles, sidebar, and download', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();
        getMessages.mockResolvedValue([]);
        getUsers.mockResolvedValue([alice, bob]);
        getUserConversations.mockResolvedValue([]);
        getConversation.mockResolvedValue(null);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });
    });

    test('PDF selection previews cleanly without polluting caption input, sends one attachment card, resets composer, updates sidebar, and allows immediate follow-up text send', async () => {
        const pdfMeta = {
            fileId: '507f1f77bcf86cd799439011',
            url: 'http://localhost:8000/file/507f1f77bcf86cd799439011',
            filename: 'InfosysIDcard.pdf',
            mimeType: 'application/pdf',
            size: 2048
        };
        uploadFile.mockResolvedValueOnce({ data: pdfMeta });

        const savedPdfMessage = {
            _id: 'msg-pdf-1',
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-123',
            type: 'file',
            text: '',
            attachment: pdfMeta,
            createdAt: '2026-12-04T10:30:00.000Z'
        };
        const savedTextMessage = {
            _id: 'msg-text-2',
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-123',
            type: 'text',
            text: 'Sent you the ID card!',
            createdAt: '2026-12-04T10:31:00.000Z'
        };
        newMessage
            .mockResolvedValueOnce({ data: savedPdfMessage })
            .mockResolvedValueOnce({ data: savedTextMessage });

        const { container, socketEmit } = renderChatWithSidebar();

        const sidebar = screen.getByTestId('sidebar');
        const chatPane = screen.getByTestId('chat-pane');
        await within(chatPane).findByText(/Ready when you are/i);

        const fileInput = container.querySelector('input[type="file"]');
        const pdfFile = new File(['%PDF-1.4 sample'], 'InfosysIDcard.pdf', { type: 'application/pdf' });

        fireEvent.change(fileInput, { target: { files: [pdfFile] } });

        // 1 & 2: Shows composer preview card, does NOT dump filename into caption text input
        const preview = await within(chatPane).findByTestId('composer-attachment-preview');
        expect(within(preview).getByText('InfosysIDcard.pdf')).toBeInTheDocument();
        expect(within(preview).getByText(/PDF Document/i)).toBeInTheDocument();
        const textInput = within(chatPane).getByLabelText('type a message');
        expect(textInput).toHaveValue('');
        expect(within(chatPane).queryByText(/8000\/file\//)).not.toBeInTheDocument();

        // Click Send
        fireEvent.click(within(chatPane).getByRole('button', { name: 'Send message' }));

        await waitFor(() => {
            expect(uploadFile).toHaveBeenCalledTimes(1);
            expect(newMessage).toHaveBeenCalledTimes(1);
        });

        expect(newMessage).toHaveBeenNthCalledWith(1, expect.objectContaining({
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-123',
            type: 'file',
            text: '',
            attachment: expect.objectContaining({
                fileId: pdfMeta.fileId,
                filename: 'InfosysIDcard.pdf',
                mimeType: 'application/pdf'
            })
        }));
        expect(socketEmit).toHaveBeenNthCalledWith(1, 'sendMessage', savedPdfMessage);

        // 3 & 8: Renders single PDF document card (not <img>, not raw URL, filename shown once in bubble)
        await waitFor(() => {
            expect(within(chatPane).getByRole('button', { name: 'Download InfosysIDcard.pdf' })).toBeInTheDocument();
        });
        expect(within(chatPane).queryByRole('img', { name: 'InfosysIDcard.pdf' })).not.toBeInTheDocument();
        expect(within(chatPane).getAllByText('InfosysIDcard.pdf')).toHaveLength(1);
        expect(within(chatPane).queryByText(/507f1f77bcf86cd799439011/)).not.toBeInTheDocument();

        // 4: Composer state reset completely
        expect(within(chatPane).queryByTestId('composer-attachment-preview')).not.toBeInTheDocument();
        expect(textInput).toHaveValue('');

        // 9: Sidebar preview shows clean paperclip + original filename instead of raw URL
        expect(await within(sidebar).findByText('📎 InfosysIDcard.pdf')).toBeInTheDocument();
        expect(within(sidebar).queryByText(/localhost:8000/i)).not.toBeInTheDocument();

        // 5: Normal text message can be sent immediately afterward without re-uploading any file
        fireEvent.change(textInput, { target: { value: 'Sent you the ID card!' } });
        fireEvent.keyDown(textInput, { key: 'Enter', keyCode: 13, which: 13 });

        await waitFor(() => {
            expect(newMessage).toHaveBeenCalledTimes(2);
        });
        expect(uploadFile).toHaveBeenCalledTimes(1);
        expect(newMessage).toHaveBeenNthCalledWith(2, expect.objectContaining({
            type: 'text',
            text: 'Sent you the ID card!'
        }));
        expect(await within(chatPane).findByText('Sent you the ID card!')).toBeInTheDocument();
        expect(await within(sidebar).findByText('Sent you the ID card!')).toBeInTheDocument();
    });

    test('failed upload preserves selected file and optional caption for retry without calling newMessage', async () => {
        uploadFile
            .mockRejectedValueOnce(new Error('Unsupported file or server error.'))
            .mockResolvedValueOnce({
                data: {
                    fileId: '507f1f77bcf86cd799439022',
                    url: 'http://localhost:8000/file/507f1f77bcf86cd799439022',
                    filename: 'InfosysIDcard.pdf',
                    mimeType: 'application/pdf',
                    size: 1024
                }
            });
        newMessage.mockResolvedValueOnce({
            data: {
                _id: 'msg-pdf-retry',
                senderId: 'user-1',
                receiverId: 'user-2',
                conversationId: 'conv-123',
                type: 'file',
                text: 'My card',
                attachment: {
                    fileId: '507f1f77bcf86cd799439022',
                    url: 'http://localhost:8000/file/507f1f77bcf86cd799439022',
                    filename: 'InfosysIDcard.pdf',
                    mimeType: 'application/pdf',
                    size: 1024
                },
                createdAt: '2026-12-04T10:32:00.000Z'
            }
        });

        const { container } = renderChatWithSidebar();
        const chatPane = screen.getByTestId('chat-pane');
        await within(chatPane).findByText(/Ready when you are/i);

        const fileInput = container.querySelector('input[type="file"]');
        const pdfFile = new File(['%PDF-1.4 sample'], 'InfosysIDcard.pdf', { type: 'application/pdf' });
        fireEvent.change(fileInput, { target: { files: [pdfFile] } });

        const textInput = within(chatPane).getByLabelText('type a message');
        fireEvent.change(textInput, { target: { value: 'My card' } });

        fireEvent.click(within(chatPane).getByRole('button', { name: 'Send message' }));

        await waitFor(() => {
            expect(within(chatPane).getByRole('alert')).toHaveTextContent('Unsupported file or server error.');
        });
        expect(newMessage).not.toHaveBeenCalled();
        expect(within(chatPane).getByTestId('composer-attachment-preview')).toBeInTheDocument();
        expect(textInput).toHaveValue('My card');

        // Retry upload + send
        fireEvent.click(within(chatPane).getByRole('button', { name: 'Send message' }));

        await waitFor(() => {
            expect(within(chatPane).getByRole('button', { name: 'Download InfosysIDcard.pdf' })).toBeInTheDocument();
        });
        expect(uploadFile).toHaveBeenCalledTimes(2);
        expect(newMessage).toHaveBeenCalledTimes(1);
        expect(within(chatPane).getByText('My card')).toBeInTheDocument();
    });

    test('failed message persistence reuses already-uploaded attachment metadata on retry without duplicate upload', async () => {
        const uploadedMeta = {
            fileId: '507f1f77bcf86cd799439033',
            url: 'http://localhost:8000/file/507f1f77bcf86cd799439033',
            filename: 'report.pdf',
            mimeType: 'application/pdf',
            size: 512
        };
        uploadFile.mockResolvedValueOnce({ data: uploadedMeta });
        newMessage
            .mockRejectedValueOnce(new Error('Database error'))
            .mockResolvedValueOnce({
                data: {
                    _id: 'msg-persisted-2',
                    senderId: 'user-1',
                    receiverId: 'user-2',
                    conversationId: 'conv-123',
                    type: 'file',
                    text: 'Please review',
                    attachment: uploadedMeta,
                    createdAt: '2026-12-04T10:33:00.000Z'
                }
            });

        const { container } = renderChatWithSidebar();
        const chatPane = screen.getByTestId('chat-pane');
        await within(chatPane).findByText(/Ready when you are/i);

        const fileInput = container.querySelector('input[type="file"]');
        fireEvent.change(fileInput, {
            target: { files: [new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' })] }
        });

        const textInput = within(chatPane).getByLabelText('type a message');
        fireEvent.change(textInput, { target: { value: 'Please review' } });

        fireEvent.click(within(chatPane).getByRole('button', { name: 'Send message' }));

        await waitFor(() => {
            expect(within(chatPane).getByRole('alert')).toHaveTextContent('Database error');
        });
        expect(toast.error).toHaveBeenCalledWith('Database error');
        expect(within(chatPane).getByTestId('composer-attachment-preview')).toBeInTheDocument();
        expect(textInput).toHaveValue('Please review');

        // Retry send -> must reuse cached uploadedMeta without calling uploadFile again
        fireEvent.click(within(chatPane).getByRole('button', { name: 'Send message' }));

        await waitFor(() => {
            expect(within(chatPane).getByRole('button', { name: 'Download report.pdf' })).toBeInTheDocument();
        });
        expect(uploadFile).toHaveBeenCalledTimes(1);
        expect(newMessage).toHaveBeenCalledTimes(2);
        expect(within(chatPane).queryByTestId('composer-attachment-preview')).not.toBeInTheDocument();
    });

    test('formats image and document sidebar previews clearly and downloads blobs with Content-Disposition filename', async () => {
        expect(formatConversationPreview({
            type: 'file',
            text: '',
            attachment: { filename: 'photo.jpg', mimeType: 'image/jpeg', url: 'http://localhost:8000/file/123' }
        })).toBe('📷 Photo');

        expect(formatConversationPreview({
            type: 'file',
            text: '',
            attachment: { filename: 'InfosysIDcard.pdf', mimeType: 'application/pdf', url: 'http://localhost:8000/file/123' }
        })).toBe('📎 InfosysIDcard.pdf');

        expect(parseContentDispositionFilename('attachment; filename="fallback.pdf"; filename*=UTF-8\'\'Infosys%20ID%20Card.pdf'))
            .toBe('Infosys ID Card.pdf');

        // Verify downloadMedia fetches blob and triggers download with exact filename instead of .txt/ObjectId
        const originalFetch = global.fetch;
        const originalCreateObjectUrl = window.URL.createObjectURL;
        const originalRevokeObjectUrl = window.URL.revokeObjectURL;
        const clickSpy = jest.fn();
        const originalCreateElement = document.createElement.bind(document);
        let createdAnchor = null;

        global.fetch = jest.fn().mockResolvedValueOnce({
            ok: true,
            headers: {
                get: (name) => {
                    if (name.toLowerCase() === 'content-disposition') {
                        return 'attachment; filename="InfosysIDcard.pdf"';
                    }
                    if (name.toLowerCase() === 'content-type') {
                        return 'application/pdf';
                    }
                    return null;
                }
            },
            blob: async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' })
        });
        window.URL.createObjectURL = jest.fn(() => 'blob:http://localhost/1');
        window.URL.revokeObjectURL = jest.fn();
        jest.spyOn(document, 'createElement').mockImplementation((tag) => {
            const el = originalCreateElement(tag);
            if (tag === 'a') {
                createdAnchor = el;
                el.click = clickSpy;
            }
            return el;
        });

        try {
            await downloadMedia(
                { preventDefault: jest.fn() },
                {
                    url: 'http://localhost:8000/file/507f1f77bcf86cd799439011',
                    filename: 'InfosysIDcard.pdf',
                    mimeType: 'application/pdf'
                }
            );

            expect(createdAnchor.download).toBe('InfosysIDcard.pdf');
            expect(clickSpy).toHaveBeenCalledTimes(1);
            expect(window.URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/1');
        } finally {
            global.fetch = originalFetch;
            window.URL.createObjectURL = originalCreateObjectUrl;
            window.URL.revokeObjectURL = originalRevokeObjectUrl;
            jest.restoreAllMocks();
        }
    });
});
