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
