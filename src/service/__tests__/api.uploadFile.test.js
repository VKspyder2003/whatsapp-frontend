jest.mock('axios', () => ({
    post: jest.fn(),
    get: jest.fn(),
    patch: jest.fn()
}));

import axios from 'axios';
import { uploadFile } from '../api';

describe('api.uploadFile', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('posts FormData to /file/upload and returns upload metadata on success', async () => {
        const formData = new FormData();
        const mockMeta = {
            fileId: '507f1f77bcf86cd799439011',
            url: 'http://localhost:8000/file/507f1f77bcf86cd799439011',
            filename: 'InfosysIDcard.pdf',
            mimeType: 'application/pdf',
            size: 128
        };
        axios.post.mockResolvedValueOnce({ data: mockMeta });

        const response = await uploadFile(formData);

        expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/file\/upload$/), formData);
        expect(response.data).toEqual(mockMeta);
    });

    test('propagates backend validation error when upload fails', async () => {
        axios.post.mockRejectedValueOnce({
            response: {
                status: 400,
                statusText: 'Bad Request',
                data: { message: 'Unsupported file type.' }
            }
        });

        await expect(uploadFile(new FormData())).rejects.toMatchObject({
            message: 'Unsupported file type.',
            status: 400
        });
    });
});
