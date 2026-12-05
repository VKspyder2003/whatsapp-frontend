import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';

import Message from '../Message';
import { AccountContext } from '../../../../context/AccountProvider';
import {
    clearAuthToken,
    getAuthToken,
    setAuthToken,
    setUnauthorizedHandler
} from '../../../../service/auth-session';

const createDeferred = () => {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
};

describe('Stage 0B: Authenticated image Blob previews and object URL cleanup', () => {
    const originalFetch = global.fetch;
    const originalCreateObjectURL = window.URL.createObjectURL;
    const originalRevokeObjectURL = window.URL.revokeObjectURL;

    beforeEach(() => {
        jest.clearAllMocks();
        clearAuthToken();
        setUnauthorizedHandler(null);
        window.URL.createObjectURL = jest.fn(() => 'blob:http://localhost/image-1');
        window.URL.revokeObjectURL = jest.fn();
    });

    afterEach(() => {
        global.fetch = originalFetch;
        window.URL.createObjectURL = originalCreateObjectURL;
        window.URL.revokeObjectURL = originalRevokeObjectURL;
        clearAuthToken();
        setUnauthorizedHandler(null);
    });

    const renderImageMessage = (url, authToken = 'stage0b-image-jwt') => {
        setAuthToken(authToken);
        const msg = {
            _id: 'msg-img-1',
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-1',
            type: 'file',
            text: '',
            createdAt: '2026-12-05T10:00:00.000Z',
            attachment: {
                fileId: '507f1f77bcf86cd799439011',
                url,
                filename: 'photo.png',
                mimeType: 'image/png',
                size: 1024
            }
        };

        return render(
            <AccountContext.Provider value={{ account: { sub: 'user-1' }, authToken }}>
                <Message message={msg} />
            </AccountContext.Provider>
        );
    };

    test('fetches image with Bearer Authorization header, renders blob object URL, and revokes URL on change and unmount', async () => {
        let blobCounter = 0;
        window.URL.createObjectURL = jest.fn(() => {
            blobCounter += 1;
            return `blob:http://localhost/image-${blobCounter}`;
        });

        global.fetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            headers: { get: () => 'image/png' },
            blob: async () => new Blob(['png-bytes'], { type: 'image/png' })
        });

        const { rerender, unmount } = renderImageMessage('http://localhost:8000/file/img-1');

        const renderedImg = await screen.findByRole('img', { name: 'photo.png' });
        expect(renderedImg).toHaveAttribute('src', 'blob:http://localhost/image-1');
        expect(global.fetch).toHaveBeenCalledWith(
            'http://localhost:8000/file/img-1',
            expect.objectContaining({
                headers: { Authorization: 'Bearer stage0b-image-jwt' }
            })
        );

        // Changing src revokes the old object URL cleanly and loads the next one
        rerender(
            <AccountContext.Provider value={{ account: { sub: 'user-1' }, authToken: 'stage0b-image-jwt' }}>
                <Message message={{
                    _id: 'msg-img-2',
                    senderId: 'user-1',
                    receiverId: 'user-2',
                    conversationId: 'conv-1',
                    type: 'file',
                    text: '',
                    createdAt: '2026-12-05T10:01:00.000Z',
                    attachment: {
                        fileId: '507f1f77bcf86cd799439012',
                        url: 'http://localhost:8000/file/img-2',
                        filename: 'photo.png',
                        mimeType: 'image/png',
                        size: 2048
                    }
                }} />
            </AccountContext.Provider>
        );

        await waitFor(() => {
            expect(window.URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/image-1');
            expect(screen.getByRole('img', { name: 'photo.png' })).toHaveAttribute('src', 'blob:http://localhost/image-2');
        });

        // Unmount revokes the active object URL
        unmount();
        expect(window.URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/image-2');
    });

    test('triggers common 401 session expiry handler on unauthorized image fetch and shows fallback card without crashing', async () => {
        const unauthorizedSpy = jest.fn(() => clearAuthToken());
        setUnauthorizedHandler(unauthorizedSpy);

        global.fetch = jest.fn().mockResolvedValueOnce({
            ok: false,
            status: 401,
            headers: { get: () => 'application/json' }
        });

        renderImageMessage('http://localhost:8000/file/protected-img');

        await waitFor(() => {
            expect(unauthorizedSpy).toHaveBeenCalledTimes(1);
        });
        expect(getAuthToken()).toBeNull();
        expect(screen.getByText('photo.png')).toBeInTheDocument();
        expect(window.URL.createObjectURL).not.toHaveBeenCalled();
    });

    test('avoids leaking object URLs when rapidly switching before an in-flight fetch finishes', async () => {
        const deferred = createDeferred();
        global.fetch = jest.fn().mockReturnValueOnce(deferred.promise);

        const { unmount } = renderImageMessage('http://localhost:8000/file/slow-img');
        unmount();

        deferred.resolve({
            ok: true,
            status: 200,
            headers: { get: () => 'image/png' },
            blob: async () => new Blob(['late-bytes'], { type: 'image/png' })
        });
        await Promise.resolve();

        expect(window.URL.createObjectURL).not.toHaveBeenCalled();
    });
});
