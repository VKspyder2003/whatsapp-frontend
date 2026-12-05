export const LEGACY_ACCOUNT_STORAGE_KEY = 'whatsapp-clone-account';

let inMemoryAuthToken = null;
let unauthorizedHandler = null;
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

export const isGoogleAuthEndpoint = (requestUrl) => {
    if (typeof requestUrl !== 'string' || !requestUrl.trim()) {
        return false;
    }

    try {
        const parsed = new URL(requestUrl, 'http://localhost');
        const normalizedPath = parsed.pathname.replace(/\/+$/, '');
        return normalizedPath === '/auth/google' || normalizedPath.endsWith('/auth/google');
    } catch (_error) {
        const cleanPath = requestUrl.split('?')[0].split('#')[0].replace(/\/+$/, '');
        return cleanPath === '/auth/google' || cleanPath.endsWith('/auth/google');
    }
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

            if (isGoogleAuthEndpoint(nextConfig.url)) {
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
        (error) => {
            const status = error?.response?.status;
            const requestUrl = error?.config?.url || '';

            if (status === 401 && !isGoogleAuthEndpoint(requestUrl)) {
                handleUnauthorized();
            }

            return Promise.reject(error);
        }
    );

    configuredAxiosInstances.add(axiosInstance);
    return true;
};
