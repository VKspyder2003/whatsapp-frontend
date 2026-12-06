export const TYPING_INACTIVITY_DEBOUNCE_MS = 1800;
export const TYPING_HEARTBEAT_INTERVAL_MS = 2500;

export const applyTypingUpdate = (prevStates = {}, update, currentUserSub = null) => {
    if (!update || typeof update !== 'object') {
        return prevStates;
    }

    const conversationId = typeof update.conversationId === 'string'
        ? update.conversationId.trim()
        : '';
    const userSub = typeof update.userSub === 'string'
        ? update.userSub.trim()
        : '';

    if (!conversationId || !userSub || typeof update.isTyping !== 'boolean') {
        return prevStates;
    }

    // Never render our own typing state even if relayed unexpectedly.
    if (currentUserSub && userSub === currentUserSub) {
        return prevStates;
    }

    const existingConvMap = prevStates[conversationId] || null;

    if (update.isTyping) {
        if (existingConvMap?.[userSub]?.isTyping === true) {
            return prevStates;
        }

        return {
            ...prevStates,
            [conversationId]: {
                ...(existingConvMap || {}),
                [userSub]: {
                    conversationId,
                    userSub,
                    isTyping: true
                }
            }
        };
    }

    if (!existingConvMap || !(userSub in existingConvMap)) {
        return prevStates;
    }

    const nextConvMap = { ...existingConvMap };
    delete nextConvMap[userSub];

    const nextStates = { ...prevStates };
    if (Object.keys(nextConvMap).length === 0) {
        delete nextStates[conversationId];
    } else {
        nextStates[conversationId] = nextConvMap;
    }

    return nextStates;
};

export const clearConversationTypingState = (prevStates = {}, conversationId) => {
    if (!conversationId || !prevStates || !(conversationId in prevStates)) {
        return prevStates;
    }

    const nextStates = { ...prevStates };
    delete nextStates[conversationId];
    return nextStates;
};

export const getTypingUsersForConversation = (
    typingStates = {},
    conversationId,
    currentUserSub = null
) => {
    if (!conversationId || !typingStates || typeof typingStates !== 'object') {
        return [];
    }

    const convMap = typingStates[conversationId];
    if (!convMap || typeof convMap !== 'object') {
        return [];
    }

    return Object.values(convMap).filter(
        (entry) =>
            Boolean(entry?.isTyping) &&
            typeof entry.userSub === 'string' &&
            entry.userSub.trim() !== '' &&
            entry.userSub !== currentUserSub
    );
};
