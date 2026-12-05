import { isMessageDeletedForMe } from './message-deletion';

const getSummaryTimestamp = (summary) => {
    const raw = summary?.updatedAt || summary?.lastMessage?.createdAt || 0;
    const timestamp = new Date(raw).getTime();
    return Number.isNaN(timestamp) ? 0 : timestamp;
};

export const sortConversationSummaries = (summaries = []) => {
    return [...summaries].sort((a, b) => getSummaryTimestamp(b) - getSummaryTimestamp(a));
};

const isDuplicateMessageForSummary = (summary, message) => {
    if (!summary?.lastMessage || !message) {
        return false;
    }

    if (message._id && summary.lastMessage._id) {
        return summary.lastMessage._id === message._id;
    }

    return (
        summary.lastMessage.text === message.text &&
        summary.lastMessage.createdAt === message.createdAt &&
        summary.lastMessage.senderId === message.senderId
    );
};

export const updateConversationUnreadCount = (
    prevSummaries = [],
    { conversationId = null, partnerSub = null, unreadCount = 0 } = {}
) => {
    if (!conversationId && !partnerSub) {
        return prevSummaries;
    }

    let changed = false;
    const nextSummaries = prevSummaries.map((summary) => {
        const matchesConversationId =
            Boolean(conversationId) && summary.conversation?._id === conversationId;
        const matchesPartner =
            Boolean(partnerSub) && summary.user?.sub === partnerSub;

        if (!matchesConversationId && !matchesPartner) {
            return summary;
        }

        const nextConversation =
            !summary.conversation?._id && conversationId && partnerSub
                ? { ...summary.conversation, _id: conversationId }
                : summary.conversation;

        if (summary.unreadCount === unreadCount && nextConversation === summary.conversation) {
            return summary;
        }

        changed = true;
        return {
            ...summary,
            conversation: nextConversation,
            unreadCount
        };
    });

    return changed ? nextSummaries : prevSummaries;
};

export const upsertConversationSummary = (
    prevSummaries = [],
    { message, accountSub, partnerUser = null, activePersonSub = null } = {}
) => {
    if (!message || message.isIncognito || !accountSub) {
        return prevSummaries;
    }

    const isParticipant = message.senderId === accountSub || message.receiverId === accountSub;
    if (!isParticipant) {
        return prevSummaries;
    }

    const isSentByMe = message.senderId === accountSub;
    const otherUserSub = isSentByMe ? message.receiverId : message.senderId;
    if (!otherUserSub) {
        return prevSummaries;
    }

    const isActiveConversation = Boolean(activePersonSub && activePersonSub === otherUserSub);

    const existingIndex = prevSummaries.findIndex((summary) => {
        const matchesConversationId =
            Boolean(message.conversationId) && summary.conversation?._id === message.conversationId;
        const matchesPartner = summary.user?.sub === otherUserSub;
        return matchesConversationId || matchesPartner;
    });

    const timestamp = message.createdAt || new Date().toISOString();
    const nextLastMessage = {
        ...(message._id ? { _id: message._id } : {}),
        senderId: message.senderId,
        receiverId: message.receiverId,
        conversationId: message.conversationId,
        text: message.text,
        type: message.type,
        ...(message.attachment ? { attachment: message.attachment } : {}),
        createdAt: timestamp,
    };

    if (existingIndex !== -1) {
        const existingSummary = prevSummaries[existingIndex];
        if (isDuplicateMessageForSummary(existingSummary, nextLastMessage)) {
            return prevSummaries;
        }

        const nextUnreadCount =
            isSentByMe || isActiveConversation ? 0 : (existingSummary.unreadCount || 0) + 1;

        const updatedSummary = {
            ...existingSummary,
            conversation: existingSummary.conversation?._id
                ? existingSummary.conversation
                : message.conversationId
                    ? { _id: message.conversationId, members: [accountSub, otherUserSub] }
                    : existingSummary.conversation,
            user: existingSummary.user || partnerUser,
            lastMessage: nextLastMessage,
            updatedAt: timestamp,
            unreadCount: nextUnreadCount,
        };

        const remainingSummaries = prevSummaries.filter((_, index) => index !== existingIndex);
        return sortConversationSummaries([updatedSummary, ...remainingSummaries]);
    }

    if (!partnerUser) {
        return prevSummaries;
    }

    const newSummary = {
        conversation: message.conversationId
            ? { _id: message.conversationId, members: [accountSub, otherUserSub] }
            : undefined,
        user: partnerUser,
        lastMessage: nextLastMessage,
        unreadCount: isSentByMe || isActiveConversation ? 0 : 1,
        updatedAt: timestamp,
    };

    return sortConversationSummaries([newSummary, ...prevSummaries]);
};

const toSanitizedSummaryLastMessage = (message) => {
    if (!message) return null;

    if (message.isDeletedForEveryone || (Array.isArray(message.deletedFor) && message.deletedFor.length > 0)) {
        return {
            ...(message._id ? { _id: message._id } : {}),
            senderId: message.senderId,
            receiverId: message.receiverId,
            conversationId: message.conversationId,
            type: 'text',
            text: '',
            createdAt: message.createdAt,
            ...(message.isDeletedForEveryone ? {
                isDeletedForEveryone: true,
                deletedAt: message.deletedAt,
                deletedBy: message.deletedBy
            } : {}),
            ...(Array.isArray(message.deletedFor) ? { deletedFor: [...message.deletedFor] } : {})
        };
    }

    return {
        ...(message._id ? { _id: message._id } : {}),
        senderId: message.senderId,
        receiverId: message.receiverId,
        conversationId: message.conversationId,
        type: message.type,
        text: message.text,
        ...(message.attachment ? { attachment: message.attachment } : {}),
        createdAt: message.createdAt
    };
};

export const reconcileConversationAfterMessageDeletion = (
    prevSummaries = [],
    {
        conversationId = null,
        partnerSub = null,
        messageId = null,
        mode = null,
        deletedMessage = null,
        remainingMessages = null,
        isRollback = false,
        rollbackMessages = null,
        accountSub = null
    } = {}
) => {
    if (!accountSub || (!conversationId && !partnerSub)) {
        return prevSummaries;
    }

    let changed = false;
    const nextSummaries = prevSummaries.map((summary) => {
        const matchesConversationId =
            Boolean(conversationId) && summary.conversation?._id === conversationId;
        const matchesPartner =
            Boolean(partnerSub) && summary.user?.sub === partnerSub;

        if (!matchesConversationId && !matchesPartner) {
            return summary;
        }

        if (isRollback && Array.isArray(rollbackMessages)) {
            const visibleCandidates = rollbackMessages.filter(
                (msg) => !isMessageDeletedForMe(msg, accountSub)
            );
            const latestVisible = visibleCandidates.length > 0
                ? visibleCandidates[visibleCandidates.length - 1]
                : rollbackMessages[rollbackMessages.length - 1] || null;
            const restoredLastMessage = latestVisible ? toSanitizedSummaryLastMessage(latestVisible) : summary.lastMessage;
            if (restoredLastMessage === summary.lastMessage) {
                return summary;
            }
            changed = true;
            return {
                ...summary,
                lastMessage: restoredLastMessage
            };
        }

        const hasMessageList = Array.isArray(remainingMessages);
        const messagesList = hasMessageList ? remainingMessages : [];
        let nextLastMessage = summary.lastMessage;
        let nextUnreadCount = summary.unreadCount || 0;

        if (mode === 'deleteForMe') {
            if (hasMessageList) {
                const visibleCandidates = messagesList.filter(
                    (msg) => !isMessageDeletedForMe(msg, accountSub)
                );
                const latestVisible = visibleCandidates.length > 0
                    ? visibleCandidates[visibleCandidates.length - 1]
                    : null;

                if (latestVisible) {
                    nextLastMessage = toSanitizedSummaryLastMessage(latestVisible);
                } else if (deletedMessage && summary.lastMessage?._id === deletedMessage._id) {
                    nextLastMessage = toSanitizedSummaryLastMessage(deletedMessage);
                } else if (deletedMessage && !summary.lastMessage?._id) {
                    nextLastMessage = toSanitizedSummaryLastMessage(deletedMessage);
                }
            } else if (
                deletedMessage &&
                Array.isArray(deletedMessage.deletedFor) &&
                deletedMessage.deletedFor.includes(accountSub) &&
                (!summary.lastMessage?._id || summary.lastMessage._id === messageId)
            ) {
                nextLastMessage = toSanitizedSummaryLastMessage(deletedMessage);
            }
        } else if (mode === 'deleteForEveryone') {
            const latestInChat = messagesList.length > 0
                ? messagesList[messagesList.length - 1]
                : null;
            const targetedLatest =
                (messageId && summary.lastMessage?._id === messageId) ||
                (messageId && latestInChat?._id === messageId);

            if (targetedLatest && deletedMessage) {
                const wasAlreadyDeletedForEveryone = Boolean(summary.lastMessage?.isDeletedForEveryone);
                nextLastMessage = toSanitizedSummaryLastMessage(deletedMessage);

                if (
                    !wasAlreadyDeletedForEveryone &&
                    nextUnreadCount > 0 &&
                    deletedMessage.senderId &&
                    deletedMessage.senderId !== accountSub
                ) {
                    nextUnreadCount = Math.max(0, nextUnreadCount - 1);
                }
            }
        }

        const lastMsgSame =
            nextLastMessage === summary.lastMessage ||
            (
                nextLastMessage?._id === summary.lastMessage?._id &&
                nextLastMessage?.text === summary.lastMessage?.text &&
                Boolean(nextLastMessage?.isDeletedForEveryone) === Boolean(summary.lastMessage?.isDeletedForEveryone) &&
                JSON.stringify(nextLastMessage?.deletedFor || []) === JSON.stringify(summary.lastMessage?.deletedFor || [])
            );

        if (lastMsgSame && nextUnreadCount === (summary.unreadCount || 0)) {
            return summary;
        }

        changed = true;
        // Preserve original conversation updatedAt and ordering; deletion is not a new message activity.
        return {
            ...summary,
            lastMessage: nextLastMessage,
            unreadCount: nextUnreadCount
        };
    });

    return changed ? nextSummaries : prevSummaries;
};

export const reconcileConversationAfterDeleted = (prevSummaries = [], { conversationId = null } = {}) => {
    if (!conversationId || !Array.isArray(prevSummaries) || prevSummaries.length === 0) {
        return prevSummaries;
    }

    const filtered = prevSummaries.filter(
        (summary) => summary?.conversation?._id !== conversationId
    );
    return filtered.length === prevSummaries.length ? prevSummaries : filtered;
};

export const reconcileConversationAfterChatCleared = (
    prevSummaries = [],
    {
        conversationId = null,
        partnerSub = null,
        clearedAt = null,
        isRollback = false,
        rollbackSummary = null,
        accountSub = null
    } = {}
) => {
    if (!accountSub || (!conversationId && !partnerSub)) {
        return prevSummaries;
    }

    const clearedAtMs = clearedAt ? new Date(clearedAt).getTime() : NaN;
    const hasValidClearedAt = !Number.isNaN(clearedAtMs);

    let changed = false;
    const nextSummaries = prevSummaries.map((summary) => {
        const matchesConversationId =
            Boolean(conversationId) && summary.conversation?._id === conversationId;
        const matchesPartner =
            Boolean(partnerSub) && summary.user?.sub === partnerSub;

        if (!matchesConversationId && !matchesPartner) {
            return summary;
        }

        if (isRollback && rollbackSummary) {
            changed = true;
            return {
                ...rollbackSummary
            };
        }

        const existingMsgMs = summary.lastMessage?.createdAt
            ? new Date(summary.lastMessage.createdAt).getTime()
            : NaN;
        if (hasValidClearedAt && !Number.isNaN(existingMsgMs) && existingMsgMs > clearedAtMs) {
            return summary;
        }

        const normalizedClearedIso = hasValidClearedAt
            ? new Date(clearedAtMs).toISOString()
            : summary.clearedAt || null;

        if (
            summary.lastMessage === null &&
            (summary.unreadCount || 0) === 0 &&
            (summary.clearedAt || null) === normalizedClearedIso &&
            (!summary.conversation?.message)
        ) {
            return summary;
        }

        changed = true;
        return {
            ...summary,
            conversation: summary.conversation
                ? { ...summary.conversation, message: '' }
                : summary.conversation,
            lastMessage: null,
            unreadCount: 0,
            ...(normalizedClearedIso ? { clearedAt: normalizedClearedIso } : {})
        };
    });

    return changed ? nextSummaries : prevSummaries;
};
