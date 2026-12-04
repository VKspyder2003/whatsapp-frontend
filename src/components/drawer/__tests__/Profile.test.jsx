import '@testing-library/jest-dom';
import { useState } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';

import InfoDrawer from '../InfoDrawer';
import { AccountContext } from '../../../context/AccountProvider';
import { updateUserStatus } from '../../../service/api';

jest.mock('../../../service/api', () => ({
    updateUserStatus: jest.fn()
}));

const baseAccount = {
    sub: 'user-1',
    name: 'Vishwas Kapoor',
    email: 'vishwas@example.com',
    picture: '',
    about: 'Initial status'
};

describe('Profile drawer status editing and ResizeObserver stability', () => {
    let originalResizeObserver;
    let resizeObserverConstructorMock;

    beforeEach(() => {
        jest.clearAllMocks();
        originalResizeObserver = global.ResizeObserver;
        resizeObserverConstructorMock = jest.fn(() => ({
            observe: jest.fn(),
            unobserve: jest.fn(),
            disconnect: jest.fn()
        }));
        global.ResizeObserver = resizeObserverConstructorMock;
    });

    afterEach(() => {
        global.ResizeObserver = originalResizeObserver;
    });

    const renderProfileDrawer = (initialAccount = baseAccount) => {
        const errorListener = jest.fn();
        window.addEventListener('error', errorListener);

        const Harness = () => {
            const [open, setOpen] = useState(true);
            const [account, setAccount] = useState(initialAccount);

            return (
                <AccountContext.Provider value={{ account, setAccount }}>
                    <button type="button" onClick={() => setOpen(true)}>
                        Reopen profile
                    </button>
                    <InfoDrawer open={open} setOpen={setOpen} />
                </AccountContext.Provider>
            );
        };

        const utils = render(<Harness />);
        return {
            ...utils,
            cleanupErrorListener: () => window.removeEventListener('error', errorListener),
            errorListener
        };
    };

    test('renders fixed native textarea without ResizeObserver, enforces 140-char limit, saves status, and persists across drawer reopen', async () => {
        const savedText = 'Updated status within limit';
        updateUserStatus.mockResolvedValueOnce({
            ...baseAccount,
            about: savedText
        });

        const { cleanupErrorListener, errorListener } = renderProfileDrawer();

        expect(screen.getByText('Initial status')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Edit status' }));

        const textarea = screen.getByLabelText('About status message');
        expect(textarea.tagName).toBe('TEXTAREA');
        expect(textarea).toHaveAttribute('rows', '3');
        expect(textarea).toHaveAttribute('maxlength', '140');
        // Fixed textarea avoids TextareaAutosize's ResizeObserver loop entirely
        expect(resizeObserverConstructorMock).not.toHaveBeenCalled();
        expect(screen.getByText('14/140')).toBeInTheDocument();

        // Type short text, then > 140 chars, then delete and edit repeatedly
        fireEvent.change(textarea, { target: { value: 'Testing user' } });
        expect(screen.getByText('12/140')).toBeInTheDocument();

        const overLimit = 'a'.repeat(160);
        fireEvent.change(textarea, { target: { value: overLimit } });
        expect(textarea).toHaveValue('a'.repeat(140));
        expect(screen.getByText('140/140')).toBeInTheDocument();

        fireEvent.change(textarea, { target: { value: 'Draft one' } });
        fireEvent.change(textarea, { target: { value: '' } });
        expect(screen.getByText('0/140')).toBeInTheDocument();

        fireEvent.change(textarea, { target: { value: savedText } });
        expect(screen.getByText(`${savedText.length}/140`)).toBeInTheDocument();

        // Simulate window resizes across desktop and mobile widths while editing
        act(() => {
            window.innerWidth = 375;
            window.dispatchEvent(new Event('resize'));
            window.innerWidth = 1280;
            window.dispatchEvent(new Event('resize'));
        });

        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        await waitFor(() => {
            expect(updateUserStatus).toHaveBeenCalledWith({
                sub: 'user-1',
                about: savedText
            });
            expect(screen.queryByLabelText('About status message')).not.toBeInTheDocument();
        });

        expect(screen.getByText(savedText)).toBeInTheDocument();

        // Close and reopen drawer -> updated status remains persisted
        fireEvent.click(screen.getByRole('button', { name: 'Close profile' }));
        fireEvent.click(screen.getByRole('button', { name: 'Reopen profile' }));
        expect(screen.getByText(savedText)).toBeInTheDocument();

        expect(resizeObserverConstructorMock).not.toHaveBeenCalled();
        expect(errorListener).not.toHaveBeenCalled();
        cleanupErrorListener();
    });

    test('Cancel discards unsaved draft changes without calling updateUserStatus', () => {
        const { cleanupErrorListener } = renderProfileDrawer();

        fireEvent.click(screen.getByRole('button', { name: 'Edit status' }));
        const textarea = screen.getByLabelText('About status message');

        fireEvent.change(textarea, { target: { value: 'Temporary discarded edit' } });
        expect(screen.getByText('24/140')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(updateUserStatus).not.toHaveBeenCalled();
        expect(screen.getByText('Initial status')).toBeInTheDocument();
        expect(screen.queryByLabelText('About status message')).not.toBeInTheDocument();

        cleanupErrorListener();
    });

    test('shows API error and keeps draft open when updateUserStatus fails', async () => {
        updateUserStatus.mockRejectedValueOnce(new Error('Failed to update status message.'));
        const { cleanupErrorListener } = renderProfileDrawer();

        fireEvent.click(screen.getByRole('button', { name: 'Edit status' }));
        const textarea = screen.getByLabelText('About status message');
        fireEvent.change(textarea, { target: { value: 'Unsaved on failure' } });

        fireEvent.click(screen.getByRole('button', { name: 'Save' }));

        expect(await screen.findByText('Failed to update status message.')).toBeInTheDocument();
        expect(screen.getByLabelText('About status message')).toHaveValue('Unsaved on failure');

        cleanupErrorListener();
    });
});
