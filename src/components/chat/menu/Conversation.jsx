import { useContext, useEffect, useState } from "react";
import { Box, Skeleton, Typography, styled } from "@mui/material";

import { AccountContext } from "../../../context/AccountProvider";
import { setConversation, getConversation } from "../../../service/api";
import { emptyProfilePicture } from "../../../constants/data";
import { formatDate, formatJoinedDate, getProfilePictureUrl, setFallbackImage } from "../../../utils/common-utils";
import { tokens } from "../../../theme/theme";

const Component = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isSelected'
})(({ isSelected }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    margin: '2px 8px',
    padding: '10px 12px',
    borderRadius: tokens.radii.md,
    cursor: 'pointer',
    transition: tokens.transitions.fast,
    backgroundColor: isSelected ? tokens.colors.primarySoft : 'transparent',
    outline: 'none',

    '&:hover': {
        backgroundColor: isSelected ? '#D8EFEA' : tokens.colors.surfaceMuted,
    },

    '&:focus-visible': {
        boxShadow: `0 0 0 2px ${tokens.colors.primary}`,
    },
}));

const AvatarSlot = styled(Box)`
    width: 46px;
    height: 46px;
    min-width: 46px;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
`;

const Image = styled('img')({
    width: 46,
    height: 46,
    objectFit: 'cover',
    borderRadius: '50%',
    display: 'block',
    border: `1px solid ${tokens.colors.border}`,
});

const OnlineBadge = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isOnline'
})(({ isOnline }) => ({
    position: 'absolute',
    width: '11px',
    height: '11px',
    borderRadius: '50%',
    backgroundColor: isOnline ? tokens.colors.online : '#CBD5E1',
    border: `2px solid ${tokens.colors.surface}`,
    bottom: 0,
    right: 0,
}));

const Details = styled(Box)`
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
`;

const TopRow = styled(Box)`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
`;

const BottomRow = styled(Box)`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
`;

const NameText = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'hasUnread' && prop !== 'isSelected'
})(({ hasUnread, isSelected }) => ({
    fontSize: '14.5px',
    lineHeight: 1.3,
    fontWeight: hasUnread || isSelected ? 600 : 500,
    color: tokens.colors.textPrimary,
}));

const Timestamp = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'hasUnread'
})(({ hasUnread }) => ({
    fontSize: '11.5px',
    flexShrink: 0,
    fontWeight: hasUnread ? 600 : 400,
    color: hasUnread ? tokens.colors.primary : tokens.colors.textMuted,
}));

const PreviewText = styled(Typography, {
    shouldForwardProp: (prop) => prop !== 'hasUnread'
})(({ hasUnread }) => ({
    fontSize: '13px',
    lineHeight: 1.35,
    fontWeight: hasUnread ? 600 : 400,
    color: hasUnread ? tokens.colors.textPrimary : tokens.colors.textMuted,
}));

const JoinedText = styled(Typography)`
    font-size: 12px;
    line-height: 1.35;
    color: ${tokens.colors.textSubtle};
`;

const UnreadCount = styled(Box)`
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: ${tokens.radii.pill};
    background-color: ${tokens.colors.primary};
    color: #FFFFFF;
    font-size: 11px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
`;

const Conversation = ({ user, lastMessage, unreadCount = 0, conversationUpdatedAt, conversationId }) => {
    const url = getProfilePictureUrl(user, emptyProfilePicture);

    const { person, setPerson, account, newMessageFlag, updateMessage, activeUsers, readConversationId } = useContext(AccountContext);

    const isUserOnline = Boolean(activeUsers?.find((u) => u.sub === user.sub));
    const isSelected = Boolean(person?.sub && person.sub === user.sub);
    const effectiveUnreadCount = readConversationId === conversationId ? 0 : unreadCount;
    const hasUnread = effectiveUnreadCount > 0;

    const [message, setMessage] = useState(lastMessage ? {
        text: lastMessage.text,
        timestamp: lastMessage.createdAt || conversationUpdatedAt
    } : {});
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        setIsLoading(true);
    }, [url]);

    useEffect(() => {
        if (lastMessage) {
            setMessage({
                text: lastMessage.text,
                timestamp: lastMessage.createdAt || conversationUpdatedAt
            });
            return;
        }

        const getConversationMessage = async () => {
            const data = await getConversation({ senderId: account.sub, receiverId: user.sub });
            setMessage({ text: data?.message, timestamp: data?.updatedAt });
        };
        getConversationMessage();
    }, [account.sub, user.sub, lastMessage, conversationUpdatedAt, newMessageFlag, updateMessage]);

    const getUser = async () => {
        setPerson(user);
        await setConversation({ senderId: account.sub, receiverId: user.sub });
    };

    const handleImageLoad = () => {
        setIsLoading(false);
    };

    const handleImageError = (event) => {
        setFallbackImage(event, emptyProfilePicture);
        setIsLoading(false);
    };

    const previewLabel = message?.text?.includes('whatsapp-backend')
        ? 'Media'
        : message && message.text
            ? message.text.length > 35
                ? message.text.substring(0, 35) + '...'
                : message.text
            : '';

    return (
        <Component
            isSelected={isSelected}
            onClick={getUser}
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    getUser();
                }
            }}
        >
            <AvatarSlot>
                {isLoading && <Skeleton variant="circular" width={46} height={46} />}
                <Image
                    src={url}
                    alt={user.name || 'Contact'}
                    onLoad={handleImageLoad}
                    onError={handleImageError}
                    referrerPolicy="no-referrer"
                    style={{ display: isLoading ? 'none' : 'block' }}
                />
                <OnlineBadge isOnline={isUserOnline} />
            </AvatarSlot>

            <Details>
                <TopRow>
                    <NameText noWrap hasUnread={hasUnread} isSelected={isSelected}>
                        {user.name}
                    </NameText>
                    {message?.text && (
                        <Timestamp hasUnread={hasUnread}>
                            {formatDate(message?.timestamp)}
                        </Timestamp>
                    )}
                </TopRow>

                <BottomRow>
                    {previewLabel ? (
                        <PreviewText noWrap hasUnread={hasUnread}>
                            {previewLabel}
                        </PreviewText>
                    ) : user.joinedAt ? (
                        <JoinedText noWrap>
                            Joined {formatJoinedDate(user.joinedAt)}
                        </JoinedText>
                    ) : (
                        <Box />
                    )}

                    {hasUnread && (
                        <UnreadCount>
                            {effectiveUnreadCount > 99 ? '99+' : effectiveUnreadCount}
                        </UnreadCount>
                    )}
                </BottomRow>
            </Details>
        </Component>
    );
};

export default Conversation;
