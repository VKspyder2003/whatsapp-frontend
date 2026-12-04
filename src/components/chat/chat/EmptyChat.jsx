import { Box, Chip, Divider, styled, Typography } from '@mui/material';
import { ForumOutlined, LockOutlined, AttachFile, Bolt } from '@mui/icons-material';
import { tokens } from '../../../theme/theme';

const Component = styled(Box)`
    flex: 1;
    height: 100%;
    min-height: 0;
    background-color: ${tokens.colors.surfaceSubtle};
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px 24px;
`;

const Container = styled(Box)`
    max-width: 440px;
    width: 100%;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
`;

const Emblem = styled(Box)`
    width: 76px;
    height: 76px;
    border-radius: 22px;
    background-color: ${tokens.colors.primarySoft};
    border: 1px solid ${tokens.colors.primaryBorder};
    color: ${tokens.colors.primary};
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 20px;
`;

const Title = styled(Typography)`
    font-size: 26px;
    font-weight: 600;
    color: ${tokens.colors.textPrimary};
    margin-bottom: 10px;
    letter-spacing: -0.02em;
`;

const SubTitle = styled(Typography)`
    font-size: 14px;
    color: ${tokens.colors.textSecondary};
    line-height: 1.6;
`;

const FeatureRow = styled(Box)`
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 22px;
`;

const StyledDivider = styled(Divider)`
    width: 100%;
    margin: 26px 0 16px;
    border-color: ${tokens.colors.border};
`;

const EmptyChat = () => {
    return (
        <Component>
            <Container>
                <Emblem>
                    <ForumOutlined sx={{ fontSize: 36 }} />
                </Emblem>
                <Title>WhatsApp Clone</Title>
                <SubTitle>
                    Select a conversation from the sidebar or start a new chat to exchange real-time messages and media.
                </SubTitle>

                <FeatureRow>
                    <Chip
                        size="small"
                        icon={<Bolt sx={{ fontSize: '15px !important' }} />}
                        label="Real-time messaging"
                        variant="outlined"
                        sx={{ borderColor: tokens.colors.border, color: tokens.colors.textSecondary, bgcolor: tokens.colors.surface }}
                    />
                    <Chip
                        size="small"
                        icon={<AttachFile sx={{ fontSize: '15px !important' }} />}
                        label="Media sharing"
                        variant="outlined"
                        sx={{ borderColor: tokens.colors.border, color: tokens.colors.textSecondary, bgcolor: tokens.colors.surface }}
                    />
                    <Chip
                        size="small"
                        icon={<LockOutlined sx={{ fontSize: '15px !important' }} />}
                        label="Incognito chats"
                        variant="outlined"
                        sx={{ borderColor: tokens.colors.border, color: tokens.colors.textSecondary, bgcolor: tokens.colors.surface }}
                    />
                </FeatureRow>

                <StyledDivider />
                <Typography sx={{ fontSize: '12px', color: tokens.colors.textMuted }}>
                    Tip: Toggle the eye icon in any chat header to switch Incognito Mode on or off.
                </Typography>
            </Container>
        </Component>
    );
};

export default EmptyChat;
