jest.mock('axios', () => ({
    post: jest.fn(),
    get: jest.fn(),
    patch: jest.fn()
}));

import axios from 'axios';
import { markMessagesRead } from '../api';

describe('api.markMessagesRead', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('calls PATCH /message/read and returns response on success', async () => {
        const payload = { conversationId: 'conv-1', receiverId: 'user-1' };
        const mockResponse = { data: { modifiedCount: 2 } };
        axios.patch.mockResolvedValueOnce(mockResponse);

        const result = await markMessagesRead(payload);

        expect(axios.patch).toHaveBeenCalledWith(expect.stringMatching(/\/message\/read$/), payload);
        expect(result).toBe(mockResponse);
    });

    test('propagates server error when PATCH /message/read fails', async () => {
        axios.patch.mockRejectedValueOnce({
            response: {
                status: 500,
                statusText: 'Internal Server Error',
                data: { message: 'Failed to update read status.' }
            }
        });

        await expect(
            markMessagesRead({ conversationId: 'conv-1', receiverId: 'user-1' })
        ).rejects.toMatchObject({
            message: 'Failed to update read status.',
            status: 500
        });
    });

    test('propagates network error when server is unreachable', async () => {
        axios.patch.mockRejectedValueOnce({ request: {} });

        await expect(
            markMessagesRead({ conversationId: 'conv-1', receiverId: 'user-1' })
        ).rejects.toMatchObject({
            message: 'Unable to reach the server.'
        });
    });
});
