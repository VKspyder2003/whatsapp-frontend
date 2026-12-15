import { checkBackendHealth } from './api';

export const READINESS_STATES = {
    CHECKING: 'checking',
    WAKING: 'waking',
    READY: 'ready',
    UNAVAILABLE: 'unavailable'
};

const COLD_START_HTTP_STATUSES = new Set([502, 503, 504]);

export const isTransientColdStartError = (error) => {
    if (!error) {
        return false;
    }

    const status = error?.status ?? error?.response?.status;
    if (typeof status === 'number') {
        return COLD_START_HTTP_STATUSES.has(status);
    }

    if (error?.isNetworkError || error?.isTimeout || error?.request) {
        return true;
    }

    const code = typeof error?.code === 'string' ? error.code.toUpperCase() : '';
    if (code === 'ECONNABORTED' || code === 'ERR_NETWORK' || code === 'ETIMEDOUT' || code === 'ECONNRESET') {
        return true;
    }

    const message = typeof error?.message === 'string' ? error.message.toLowerCase() : '';
    return (
        message.includes('unable to reach the server') ||
        message.includes('network error') ||
        message.includes('timeout') ||
        message.includes('failed to fetch')
    );
};

export const computeBackoffDelayMs = (
    retryIndex,
    {
        baseDelayMs = 2000,
        maxDelayMs = 15000,
        jitterRatio = 0.25,
        random = Math.random
    } = {}
) => {
    const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, Math.max(0, retryIndex)));
    const boundedRandom = Math.min(1, Math.max(0, typeof random === 'function' ? random() : 0.5));
    const multiplier = (1 - jitterRatio) + boundedRandom * (2 * jitterRatio);
    return Math.max(100, Math.round(expDelay * multiplier));
};

export const createBackendReadinessManager = ({
    checkHealth = checkBackendHealth,
    maxAutoRetries = 6,
    attemptTimeoutMs = 8000,
    baseDelayMs = 2000,
    maxDelayMs = 15000,
    jitterRatio = 0.25,
    random = Math.random
} = {}) => {
    let status = typeof checkHealth === 'function' ? READINESS_STATES.CHECKING : READINESS_STATES.READY;
    let attempt = 0;
    let lastError = '';
    let runId = 0;
    let pendingTimer = null;
    let activeAbortController = null;
    let inFlightPromise = null;
    let disposed = false;

    const listeners = new Set();

    const getSnapshot = () => ({
        status,
        attempt,
        maxAttempts: maxAutoRetries + 1,
        lastError,
        isChecking: status === READINESS_STATES.CHECKING,
        isWaking: status === READINESS_STATES.WAKING,
        isReady: status === READINESS_STATES.READY,
        isUnavailable: status === READINESS_STATES.UNAVAILABLE
    });

    const notify = () => {
        const snapshot = getSnapshot();
        listeners.forEach((listener) => {
            try {
                listener(snapshot);
            } catch (_error) {
                // Keep subscriber notifications isolated.
            }
        });
    };

    const clearPendingWait = () => {
        if (pendingTimer) {
            clearTimeout(pendingTimer);
            pendingTimer = null;
        }
        if (activeAbortController) {
            try {
                activeAbortController.abort();
            } catch (_error) {
                // Ignore abort errors on cleanup.
            }
            activeAbortController = null;
        }
    };

    const waitWithCancellation = (delayMs, expectedRunId) =>
        new Promise((resolve) => {
            pendingTimer = setTimeout(() => {
                pendingTimer = null;
                resolve(!disposed && runId === expectedRunId);
            }, delayMs);
        });

    const start = ({ force = false } = {}) => {
        if (disposed) {
            return Promise.resolve(getSnapshot());
        }

        if (typeof checkHealth !== 'function') {
            status = READINESS_STATES.READY;
            lastError = '';
            notify();
            return Promise.resolve(getSnapshot());
        }

        if (status === READINESS_STATES.READY && !force) {
            return Promise.resolve(getSnapshot());
        }

        if (inFlightPromise && !force) {
            return inFlightPromise;
        }

        clearPendingWait();
        runId += 1;
        const currentRunId = runId;

        status = READINESS_STATES.CHECKING;
        attempt = 0;
        lastError = '';
        notify();

        const runCycle = async () => {
            try {
                for (let retryIndex = 0; retryIndex <= maxAutoRetries; retryIndex += 1) {
                    if (disposed || runId !== currentRunId) {
                        return getSnapshot();
                    }

                    attempt = retryIndex + 1;
                    if (retryIndex > 0) {
                        status = READINESS_STATES.WAKING;
                        notify();
                    }

                    const controller = typeof AbortController === 'function' ? new AbortController() : null;
                    activeAbortController = controller;

                    try {
                        await checkHealth({
                            signal: controller?.signal,
                            timeoutMs: attemptTimeoutMs
                        });

                        if (disposed || runId !== currentRunId) {
                            return getSnapshot();
                        }

                        activeAbortController = null;
                        status = READINESS_STATES.READY;
                        lastError = '';
                        notify();
                        return getSnapshot();
                    } catch (error) {
                        activeAbortController = null;
                        if (disposed || runId !== currentRunId) {
                            return getSnapshot();
                        }

                        const transient = isTransientColdStartError(error);
                        lastError = error?.message || 'Unable to reach the server.';

                        const hasRemainingRetries = retryIndex < maxAutoRetries;
                        if (!transient || !hasRemainingRetries) {
                            status = READINESS_STATES.UNAVAILABLE;
                            notify();
                            return getSnapshot();
                        }

                        status = READINESS_STATES.WAKING;
                        notify();

                        const delayMs = computeBackoffDelayMs(retryIndex, {
                            baseDelayMs,
                            maxDelayMs,
                            jitterRatio,
                            random
                        });

                        const shouldContinue = await waitWithCancellation(delayMs, currentRunId);
                        if (!shouldContinue) {
                            return getSnapshot();
                        }
                    }
                }

                if (!disposed && runId === currentRunId) {
                    status = READINESS_STATES.UNAVAILABLE;
                    notify();
                }
                return getSnapshot();
            } finally {
                if (runId === currentRunId) {
                    inFlightPromise = null;
                }
            }
        };

        inFlightPromise = runCycle();
        return inFlightPromise;
    };

    const retry = () => start({ force: true });

    const reportTransientFailure = () => {
        if (disposed || typeof checkHealth !== 'function') {
            return Promise.resolve(getSnapshot());
        }
        if (inFlightPromise || status === READINESS_STATES.CHECKING || status === READINESS_STATES.WAKING) {
            return inFlightPromise || Promise.resolve(getSnapshot());
        }
        if (status === READINESS_STATES.UNAVAILABLE) {
            return Promise.resolve(getSnapshot());
        }
        return start({ force: true });
    };

    const subscribe = (listener) => {
        if (typeof listener !== 'function') {
            return () => {};
        }
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };

    const resetForTests = ({ nextCheckHealth = checkHealth } = {}) => {
        clearPendingWait();
        runId += 1;
        inFlightPromise = null;
        disposed = false;
        status = typeof nextCheckHealth === 'function' ? READINESS_STATES.CHECKING : READINESS_STATES.READY;
        attempt = 0;
        lastError = '';
        notify();
    };

    const dispose = () => {
        disposed = true;
        runId += 1;
        inFlightPromise = null;
        clearPendingWait();
    };

    return {
        getSnapshot,
        subscribe,
        start,
        retry,
        reportTransientFailure,
        dispose,
        resetForTests
    };
};

export const backendReadinessManager = createBackendReadinessManager();
