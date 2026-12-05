import axios from 'axios';

import { getUsers, loginWithGoogle, logoutSession, refreshSession, updateUserStatus } from '../api';
import {
    clearAuthToken,
    getAuthToken,
    setAuthToken,
    setRefreshHandler,
    setUnauthorizedHandler
} from '../auth-session';

describe('Stage 0B & Part B: Axios Bearer auth, single-flight refresh retry, and 401/403 handling', () => {
    const originalAdapter = axios.defaults.adapter;
    const origLog = console.log;

    beforeEach(() => {
        clearAuthToken();
        setUnauthorizedHandler(null);
        setRefreshHandler(null);
    });

    afterEach(() => {
        axios.defaults.adapter = originalAdapter;
        console.log = origLog;
        clearAuthToken();
        setUnauthorizedHandler(null);
        setRefreshHandler(null);
    });

    test('attaches Authorization Bearer header to authenticated requests while omitting it and sending credentials on auth endpoints', async () => {
        const capturedRequests = [];
        axios.defaults.adapter = async (config) => {
            capturedRequests.push({
                url: config.url,
                method: config.method,
                withCredentials: Boolean(config.withCredentials),
                csrfHeader: config.headers?.['X-Requested-With'] || config.headers?.get?.('X-Requested-With') || null,
                authorization:
                    config.headers?.Authorization ||
                    config.headers?.authorization ||
                    config.headers?.get?.('Authorization') ||
                    null
            });
            return {
                data: config.url.endsWith('/auth/google') || config.url.endsWith('/auth/refresh')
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
        await refreshSession();
        await logoutSession();

        expect(capturedRequests).toHaveLength(4);
        expect(capturedRequests[0].authorization).toBe('Bearer memory-jwt-secret-value');
        expect(capturedRequests[1].url).toMatch(/\/auth\/google$/);
        expect(capturedRequests[1].authorization).toBeNull();
        expect(capturedRequests[1].withCredentials).toBe(true);
        expect(capturedRequests[2].url).toMatch(/\/auth\/refresh$/);
        expect(capturedRequests[2].authorization).toBeNull();
        expect(capturedRequests[2].withCredentials).toBe(true);
        expect(capturedRequests[2].csrfHeader).toBe('XMLHttpRequest');
        expect(capturedRequests[3].url).toMatch(/\/auth\/logout$/);
        expect(capturedRequests[3].authorization).toBeNull();
        expect(capturedRequests[3].withCredentials).toBe(true);
        expect(capturedRequests[3].csrfHeader).toBe('XMLHttpRequest');
    });

    test('uses single-flight refresh on concurrent 401 responses and retries once without looping if refresh fails', async () => {
        let refreshCalls = 0;
        const unauthorizedSpy = jest.fn();
        setUnauthorizedHandler(unauthorizedSpy);
        setRefreshHandler(async () => {
            refreshCalls += 1;
            setAuthToken('fresh-rotated-jwt');
            return { token: 'fresh-rotated-jwt', user: { sub: 'u1', name: 'Alice' } };
        });

        let userApiCalls = 0;
        axios.defaults.adapter = async (config) => {
            userApiCalls += 1;
            const auth = config.headers?.Authorization || config.headers?.get?.('Authorization');
            if (auth !== 'Bearer fresh-rotated-jwt') {
                const err = new Error('Expired');
                err.config = config;
                err.response = { status: 401, statusText: 'Unauthorized', data: { message: 'Expired' }, headers: {}, config };
                throw err;
            }
            return { data: [{ sub: 'u1', name: 'Alice' }], status: 200, statusText: 'OK', headers: {}, config };
        };

        setAuthToken('stale-jwt');
        const [r1, r2] = await Promise.all([getUsers(), getUsers()]);
        expect(r1).toHaveLength(1);
        expect(r2).toHaveLength(1);
        expect(refreshCalls).toBe(1);
        expect(userApiCalls).toBe(4);
        expect(unauthorizedSpy).not.toHaveBeenCalled();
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
