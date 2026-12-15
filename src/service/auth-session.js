export const LEGACY_ACCOUNT_STORAGE_KEY = 'whatsapp-clone-account';
export const REFRESH_LOCK_NAME = 'whatsapp-clone-auth-refresh';

let inMemoryAuthToken = null;
let unauthorizedHandler = null;
let refreshHandler = null;
let inFlightRefreshPromise = null;
let isHandlingUnauthorized = false;
const configuredAxiosInstances = new WeakSet();

export const getAuthToken = () => inMemoryAuthToken;

export const setAuthToken = (token) => {
    inMemoryAuthToken = typeof token === 'string' && token.trim() ? token.trim() : null;
    return inMemoryAuthToken;
};

export const clearAuthToken = () => {
    inMemoryAuthToken = null;
};

export const getAuthorizationHeaders = () => (
    inMemoryAuthToken ? { Authorization: `Bearer ${inMemoryAuthToken}` } : {}
);

export const setUnauthorizedHandler = (handler) => {
    unauthorizedHandler = typeof handler === 'function' ? handler : null;
    return () => {
        if (unauthorizedHandler === handler) {
            unauthorizedHandler = null;
        }
    };
};

export const setRefreshHandler = (handler) => {
    refreshHandler = typeof handler === 'function' ? handler : null;
    return () => {
        if (refreshHandler === handler) {
            refreshHandler = null;
        }
    };
};

export const parseTokenExpiryMs = (token, explicitExpiresAt) => {
    if (explicitExpiresAt !== undefined && explicitExpiresAt !== null) {
        const parsedExplicit = typeof explicitExpiresAt === 'number'
            ? explicitExpiresAt
            : new Date(explicitExpiresAt).getTime();
        if (Number.isFinite(parsedExplicit) && parsedExplicit > 0) {
            return parsedExplicit;
        }
    }

    if (typeof token !== 'string' || !token.trim()) {
        return null;
    }

    try {
        const parts = token.split('.');
        if (parts.length < 2) {
            return null;
        }
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
        if (typeof atob !== 'function') {
            return null;
        }
        const payload = JSON.parse(atob(padded));
        return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
    } catch (_error) {
        return null;
    }
};

const runWithCrossTabRefreshLock = async (workFn) => {
    if (
        typeof navigator !== 'undefined' &&
        navigator.locks &&
        typeof navigator.locks.request === 'function'
    ) {
        return navigator.locks.request(REFRESH_LOCK_NAME, () => workFn());
    }
    return workFn();
};

export const performSingleFlightRefresh = () => {
    if (typeof refreshHandler !== 'function') {
        return Promise.resolve(null);
    }

    if (inFlightRefreshPromise) {
        return inFlightRefreshPromise;
    }

    const activeHandler = refreshHandler;
    inFlightRefreshPromise = (async () => {
        try {
            return await runWithCrossTabRefreshLock(() => activeHandler());
        } finally {
            inFlightRefreshPromise = null;
        }
    })();

    return inFlightRefreshPromise;
};

export const handleUnauthorized = () => {
    clearAuthToken();

    if (typeof unauthorizedHandler !== 'function' || isHandlingUnauthorized) {
        return;
    }

    isHandlingUnauthorized = true;
    try {
        unauthorizedHandler();
    } finally {
        isHandlingUnauthorized = false;
    }
};

const extractNormalizedPathname = (requestUrl) => {
    if (typeof requestUrl !== 'string' || !requestUrl.trim()) {
        return '';
    }

    try {
        const parsed = new URL(requestUrl, 'http://localhost');
        return parsed.pathname.replace(/\/+$/, '');
    } catch (_error) {
        return requestUrl.split('?')[0].split('#')[0].replace(/\/+$/, '');
    }
};

export const isGoogleAuthEndpoint = (requestUrl) => {
    const normalizedPath = extractNormalizedPathname(requestUrl);
    return normalizedPath === '/auth/google' || normalizedPath.endsWith('/auth/google');
};

export const isHealthEndpoint = (requestUrl) => {
    const normalizedPath = extractNormalizedPathname(requestUrl);
    return normalizedPath === '/health' || normalizedPath.endsWith('/health');
};

export const isAuthEndpoint = (requestUrl) => {
    const normalizedPath = extractNormalizedPathname(requestUrl);
    return (
        normalizedPath === '/auth/google' ||
        normalizedPath.endsWith('/auth/google') ||
        normalizedPath === '/auth/refresh' ||
        normalizedPath.endsWith('/auth/refresh') ||
        normalizedPath === '/auth/logout' ||
        normalizedPath.endsWith('/auth/logout')
    );
};

export const retireLegacyPersistedAccount = () => {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.removeItem(LEGACY_ACCOUNT_STORAGE_KEY);
        }
    } catch (_error) {
        // Ignore storage errors in restricted browser environments.
    }
};

const removeAuthorizationHeader = (headers) => {
    if (!headers || typeof headers !== 'object') {
        return;
    }
    if (typeof headers.delete === 'function') {
        headers.delete('Authorization');
        headers.delete('authorization');
    }
    delete headers.Authorization;
    delete headers.authorization;
    if (headers.common && typeof headers.common === 'object') {
        delete headers.common.Authorization;
        delete headers.common.authorization;
    }
};

const setAuthorizationHeader = (headers, token) => {
    if (!headers || typeof headers !== 'object' || !token) {
        return;
    }
    if (typeof headers.set === 'function') {
        headers.set('Authorization', `Bearer ${token}`);
        return;
    }
    headers.Authorization = `Bearer ${token}`;
};

export const configureAxiosAuth = (axiosInstance) => {
    if (
        !axiosInstance ||
        typeof axiosInstance.interceptors?.request?.use !== 'function' ||
        typeof axiosInstance.interceptors?.response?.use !== 'function'
    ) {
        return false;
    }

    if (configuredAxiosInstances.has(axiosInstance)) {
        return true;
    }

    axiosInstance.interceptors.request.use(
        (config) => {
            const nextConfig = config || {};
            nextConfig.headers = nextConfig.headers || {};

            if (isAuthEndpoint(nextConfig.url) || isHealthEndpoint(nextConfig.url)) {
                removeAuthorizationHeader(nextConfig.headers);
                return nextConfig;
            }

            const token = getAuthToken();
            if (token) {
                setAuthorizationHeader(nextConfig.headers, token);
            } else {
                removeAuthorizationHeader(nextConfig.headers);
            }

            return nextConfig;
        },
        (error) => Promise.reject(error)
    );

    axiosInstance.interceptors.response.use(
        (response) => response,
        async (error) => {
            const status = error?.response?.status;
            const originalConfig = error?.config || {};
            const requestUrl = originalConfig.url || '';

            if (status === 401 && !isAuthEndpoint(requestUrl) && !isHealthEndpoint(requestUrl)) {
                if (typeof refreshHandler === 'function' && !originalConfig._authRetry) {
                    originalConfig._authRetry = true;
                    const refreshed = await performSingleFlightRefresh();
                    if (refreshed?.token) {
                        originalConfig.headers = originalConfig.headers || {};
                        setAuthorizationHeader(originalConfig.headers, refreshed.token);
                        return axiosInstance(originalConfig);
                    }
                }

                handleUnauthorized();
            }

            return Promise.reject(error);
        }
    );

    configuredAxiosInstances.add(axiosInstance);
    return true;
};
