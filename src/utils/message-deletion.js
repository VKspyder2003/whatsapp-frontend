export const DELETED_FOR_ME_TEXT = 'You deleted this message';
export const DELETED_FOR_EVERYONE_SENDER_TEXT = 'You deleted this message';
export const DELETED_FOR_EVERYONE_RECIPIENT_TEXT = 'This message was deleted';

export const isIncognitoMessage = (message, { isIncognito = false } = {}) => {
    if (isIncognito || message?.isIncognito) {
        return true;
    }
    const id = message?._id;
    return typeof id === 'string' && id.startsWith('local-');
};

export const isMessageDeletedForMe = (message, currentUserSub) => {
    if (!message || !currentUserSub || !Array.isArray(message.deletedFor)) {
        return false;
    }
    return message.deletedFor.includes(currentUserSub);
};

export const isMessageDeletedForEveryone = (message) => Boolean(message?.isDeletedForEveryone);

export const isMessageDeleted = (message, currentUserSub) => (
    isMessageDeletedForEveryone(message) || isMessageDeletedForMe(message, currentUserSub)
);

export const getDeletedMessageLabel = (message, currentUserSub) => {
    if (!message) {
        return '';
    }

    if (isMessageDeletedForMe(message, currentUserSub)) {
        return DELETED_FOR_ME_TEXT;
    }

    if (isMessageDeletedForEveryone(message)) {
        const deletedBy = message.deletedBy || message.senderId;
        if (currentUserSub && deletedBy === currentUserSub) {
            return DELETED_FOR_EVERYONE_SENDER_TEXT;
        }
        return DELETED_FOR_EVERYONE_RECIPIENT_TEXT;
    }

    return '';
};

export const getMessageDeletionActions = (message, currentUserSub, options = {}) => {
    if (!message || !currentUserSub || !message._id) {
        return [];
    }

    if (isIncognitoMessage(message, options)) {
        return [];
    }

    if (isMessageDeleted(message, currentUserSub)) {
        return [];
    }

    const actions = [
        {
            key: 'deleteForMe',
            label: 'Delete for me'
        }
    ];

    // Delete for everyone is allowed for all messages sent by the current user with no age/time limit.
    if (message.senderId === currentUserSub) {
        actions.push({
            key: 'deleteForEveryone',
            label: 'Delete for everyone'
        });
    }

    return actions;
};

export const applyDeleteForMeToMessage = (message, currentUserSub) => {
    if (!message || !currentUserSub || isIncognitoMessage(message)) {
        return message;
    }

    const existingDeletedFor = Array.isArray(message.deletedFor) ? message.deletedFor : [];
    const nextDeletedFor = existingDeletedFor.includes(currentUserSub)
        ? existingDeletedFor
        : [...existingDeletedFor, currentUserSub];

    const sanitized = {
        _id: message._id,
        conversationId: message.conversationId,
        senderId: message.senderId,
        receiverId: message.receiverId,
        createdAt: message.createdAt,
        deletedFor: nextDeletedFor,
        type: 'text',
        text: ''
    };

    if (isMessageDeletedForEveryone(message)) {
        sanitized.isDeletedForEveryone = true;
        if (message.deletedAt) sanitized.deletedAt = message.deletedAt;
        if (message.deletedBy) sanitized.deletedBy = message.deletedBy;
    }

    return sanitized;
};

export const applyDeleteForEveryoneToMessage = (
    message,
    currentUserSub,
    deletedAt = new Date().toISOString()
) => {
    if (!message || !currentUserSub || message.senderId !== currentUserSub || isIncognitoMessage(message)) {
        return message;
    }

    const sanitized = {
        _id: message._id,
        conversationId: message.conversationId,
        senderId: message.senderId,
        receiverId: message.receiverId,
        createdAt: message.createdAt,
        isDeletedForEveryone: true,
        deletedAt: message.deletedAt || deletedAt,
        deletedBy: message.deletedBy || currentUserSub,
        type: 'text',
        text: ''
    };

    if (Array.isArray(message.deletedFor) && message.deletedFor.length > 0) {
        sanitized.deletedFor = [...message.deletedFor];
    }

    return sanitized;
};

export const applyServerDeletedMessage = (originalMessage, serverMessage) => {
    if (!serverMessage) {
        return originalMessage;
    }

    const sanitized = {
        _id: serverMessage._id || originalMessage?._id,
        conversationId: serverMessage.conversationId || originalMessage?.conversationId,
        senderId: serverMessage.senderId || originalMessage?.senderId,
        receiverId: serverMessage.receiverId || originalMessage?.receiverId,
        createdAt: serverMessage?.createdAt || originalMessage?.createdAt,
        ...(serverMessage.updatedAt ? { updatedAt: serverMessage.updatedAt } : {}),
        type: serverMessage.type || 'text',
        text: typeof serverMessage.text === 'string' ? serverMessage.text : '',
        deletedFor: Array.isArray(serverMessage.deletedFor) ? [...serverMessage.deletedFor] : [],
        isDeletedForEveryone: Boolean(serverMessage.isDeletedForEveryone),
        deletedAt: serverMessage.deletedAt || null,
        deletedBy: serverMessage.deletedBy || null
    };

    if (!sanitized.isDeletedForEveryone && sanitized.deletedFor.length === 0 && serverMessage.attachment) {
        sanitized.attachment = { ...serverMessage.attachment };
    }

    return sanitized;
};

export const applyDeletionEventToMessages = (messages = [], deletionEvent, currentUserSub) => {
    if (!Array.isArray(messages) || !deletionEvent || !currentUserSub) {
        return messages;
    }

    const targetId = deletionEvent.messageId || deletionEvent._id;
    if (!targetId) {
        return messages;
    }

    const isForEveryone =
        deletionEvent.isDeletedForEveryone === true ||
        deletionEvent.mode === 'deleteForEveryone';
    const isForMe =
        !isForEveryone &&
        Array.isArray(deletionEvent.deletedFor) &&
        deletionEvent.deletedFor.includes(currentUserSub);

    if (!isForEveryone && !isForMe) {
        return messages;
    }

    let changed = false;
    const nextMessages = messages.map((msg) => {
        if (String(msg?._id) !== String(targetId)) {
            return msg;
        }

        if (isForEveryone) {
            if (msg.isDeletedForEveryone && msg.text === '' && !msg.attachment) {
                return msg;
            }
            changed = true;
            return applyDeleteForEveryoneToMessage(
                { ...msg, senderId: msg.senderId || deletionEvent.deletedBy },
                msg.senderId || deletionEvent.deletedBy || currentUserSub,
                deletionEvent.deletedAt || new Date().toISOString()
            );
        }

        if (isMessageDeletedForMe(msg, currentUserSub) && msg.text === '' && !msg.attachment) {
            return msg;
        }
        changed = true;
        return applyDeleteForMeToMessage(msg, currentUserSub);
    });

    return changed ? nextMessages : messages;
};
