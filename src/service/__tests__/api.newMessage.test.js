jest.mock('axios', () => ({
    post: jest.fn(),
    get: jest.fn(),
    patch: jest.fn()
}));

import axios from 'axios';
import { newMessage } from '../api';

describe('api.newMessage', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('returns response on successful POST /message/add', async () => {
        const payload = {
            senderId: 'user-1',
            receiverId: 'user-2',
            conversationId: 'conv-1',
            type: 'text',
            text: 'Hello',
            isIncognito: false
        };
        const mockResponse = { data: { ...payload, _id: 'msg-1' } };
        axios.post.mockResolvedValueOnce(mockResponse);

        const result = await newMessage(payload);

        expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/message\/add$/), payload);
        expect(result).toBe(mockResponse);
    });

    test('propagates server error details when backend responds with an error', async () => {
        axios.post.mockRejectedValueOnce({
            response: {
                status: 500,
                statusText: 'Internal Server Error',
                data: { message: 'Database write failed.' }
            }
        });

        await expect(newMessage({ text: 'Hello' })).rejects.toMatchObject({
            message: 'Database write failed.',
            status: 500,
            detail: 'Internal Server Error'
        });
    });

    test('propagates network error when server is unreachable', async () => {
        axios.post.mockRejectedValueOnce({
            request: {}
        });

        await expect(newMessage({ text: 'Hello' })).rejects.toMatchObject({
            message: 'Unable to reach the server.'
        });
    });
});
