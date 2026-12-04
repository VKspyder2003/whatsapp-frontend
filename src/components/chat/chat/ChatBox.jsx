import { useContext, useState, useEffect } from "react";
import { Box, styled } from "@mui/material";

import { AccountContext } from "../../../context/AccountProvider";
import { getConversation, markMessagesRead, setConversation as createConversation } from "../../../service/api";
import { tokens } from "../../../theme/theme";

import ChatHeader from "./ChatHeader";
import Messages from "./Messages";
import Loader from "../../Loader/Loader";

const Container = styled(Box)`
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background-color: ${tokens.colors.chatCanvas};
`;

const LoadingArea = styled(Box)`
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: ${tokens.colors.chatCanvas};
    background-image: radial-gradient(rgba(15, 23, 42, 0.045) 1px, transparent 1px);
    background-size: 20px 20px;
`;

const ChatBox = () => {
    const { person, account, socket, setReadConversationId } = useContext(AccountContext);

    const [conversation, setConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [isIncognito, setIsIncognito] = useState(false);
    const [isConversationLoading, setIsConversationLoading] = useState(false);

    useEffect(() => {
        return () => {
            setReadConversationId(null);
        };
    }, [person?.sub, setReadConversationId]);

    useEffect(() => {
        const socketInstance = socket.current;

        if (!socketInstance || !account?.sub || !person?.sub) return;

        const payload = { senderId: account.sub, receiverId: person.sub };
        socketInstance.emit('getIncognitoState', payload);

        const handleIncognitoUpdate = ({ participants, isIncognito: nextIncognitoState }) => {
            const isCurrentConversation = participants?.includes(account.sub) && participants?.includes(person.sub);

            if (isCurrentConversation) {
                setIsIncognito(Boolean(nextIncognitoState));
            }
        };

        socketInstance.on('incognitoUpdated', handleIncognitoUpdate);

        return () => {
            socketInstance.off('incognitoUpdated', handleIncognitoUpdate);
        };
    }, [account?.sub, person?.sub, socket]);

    useEffect(() => {
        let isMounted = true;

        const getConversationDetails = async () => {
            if (!account?.sub || !person?.sub) {
                return;
            }

            setIsConversationLoading(true);
            setMessages([]);
            setIsIncognito(false);

            try {
                const members = { senderId: account.sub, receiverId: person.sub };
                let data = await getConversation(members);

                if (!data?._id) {
                    await createConversation(members);
                    data = await getConversation(members);
                }

                if (isMounted) {
                    setConversation(data || {});
                }

                if (data?._id) {
                    await markMessagesRead({
                        conversationId: data._id,
                        receiverId: account.sub
                    });
                    setReadConversationId(data._id);
                }
            } catch (error) {
                console.error('Failed to prepare conversation:', error);
                if (isMounted) {
                    setConversation({});
                }
            } finally {
                if (isMounted) {
                    setIsConversationLoading(false);
                }
            }
        };

        getConversationDetails();

        return () => {
            isMounted = false;
        };
    }, [account?.sub, person?.sub, setReadConversationId]);

    return (
        <Container>
            <ChatHeader
                person={person}
                messages={messages}
                setMessages={setMessages}
                isIncognito={isIncognito}
                setIsIncognito={setIsIncognito}
            />
            {isConversationLoading ? (
                <LoadingArea>
                    <Loader fill message={`Opening chat with ${person.name}...`} />
                </LoadingArea>
            ) : (
                <Messages
                    person={person}
                    conversation={conversation}
                    messages={messages}
                    setMessages={setMessages}
                    isIncognito={isIncognito}
                />
            )}
        </Container>
    );
};

export default ChatBox;
