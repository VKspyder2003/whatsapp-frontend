import '@testing-library/jest-dom';
import { useState } from 'react';
import { ThemeProvider } from '@mui/material';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import appTheme, { tokens } from '../../../../theme/theme';
import Messenger from '../../../Messenger';
import ChatBox from '../ChatBox';
import Conversations from '../../menu/Conversations';
import DeleteMessageConfirmationModal from '../../../modals/DeleteMessageConfirmationModal';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    getConversation,
    getMessages,
    getUserConversations,
    getUsers,
    markMessagesRead,
    newMessage,
    setConversation
} from '../../../../service/api';

jest.mock('../../../../service/api', () => ({
    getUsers: jest.fn(),
    getUserConversations: jest.fn(),
    getConversation: jest.fn(),
    setConversation: jest.fn(),
    getMessages: jest.fn(),
    markMessagesRead: jest.fn(),
    newMessage: jest.fn(),
    uploadFile: jest.fn(),
    deleteMessageForMe: jest.fn(),
    deleteMessageForEveryone: jest.fn(),
    clearConversation: jest.fn()
}));

jest.mock('react-toastify', () => ({
    toast: {
        error: jest.fn(),
        success: jest.fn(),
        info: jest.fn()
    },
    ToastContainer: () => null
}));

const alice = { _id: 'u-alice', sub: 'alice-sub', name: 'Alice', picture: '', about: 'Available' };
const bob = { _id: 'u-bob', sub: 'bob-sub', name: 'Bob', picture: '', about: 'Busy' };
const charlie = { _id: 'u-charlie', sub: 'charlie-sub', name: 'Charlie', picture: '', about: 'Hey' };

const createSocketMock = () => {
    const listeners = new Map();
    const socket = {
        on: jest.fn((event, cb) => {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event).add(cb);
        }),
        off: jest.fn((event, cb) => {
            listeners.get(event)?.delete(cb);
        }),
        emit: jest.fn()
    };
    const trigger = (event, payload) => {
        Array.from(listeners.get(event) || []).forEach((cb) => cb(payload));
    };
    return { socketRef: { current: socket }, socket, trigger };
};

const collectInjectedCssText = () => {
    const chunks = [];
    for (const styleEl of Array.from(document.querySelectorAll('style'))) {
        if (styleEl.textContent) {
            chunks.push(styleEl.textContent);
        }
        if (styleEl.sheet && styleEl.sheet.cssRules) {
            for (const rule of Array.from(styleEl.sheet.cssRules)) {
                chunks.push(rule.cssText || '');
            }
        }
    }
    return chunks.join('\n');
};

const setViewportWidth = (width) => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
    window.matchMedia = jest.fn().mockImplementation((query) => {
        const minMatch = /\(min-width:\s*(\d+)px\)/.exec(query);
        const maxMatch = /\(max-width:\s*(\d+(?:\.\d+)?)px\)/.exec(query);
        let matches = false;
        if (minMatch && maxMatch) {
            matches = width >= Number(minMatch[1]) && width <= Number(maxMatch[1]);
        } else if (minMatch) {
            matches = width >= Number(minMatch[1]);
        } else if (maxMatch) {
            matches = width <= Number(maxMatch[1]);
        }
        return {
            matches,
            media: query,
            onchange: null,
            addListener: jest.fn(),
            removeListener: jest.fn(),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            dispatchEvent: jest.fn()
        };
    });
};

describe('Mobile responsiveness, delete dialog layout, and active-chat incognito theme', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        Element.prototype.scrollIntoView = jest.fn();
        setViewportWidth(360);

        getUsers.mockResolvedValue([alice, bob, charlie]);
        getUserConversations.mockResolvedValue([
            {
                conversation: { _id: 'conv-bob', members: ['alice-sub', 'bob-sub'] },
                user: bob,
                lastMessage: { text: 'Hey Bob', createdAt: '2026-12-10T10:00:00.000Z' },
                unreadCount: 0,
                updatedAt: '2026-12-10T10:00:00.000Z'
            }
        ]);
        getConversation.mockImplementation(async ({ receiverId }) => ({
            _id: receiverId === 'bob-sub' ? 'conv-bob' : 'conv-charlie',
            members: ['alice-sub', receiverId]
        }));
        setConversation.mockResolvedValue({});
        getMessages.mockResolvedValue([]);
        markMessagesRead.mockResolvedValue({ data: { modifiedCount: 0 } });
    });

    test('uses dynamic viewport height without forcing min-height: 100vh gaps and keeps mobile scroll/composer safe-area rules', async () => {
        const { socketRef } = createSocketMock();
        const { container } = render(
            <ThemeProvider theme={appTheme}>
                <AccountContext.Provider value={{
                    account: alice,
                    authToken: 'jwt-1',
                    isAuthBootstrapping: false,
                    person: bob,
                    setPerson: jest.fn(),
                    socket: socketRef,
                    activeUsers: [],
                    typingStates: {}
                }}>
                    <Messenger />
                </AccountContext.Provider>
            </ThemeProvider>
        );

        await screen.findByText('Bob');
        const css = collectInjectedCssText();

        expect(css).toContain('100dvh');
        expect(css).not.toContain('min-height:100vh');
        expect(css).not.toContain('min-height: 100vh');

        const rootBox = container.firstChild;
        const rootStyle = window.getComputedStyle(rootBox);
        expect(rootStyle.overflow).toBe('hidden');
        expect(['0', '0px']).toContain(rootStyle.minHeight);

        const composer = await screen.findByTestId('chat-composer');
        expect(composer).toBeInTheDocument();
        expect(screen.getByLabelText('type a message')).toBeInTheDocument();
        expect(screen.getByLabelText('Back to chats')).toBeInTheDocument();
    });

    test('renders delete confirmation dialog responsively across 320px, 360px, and desktop without accidental backdrop confirmation', () => {
        const onCancel = jest.fn();
        const onConfirm = jest.fn();

        const { rerender } = render(
            <ThemeProvider theme={appTheme}>
                <DeleteMessageConfirmationModal
                    open={true}
                    isSubmitting={false}
                    isIncognito={false}
                    onCancel={onCancel}
                    onConfirm={onConfirm}
                />
            </ThemeProvider>
        );

        expect(screen.getByText('Delete this message for everyone?')).toBeInTheDocument();
        const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
        const deleteBtn = screen.getByRole('button', { name: 'Delete for everyone' });
        expect(cancelBtn).toBeVisible();
        expect(deleteBtn).toBeVisible();

        const css = collectInjectedCssText();
        expect(css).toContain('calc(100% - 32px)');
        expect(css).toMatch(/white-space:\s*nowrap/);
        expect(css).toMatch(/max-width:\s*345px/);
        expect(css).toMatch(/flex-direction:\s*column-reverse/);

        // Backdrop click must never confirm or dismiss accidentally
        const backdrop = document.querySelector('.MuiBackdrop-root');
        expect(backdrop).toBeTruthy();
        fireEvent.click(backdrop);
        expect(onConfirm).not.toHaveBeenCalled();
        expect(onCancel).not.toHaveBeenCalled();

        // Cancel works cleanly
        fireEvent.click(cancelBtn);
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();

        // Confirm works cleanly and incognito modal adopts dark purple surfaces
        rerender(
            <ThemeProvider theme={appTheme}>
                <DeleteMessageConfirmationModal
                    open={true}
                    isSubmitting={false}
                    isIncognito={true}
                    onCancel={onCancel}
                    onConfirm={onConfirm}
                />
            </ThemeProvider>
        );
        const dialogPaper = document.querySelector('.MuiDialog-paper');
        expect(window.getComputedStyle(dialogPaper).backgroundColor).toBe('rgb(38, 33, 61)');

        fireEvent.click(screen.getByRole('button', { name: 'Delete for everyone' }));
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    test('switches active chat immediately between normal light theme and deep-purple incognito theme without affecting sidebar', async () => {
        const { socketRef, trigger } = createSocketMock();
        getMessages.mockImplementation(async (convId) => {
            if (convId === 'conv-bob') {
                return [
                    {
                        _id: 'm-in',
                        conversationId: 'conv-bob',
                        senderId: 'bob-sub',
                        receiverId: 'alice-sub',
                        type: 'text',
                        text: 'Incoming from Bob',
                        createdAt: '2026-12-10T10:01:00.000Z'
                    },
                    {
                        _id: 'm-out',
                        conversationId: 'conv-bob',
                        senderId: 'alice-sub',
                        receiverId: 'bob-sub',
                        type: 'text',
                        text: 'Outgoing to Bob',
                        createdAt: '2026-12-10T10:02:00.000Z'
                    }
                ];
            }
            return [];
        });

        const Harness = () => {
            const [person, setPerson] = useState(bob);
            const [lastSentMessage, setLastSentMessage] = useState(null);
            return (
                <ThemeProvider theme={appTheme}>
                    <AccountContext.Provider value={{
                        account: alice,
                        authToken: 'jwt-1',
                        person,
                        setPerson,
                        socket: socketRef,
                        activeUsers: [],
                        typingStates: {},
                        lastSentMessage,
                        setLastSentMessage
                    }}>
                        <div data-testid="sidebar-root">
                            <Conversations text="" />
                        </div>
                        <ChatBox />
                    </AccountContext.Provider>
                </ThemeProvider>
            );
        };

        render(<Harness />);

        await screen.findByText('Incoming from Bob');

        // 1. Normal mode starts with light palette
        const chatContainer = screen.getByTestId('active-chat-container');
        const header = screen.getByTestId('chat-header');
        const messagesWrapper = screen.getByTestId('messages-wrapper');
        const composer = screen.getByTestId('chat-composer');

        expect(chatContainer).toHaveAttribute('data-chat-theme', 'normal');
        expect(screen.queryByTestId('incognito-header-badge')).not.toBeInTheDocument();
        expect(screen.queryByTestId('incognito-banner')).not.toBeInTheDocument();

        const bubblesNormal = screen.getAllByTestId('message-bubble');
        expect(window.getComputedStyle(messagesWrapper).backgroundColor).toBe('rgb(243, 245, 247)');
        expect(window.getComputedStyle(header).backgroundColor).toBe('rgb(255, 255, 255)');
        expect(window.getComputedStyle(composer).backgroundColor).toBe('rgb(255, 255, 255)');
        expect(window.getComputedStyle(bubblesNormal[0]).backgroundColor).toBe('rgb(255, 255, 255)');
        expect(window.getComputedStyle(bubblesNormal[1]).backgroundColor).toBe('rgb(220, 245, 236)');

        // 2. Enabling incognito switches active chat immediately via existing socket state
        act(() => {
            trigger('incognitoUpdated', {
                participants: ['alice-sub', 'bob-sub'],
                isIncognito: true,
                changedBy: 'alice-sub'
            });
        });

        expect(chatContainer).toHaveAttribute('data-chat-theme', 'incognito');
        expect(screen.getByTestId('incognito-header-badge')).toHaveTextContent('Incognito');
        expect(screen.getByTestId('incognito-banner')).toHaveTextContent(/Incognito mode is on/i);

        expect(window.getComputedStyle(messagesWrapper).backgroundColor).toBe('rgb(23, 21, 37)'); // #171525
        expect(window.getComputedStyle(header).backgroundColor).toBe('rgb(33, 29, 53)'); // #211D35
        expect(window.getComputedStyle(composer).backgroundColor).toBe('rgb(33, 29, 53)'); // #211D35

        const bubblesIncognito = screen.getAllByTestId('message-bubble');
        expect(bubblesIncognito[0]).toHaveAttribute('data-bubble-role', 'incoming');
        expect(bubblesIncognito[1]).toHaveAttribute('data-bubble-role', 'outgoing');
        expect(window.getComputedStyle(bubblesIncognito[0]).backgroundColor).toBe('rgb(48, 43, 69)'); // #302B45
        expect(window.getComputedStyle(bubblesIncognito[1]).backgroundColor).toBe('rgb(96, 70, 168)'); // #6046A8

        // Sidebar stays light
        const sidebarList = screen.getByTestId('sidebar-root').firstChild;
        expect(window.getComputedStyle(sidebarList).backgroundColor).toBe('rgb(255, 255, 255)');

        // Existing incognito send semantics remain unchanged (no REST newMessage call)
        const input = screen.getByLabelText('type a message');
        fireEvent.change(input, { target: { value: 'Secret dark chat msg' } });
        fireEvent.keyDown(input, { key: 'Enter', keyCode: 13, which: 13 });
        expect(newMessage).not.toHaveBeenCalled();
        expect(await screen.findByText('Secret dark chat msg')).toBeInTheDocument();

        // 3. Switching to a normal contact (Charlie) does NOT leak Bob's incognito theme
        const charlieRow = await screen.findByText('Charlie');
        fireEvent.click(charlieRow);

        const charlieWrapper = await screen.findByTestId('messages-wrapper');
        expect(screen.getByTestId('active-chat-container')).toHaveAttribute('data-chat-theme', 'normal');
        expect(screen.queryByTestId('incognito-header-badge')).not.toBeInTheDocument();
        expect(screen.queryByTestId('incognito-banner')).not.toBeInTheDocument();
        expect(window.getComputedStyle(charlieWrapper).backgroundColor).toBe('rgb(243, 245, 247)');

        // 4. Switching back to Bob receives Bob's active incognito state; disabling restores light theme
        const bobRow = screen.getAllByText('Bob')[0];
        fireEvent.click(bobRow);
        await screen.findByText('Incoming from Bob');
        act(() => {
            trigger('incognitoUpdated', {
                participants: ['alice-sub', 'bob-sub'],
                isIncognito: true
            });
        });
        expect(screen.getByTestId('active-chat-container')).toHaveAttribute('data-chat-theme', 'incognito');

        act(() => {
            trigger('incognitoUpdated', {
                participants: ['alice-sub', 'bob-sub'],
                isIncognito: false,
                changedBy: 'alice-sub'
            });
        });

        expect(screen.getByTestId('active-chat-container')).toHaveAttribute('data-chat-theme', 'normal');
        expect(screen.queryByTestId('incognito-header-badge')).not.toBeInTheDocument();
        expect(screen.queryByTestId('incognito-banner')).not.toBeInTheDocument();
        expect(window.getComputedStyle(screen.getByTestId('chat-header')).backgroundColor).toBe('rgb(255, 255, 255)');
        expect(tokens.incognito.canvas).toBe('#171525');
    });
});
