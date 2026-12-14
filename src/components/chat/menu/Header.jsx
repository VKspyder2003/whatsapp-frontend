import { useContext, useState } from 'react';
import { Box, Typography, styled } from '@mui/material';

import { AccountContext } from '../../../context/AccountProvider';
import { emptyProfilePicture } from '../../../constants/data';
import { getProfilePictureUrl, setFallbackImage } from '../../../utils/common-utils';
import { tokens } from '../../../theme/theme';

import HeaderMenu from './HeaderMenu';
import InfoDrawer from '../../drawer/InfoDrawer';

const Component = styled(Box)(({ theme }) => ({
    height: tokens.layout.headerHeight,
    minHeight: tokens.layout.headerHeight,
    backgroundColor: tokens.colors.surface,
    borderBottom: `1px solid ${tokens.colors.border}`,
    display: 'flex',
    padding: '0 12px 0 16px',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    flexShrink: 0,
    [theme.breakpoints.down('md')]: {
        height: 'calc(56px + env(safe-area-inset-top, 0px))',
        minHeight: '56px',
        padding: 'env(safe-area-inset-top, 0px) 10px 0 12px',
    },
}));

const ProfileTrigger = styled(Box)`
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    cursor: pointer;
    padding: 4px 8px 4px 4px;
    border-radius: ${tokens.radii.md};
    transition: ${tokens.transitions.fast};

    &:hover {
        background-color: ${tokens.colors.surfaceMuted};
    }
`;

const Image = styled('img')({
    height: 40,
    width: 40,
    borderRadius: '50%',
    objectFit: 'cover',
    flexShrink: 0,
    border: `1px solid ${tokens.colors.border}`,
});

const UserMeta = styled(Box)`
    min-width: 0;
    display: flex;
    flex-direction: column;
`;

const UserName = styled(Typography)`
    font-size: 14.5px;
    font-weight: 600;
    color: ${tokens.colors.textPrimary};
    line-height: 1.25;
`;

const UserSub = styled(Typography)`
    font-size: 12px;
    color: ${tokens.colors.textMuted};
    line-height: 1.25;
`;

const Header = () => {
    const [openDrawer, setOpenDrawer] = useState(false);
    const { account } = useContext(AccountContext);
    const picture = getProfilePictureUrl(account, emptyProfilePicture);

    const openProfile = () => {
        setOpenDrawer(true);
    };

    return (
        <Component>
            <ProfileTrigger
                onClick={openProfile}
                role="button"
                tabIndex={0}
                title="View Profile"
                aria-label="Open your profile"
                onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openProfile();
                    }
                }}
            >
                <Image
                    src={picture}
                    alt={account?.name || 'Profile'}
                    onError={(event) => setFallbackImage(event, emptyProfilePicture)}
                    referrerPolicy="no-referrer"
                />
                <UserMeta>
                    <UserName noWrap>{account?.name || 'Account'}</UserName>
                    <UserSub noWrap>{account?.about || 'Available'}</UserSub>
                </UserMeta>
            </ProfileTrigger>

            <HeaderMenu setOpenDrawer={setOpenDrawer} />
            <InfoDrawer open={openDrawer} setOpen={setOpenDrawer} />
        </Component>
    );
};

export default Header;
