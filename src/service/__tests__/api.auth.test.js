import axios from 'axios';

import { getUsers, loginWithGoogle, updateUserStatus } from '../api';
import {
    clearAuthToken,
    getAuthToken,
    setAuthToken,
    setUnauthorizedHandler
} from '../auth-session';

describe('Stage 0B: Axios Bearer authentication and 401/403 handling', () => {
    const originalAdapter = axios.defaults.adapter;
    const origLog = console.log;

    beforeEach(() => {
        clearAuthToken();
        setUnauthorizedHandler(null);
    });

    afterEach(() => {
        axios.defaults.adapter = originalAdapter;
        console.log = origLog;
        clearAuthToken();
        setUnauthorizedHandler(null);
    });

    test('attaches Authorization Bearer header to authenticated requests while omitting it on POST /auth/google', async () => {
        const capturedRequests = [];
        axios.defaults.adapter = async (config) => {
            capturedRequests.push({
                url: config.url,
                method: config.method,
                authorization:
                    config.headers?.Authorization ||
                    config.headers?.authorization ||
                    config.headers?.get?.('Authorization') ||
                    null
            });
            return {
                data: config.url.endsWith('/auth/google')
                    ? { token: 'new-jwt', user: { sub: 'u1', name: 'Alice' } }
                    : [],
                status: 200,
                statusText: 'OK',
                headers: {},
                config
            };
        };

        setAuthToken('memory-jwt-secret-value');

        await getUsers();
        await loginWithGoogle('google-credential-string');

        expect(capturedRequests).toHaveLength(2);
        expect(capturedRequests[0].authorization).toBe('Bearer memory-jwt-secret-value');
        expect(capturedRequests[1].url).toMatch(/\/auth\/google$/);
        expect(capturedRequests[1].authorization).toBeNull();
    });

    test('clears memory token and notifies unauthorized handler once on HTTP 401 without infinite retry, and preserves session on 403', async () => {
        const unauthorizedSpy = jest.fn();
        setUnauthorizedHandler(unauthorizedSpy);
        const logs = [];
        console.log = (...args) => logs.push(args.join(' '));

        let callCount = 0;
        axios.defaults.adapter = async (config) => {
            callCount += 1;
            const status = config.url.includes('/user/status') ? 403 : 401;
            const axiosErr = new Error(`Request failed with status code ${status}`);
            axiosErr.config = config;
            axiosErr.response = {
                status,
                statusText: status === 401 ? 'Unauthorized' : 'Forbidden',
                data: {
                    message: status === 401 ? 'Authentication token has expired.' : 'Forbidden action.'
                },
                headers: {},
                config
            };
            throw axiosErr;
        };

        setAuthToken('secret-jwt-do-not-log');

        // 403 must NOT log out or clear token.
        await expect(updateUserStatus({ sub: 'u1', about: 'Hi' })).rejects.toMatchObject({
            status: 403,
            message: 'Forbidden action.'
        });
        expect(unauthorizedSpy).not.toHaveBeenCalled();
        expect(getAuthToken()).toBe('secret-jwt-do-not-log');
        expect(callCount).toBe(1);

        // 401 on POST /auth/google must NOT be treated as application session expiration.
        await expect(loginWithGoogle('bad-google-cred')).rejects.toMatchObject({
            status: 401
        });
        expect(unauthorizedSpy).not.toHaveBeenCalled();
        expect(getAuthToken()).toBe('secret-jwt-do-not-log');

        // 401 on authenticated API endpoint clears token and triggers unauthorized handler once without retry.
        await expect(getUsers()).rejects.toMatchObject({
            status: 401,
            message: 'Authentication token has expired.'
        });
        expect(unauthorizedSpy).toHaveBeenCalledTimes(1);
        expect(getAuthToken()).toBeNull();
        expect(callCount).toBe(3);
        expect(logs.join('\n')).not.toContain('secret-jwt-do-not-log');
    });
});
