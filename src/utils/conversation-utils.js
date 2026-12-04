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

export const upsertConversationSummary = (
    prevSummaries = [],
    { message, accountSub, partnerUser = null } = {}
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
        createdAt: timestamp,
    };

    if (existingIndex !== -1) {
        const existingSummary = prevSummaries[existingIndex];
        if (isDuplicateMessageForSummary(existingSummary, nextLastMessage)) {
            return prevSummaries;
        }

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
            unreadCount: isSentByMe ? 0 : (existingSummary.unreadCount || 0),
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
        unreadCount: 0,
        updatedAt: timestamp,
    };

    return sortConversationSummaries([newSummary, ...prevSummaries]);
};
