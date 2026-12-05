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
        return apiError
    }

    apiError.detail = error.message
    return apiError
}

export const loginWithGoogle = async (credential) => {
    try {
        const response = await axios.post(`${url}/auth/google`, { credential });
        return response.data;
    } catch (error) {
        throw getApiError(error, 'Unable to sign in with Google.');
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

export const clearConversation = async(conversationId, data) => {
    try {
        return await axios.post(`${url}/conversation/clear/${conversationId}`, data);
    } catch (error) {
        console.log('Error while clearConversation API:', getSafeLogMessage(error));
    }
}

export const deleteMessageForMe = async (messageId, { persistRemotely = false } = {}) => {
    if (!messageId) {
        throw new Error('Message id is required.');
    }

    // Backend message-deletion APIs are deferred; unless explicitly enabled,
    // keep deletion isolated as provisional client-side preview state.
    if (!persistRemotely && process.env.REACT_APP_ENABLE_MESSAGE_DELETE_API !== 'true') {
        return {
            persisted: false,
            provisional: true,
            mode: 'deleteForMe',
            messageId
        };
    }

    try {
        const response = await axios.patch(`${url}/message/${messageId}/delete-for-me`);
        return {
            persisted: true,
            provisional: false,
            mode: 'deleteForMe',
            messageId,
            data: response.data
        };
    } catch (error) {
        throw getApiError(error, 'Failed to delete message for me.');
    }
}

export const deleteMessageForEveryone = async (messageId, { persistRemotely = false } = {}) => {
    if (!messageId) {
        throw new Error('Message id is required.');
    }

    // Backend message-deletion APIs are deferred; unless explicitly enabled,
    // keep deletion isolated as provisional client-side preview state.
    if (!persistRemotely && process.env.REACT_APP_ENABLE_MESSAGE_DELETE_API !== 'true') {
        return {
            persisted: false,
            provisional: true,
            mode: 'deleteForEveryone',
            messageId
        };
    }

    try {
        const response = await axios.patch(`${url}/message/${messageId}/delete-for-everyone`);
        return {
            persisted: true,
            provisional: false,
            mode: 'deleteForEveryone',
            messageId,
            data: response.data
        };
    } catch (error) {
        throw getApiError(error, 'Failed to delete message for everyone.');
    }
}
