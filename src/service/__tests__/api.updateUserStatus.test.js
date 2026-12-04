jest.mock('axios', () => ({
    post: jest.fn(),
    get: jest.fn(),
    patch: jest.fn()
}));

import axios from 'axios';
import { updateUserStatus } from '../api';

describe('api.updateUserStatus', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('calls PATCH /user/status and returns updated user document', async () => {
        const payload = { sub: 'user-1', about: 'Building something cool' };
        const updatedUser = { _id: 'mongo-1', ...payload, name: 'Vishwas', email: 'v@example.com' };
        axios.patch.mockResolvedValueOnce({ data: updatedUser });

        const result = await updateUserStatus(payload);

        expect(axios.patch).toHaveBeenCalledWith(expect.stringMatching(/\/user\/status$/), payload);
        expect(result).toEqual(updatedUser);
    });

    test('propagates server error when PATCH /user/status fails', async () => {
        axios.patch.mockRejectedValueOnce({
            response: {
                status: 400,
                statusText: 'Bad Request',
                data: { message: 'User id is required.' }
            }
        });

        await expect(updateUserStatus({ sub: '', about: 'Hi' })).rejects.toMatchObject({
            message: 'User id is required.',
            status: 400
        });
    });
});
