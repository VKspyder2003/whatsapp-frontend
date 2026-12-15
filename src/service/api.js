import axios from 'axios'
import { configureAxiosAuth } from './auth-session';

configureAxiosAuth(axios);

const url = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000'

const getSafeLogMessage = (error) => (
    error?.response?.data?.message ||
    error?.message ||
    'Request failed.'
);

const getApiError = (error, fallbackMessage) => {
    const apiError = new Error(fallbackMessage)

    if (error.response) {
        apiError.message = error.response.data?.message || fallbackMessage
        apiError.status = error.response.status
        apiError.detail = error.response.statusText || 'The server returned an error response.'
        return apiError
    }

    if (error.request) {
        apiError.message = 'Unable to reach the server.'
        apiError.detail = 'Please check your internet connection or try again in a moment.'
        apiError.code = error.code
        apiError.isNetworkError = true
        apiError.isTimeout = error.code === 'ECONNABORTED' || /timeout/i.test(error.message || '')
        return apiError
    }

    apiError.detail = error.message
    apiError.code = error.code
    return apiError
}

export const checkBackendHealth = async ({ signal, timeoutMs = 8000 } = {}) => {
    try {
        const response = await axios.get(`${url}/health`, {
            timeout: timeoutMs,
            signal,
            withCredentials: false
        });
        return response.data;
    } catch (error) {
        const apiError = getApiError(error, 'Backend health check failed.');
        apiError.code = apiError.code || error?.code;
        apiError.isTimeout = Boolean(apiError.isTimeout || error?.code === 'ECONNABORTED' || /timeout/i.test(error?.message || ''));
        apiError.isNetworkError = Boolean(apiError.isNetworkError || (!error?.response && error?.request));
        throw apiError;
    }
}

export const loginWithGoogle = async (credential) => {
    try {
        const response = await axios.post(
            `${url}/auth/google`,
            { credential },
            { withCredentials: true }
        );
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Unable to sign in with Google.');
    }
}

export const refreshSession = async () => {
    try {
        const response = await axios.post(
            `${url}/auth/refresh`,
            {},
            {
                withCredentials: true,
                timeout: 12000,
                headers: {
                    'X-Requested-With': 'XMLHttpRequest'
                }
            }
        );
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Unable to restore authentication session.');
    }
}

export const logoutSession = async () => {
    try {
        const response = await axios.post(
            `${url}/auth/logout`,
            {},
            {
                withCredentials: true,
                headers: {
                    'X-Requested-With': 'XMLHttpRequest'
                }
            }
        );
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Unable to sign out.');
    }
}

export const getUsers = async () => {
    try {
        let response = await axios.get(`${url}/users`);
        return response.data
    } catch (error) {
        throw getApiError(error, 'Failed to load users.')
    }
}

export const updateUserStatus = async (data) => {
    try {
        let response = await axios.patch(`${url}/user/status`, data);
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Failed to update status message.')
    }
}

export const setConversation = async (data) => {
    try {
        let response = await axios.post(`${url}/conversation/add`, data);
        return response.data;
    } catch (error) {
        console.log('Error while calling setConversation API:', getSafeLogMessage(error));
    }
}

export const getConversation = async (data) => {
    try {
        let response = await axios.post(`${url}/conversation/get`, data);
        return response.data;
    } catch (error) {
        console.log('Error while calling getConversation API:', getSafeLogMessage(error));
    }
}

export const getUserConversations = async (userId) => {
    try {
        let response = await axios.get(`${url}/conversations/${userId}`);
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Failed to load conversations.')
    }
}

export const newMessage = async (data) => {
    try {
        return await axios.post(`${url}/message/add`, data);
    } catch (error) {
        throw getApiError(error, 'Failed to send message.')
    }
}

export const getMessages = async (id) => {
    try {
        let response = await axios.get(`${url}/message/get/${id}`);
        return response.data;
    } catch (error) {
        console.log('Error while calling getMessage API:', getSafeLogMessage(error));
    }
}

export const markMessagesRead = async (data) => {
    try {
        return await axios.patch(`${url}/message/read`, data);
    } catch (error) {
        throw getApiError(error, 'Failed to mark messages as read.');
    }
}

export const uploadFile = async (data) => {
    try {
        return await axios.post(`${url}/file/upload`, data);
    } catch (error) {
        throw getApiError(error, 'Failed to upload file.');
    }
}

export const clearConversation = async (conversationId) => {
    if (!conversationId) {
        throw new Error('Conversation id is required.');
    }

    try {
        const response = await axios.post(`${url}/conversation/clear/${conversationId}`);
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Failed to clear chat history.');
    }
}

export const deleteMessageForMe = async (messageId) => {
    if (!messageId) {
        throw new Error('Message id is required.');
    }

    try {
        const response = await axios.patch(`${url}/message/${messageId}/delete-for-me`);
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Failed to delete message for me.');
    }
}

export const deleteMessageForEveryone = async (messageId) => {
    if (!messageId) {
        throw new Error('Message id is required.');
    }

    try {
        const response = await axios.patch(`${url}/message/${messageId}/delete-for-everyone`);
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Failed to delete message for everyone.');
    }
}
