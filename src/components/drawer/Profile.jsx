import { useContext, useEffect, useState } from "react";
import { Box, Button, TextField, styled, Typography } from "@mui/material";

import { AccountContext } from "../../context/AccountProvider";
import { emptyProfilePicture } from "../../constants/data";
import { getProfilePictureUrl, setFallbackImage } from "../../utils/common-utils";
import { updateUserStatus } from "../../service/api";
import { tokens } from "../../theme/theme";

const Wrapper = styled(Box)`
    display: flex;
    flex-direction: column;
    gap: 16px;
`;

const ImageContainer = styled(Box)`
    display: flex;
    justify-content: center;
    padding: 8px 0 4px;
`;

const Image = styled('img')({
    width: 140,
    height: 140,
    borderRadius: '50%',
    objectFit: 'cover',
    border: `3px solid ${tokens.colors.surface}`,
    boxShadow: tokens.shadows.sm,
});

const InfoCard = styled(Box)`
    background-color: ${tokens.colors.surface};
    padding: 14px 18px;
    border-radius: ${tokens.radii.md};
    border: 1px solid ${tokens.colors.border};
    box-shadow: ${tokens.shadows.xs};
`;

const Label = styled(Typography)`
    font-size: 12px;
    color: ${tokens.colors.primary};
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin-bottom: 6px;
`;

const ValueText = styled(Typography)`
    font-size: 14.5px;
    color: ${tokens.colors.textPrimary};
    font-weight: 500;
    word-break: break-word;
`;

const HelperCaption = styled(Typography)`
    color: ${tokens.colors.textMuted};
    font-size: 12.5px;
    line-height: 1.45;
    margin-top: 6px;
`;

const StatusText = styled(Typography)`
    font-size: 14.5px;
    color: ${tokens.colors.textPrimary};
    line-height: 1.45;
    min-height: 22px;
    word-break: break-word;
    margin-bottom: 10px;
`;

const Actions = styled(Box)`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 12px;
`;

const ButtonGroup = styled(Box)`
    display: flex;
    gap: 8px;
    flex-shrink: 0;
`;

const Profile = () => {
    const { account, setAccount } = useContext(AccountContext);
    const picture = getProfilePictureUrl(account, emptyProfilePicture);
    const [statusMessage, setStatusMessage] = useState(account?.about || '');
    const [draftStatus, setDraftStatus] = useState(account?.about || '');
    const [isEditingStatus, setIsEditingStatus] = useState(false);
    const [isSavingStatus, setIsSavingStatus] = useState(false);
    const [statusError, setStatusError] = useState('');

    useEffect(() => {
        setStatusMessage(account?.about || '');
        setDraftStatus(account?.about || '');
    }, [account?.about]);

    const startEditingStatus = () => {
        setDraftStatus(statusMessage);
        setStatusError('');
        setIsEditingStatus(true);
    };

    const cancelEditingStatus = () => {
        setDraftStatus(statusMessage);
        setStatusError('');
        setIsEditingStatus(false);
    };

    const saveStatus = async () => {
        if (!account?.sub) return;

        try {
            setIsSavingStatus(true);
            setStatusError('');
            const updatedAccount = await updateUserStatus({
                sub: account.sub,
                about: draftStatus
            });

            setAccount(updatedAccount);
            setStatusMessage(updatedAccount?.about || '');
            setIsEditingStatus(false);
        } catch (error) {
            setStatusError(error.message || 'Could not update status message.');
        } finally {
            setIsSavingStatus(false);
        }
    };

    return (
        <Wrapper>
            <ImageContainer>
                <Image
                    src={picture}
                    alt={account.name || 'Profile picture'}
                    onError={(event) => setFallbackImage(event, emptyProfilePicture)}
                    referrerPolicy="no-referrer"
                />
            </ImageContainer>

            <InfoCard>
                <Label>Your name</Label>
                <ValueText>{account.name}</ValueText>
                <HelperCaption>
                    This name is visible to your contacts.
                </HelperCaption>
            </InfoCard>

            <InfoCard>
                <Label>About</Label>
                {isEditingStatus ? (
                    <>
                        <TextField
                            fullWidth
                            multiline
                            rows={3}
                            value={draftStatus}
                            onChange={(event) => setDraftStatus(event.target.value.slice(0, 140))}
                            placeholder="Add a status message"
                            variant="outlined"
                            size="small"
                            disabled={isSavingStatus}
                            InputProps={{
                                inputComponent: 'textarea'
                            }}
                            inputProps={{
                                type: undefined,
                                maxLength: 140,
                                'aria-label': 'About status message',
                                style: {
                                    resize: 'none',
                                    lineHeight: 1.45,
                                    overflowY: 'auto'
                                }
                            }}
                            sx={{ mt: 0.5 }}
                        />
                        <Actions>
                            <Typography
                                variant="caption"
                                color={statusError ? 'error' : 'text.secondary'}
                                sx={{ fontVariantNumeric: 'tabular-nums', minWidth: 0, overflowWrap: 'anywhere' }}
                            >
                                {statusError || `${draftStatus.length}/140`}
                            </Typography>
                            <ButtonGroup>
                                <Button size="small" variant="outlined" onClick={cancelEditingStatus} disabled={isSavingStatus}>
                                    Cancel
                                </Button>
                                <Button size="small" variant="contained" onClick={saveStatus} disabled={isSavingStatus}>
                                    Save
                                </Button>
                            </ButtonGroup>
                        </Actions>
                    </>
                ) : (
                    <>
                        <StatusText sx={!statusMessage ? { color: tokens.colors.textMuted, fontStyle: 'italic' } : undefined}>
                            {statusMessage || 'No status message set.'}
                        </StatusText>
                        <Button size="small" variant="outlined" onClick={startEditingStatus}>
                            {statusMessage ? 'Edit status' : 'Add status'}
                        </Button>
                    </>
                )}
            </InfoCard>

            <InfoCard>
                <Label>Email</Label>
                <ValueText>{account.email}</ValueText>
            </InfoCard>
        </Wrapper>
    );
};

export default Profile;
