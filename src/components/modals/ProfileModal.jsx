import { useContext } from 'react';
import { Dialog, Box, Button, IconButton, Typography, Avatar, Divider, Chip, styled } from '@mui/material';
import { Close, Schedule, PersonAddAlt, MailOutline, ChatBubbleOutline } from '@mui/icons-material';
import { AccountContext } from '../../context/AccountProvider';
import { defaultProfilePicture } from '../../constants/data';
import { getProfilePictureUrl } from '../../utils/common-utils';
import { tokens } from '../../theme/theme';

const HeaderSection = styled(Box)`
    background-color: ${tokens.colors.surfaceSubtle};
    border-bottom: 1px solid ${tokens.colors.border};
    padding: 28px 24px 22px;
    text-align: center;
    position: relative;
`;

const ProfileImage = styled(Avatar)`
    width: 88px !important;
    height: 88px !important;
    border: 3px solid ${tokens.colors.surface};
    box-shadow: ${tokens.shadows.sm};
    margin: 0 auto 12px;
    font-size: 32px !important;
`;

const ContentSection = styled(Box)`
    padding: 22px 24px 24px;
    background-color: ${tokens.colors.surface};
`;

const InfoItem = styled(Box)`
    display: flex;
    align-items: flex-start;
    gap: 14px;
`;

const InfoIcon = styled(Box)`
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    background-color: ${tokens.colors.primarySoft};
    border-radius: 50%;
    color: ${tokens.colors.primary};
    flex-shrink: 0;

    & svg {
        font-size: 18px;
    }
`;

const InfoContent = styled(Box)`
    flex: 1;
    min-width: 0;
`;

const InfoLabel = styled(Typography)`
    font-size: 11px;
    color: ${tokens.colors.textMuted};
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    margin-bottom: 2px;
`;

const InfoValue = styled(Typography)`
    font-size: 14px;
    color: ${tokens.colors.textPrimary};
    font-weight: 500;
    word-break: break-word;
`;

const ProfileModal = ({ open, handleClose, person }) => {
    const { activeUsers } = useContext(AccountContext);
    const url = getProfilePictureUrl(person, defaultProfilePicture);
    const isOnline = Boolean(activeUsers?.some((user) => user.sub === person.sub));

    const formatDateJoined = (date) => {
        if (!date) return 'N/A';
        const d = new Date(date);
        return d.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    };

    const getInitials = (name) => {
        if (!name) return '?';
        return name.split(' ').map((n) => n[0]).join('').toUpperCase();
    };

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            maxWidth="xs"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: tokens.radii.lg,
                    border: `1px solid ${tokens.colors.border}`,
                    boxShadow: tokens.shadows.shell,
                    overflow: 'hidden',
                }
            }}
        >
            <HeaderSection>
                <IconButton
                    size="small"
                    aria-label="Close profile"
                    onClick={handleClose}
                    sx={{
                        position: 'absolute',
                        top: 10,
                        right: 10,
                        color: tokens.colors.textSecondary,
                        '&:hover': { backgroundColor: tokens.colors.surfaceMuted },
                    }}
                >
                    <Close fontSize="small" />
                </IconButton>

                <ProfileImage
                    src={url}
                    alt={person.name}
                    imgProps={{ referrerPolicy: 'no-referrer' }}
                >
                    {url === defaultProfilePicture && getInitials(person.name)}
                </ProfileImage>

                <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '18px', color: tokens.colors.textPrimary, mb: 1 }}>
                    {person.name}
                </Typography>

                <Chip
                    label={isOnline ? 'Online' : 'Offline'}
                    size="small"
                    sx={{
                        height: '24px',
                        fontSize: '12px',
                        fontWeight: 600,
                        backgroundColor: isOnline ? '#ECFDF5' : tokens.colors.surfaceMuted,
                        color: isOnline ? '#047857' : tokens.colors.textSecondary,
                        border: `1px solid ${isOnline ? '#A7F3D0' : tokens.colors.border}`,
                    }}
                />
            </HeaderSection>

            <ContentSection>
                <InfoItem>
                    <InfoIcon>
                        <PersonAddAlt />
                    </InfoIcon>
                    <InfoContent>
                        <InfoLabel>Member Since</InfoLabel>
                        <InfoValue>{formatDateJoined(person.joinedAt || person.createdAt)}</InfoValue>
                    </InfoContent>
                </InfoItem>

                {person.email && (
                    <>
                        <Divider sx={{ my: 1.75, borderColor: tokens.colors.borderSubtle }} />
                        <InfoItem>
                            <InfoIcon>
                                <MailOutline />
                            </InfoIcon>
                            <InfoContent>
                                <InfoLabel>Email</InfoLabel>
                                <InfoValue>{person.email}</InfoValue>
                            </InfoContent>
                        </InfoItem>
                    </>
                )}

                {person.about && (
                    <>
                        <Divider sx={{ my: 1.75, borderColor: tokens.colors.borderSubtle }} />
                        <InfoItem>
                            <InfoIcon>
                                <ChatBubbleOutline />
                            </InfoIcon>
                            <InfoContent>
                                <InfoLabel>About</InfoLabel>
                                <InfoValue sx={{ color: tokens.colors.textSecondary }}>{person.about}</InfoValue>
                            </InfoContent>
                        </InfoItem>
                    </>
                )}

                <Divider sx={{ my: 1.75, borderColor: tokens.colors.borderSubtle }} />

                <InfoItem>
                    <InfoIcon>
                        <Schedule />
                    </InfoIcon>
                    <InfoContent>
                        <InfoLabel>Status</InfoLabel>
                        <InfoValue sx={{ color: isOnline ? '#047857' : tokens.colors.textMuted }}>
                            {isOnline ? 'Active now' : 'Offline'}
                        </InfoValue>
                    </InfoContent>
                </InfoItem>

                <Button
                    fullWidth
                    variant="outlined"
                    onClick={handleClose}
                    sx={{
                        mt: 2.5,
                        py: 1,
                        borderColor: tokens.colors.border,
                        color: tokens.colors.textPrimary,
                        '&:hover': {
                            borderColor: tokens.colors.textSubtle,
                            backgroundColor: tokens.colors.surfaceSubtle,
                        },
                    }}
                >
                    Close
                </Button>
            </ContentSection>
        </Dialog>
    );
};

export default ProfileModal;
