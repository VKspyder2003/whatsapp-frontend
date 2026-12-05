import { useState, useContext } from 'react';
import { MoreVert as MoreVertIcon, AccountCircleOutlined as AccountCircleOutlinedIcon, LogoutOutlined as LogoutOutlinedIcon } from '@mui/icons-material';
import { Menu, MenuItem, ListItemIcon, ListItemText, IconButton, Divider } from '@mui/material';

import LogoutConfirmationModal from '../../modals/LogoutConfirmationModal';
import { AccountContext } from '../../../context/AccountProvider';
import { tokens } from '../../../theme/theme';

const HeaderMenu = ({ setOpenDrawer }) => {
    const [anchorEl, setAnchorEl] = useState(null);
    const [confirmationModalOpen, setConfirmationModalOpen] = useState(false);

    const { logout, setAccount } = useContext(AccountContext);
    const isOpen = Boolean(anchorEl);

    const handleClose = () => {
        setAnchorEl(null);
    };

    const handleClick = (event) => {
        setAnchorEl(event.currentTarget);
    };

    const handleOpenProfile = () => {
        handleClose();
        setOpenDrawer?.(true);
    };

    const handleLogout = async () => {
        handleClose();
        if (typeof logout === 'function') {
            await logout();
        } else {
            setAccount?.(null);
        }
    };

    const handleLogoutConfirmation = () => {
        setConfirmationModalOpen(true);
        handleClose();
    };

    const closeConfirmationModal = () => {
        setConfirmationModalOpen(false);
    };

    return (
        <>
            <IconButton
                onClick={handleClick}
                title="More Options"
                aria-label="More Options"
                size="small"
                sx={{
                    width: 36,
                    height: 36,
                    color: tokens.colors.textSecondary,
                    '&:hover': {
                        backgroundColor: tokens.colors.surfaceMuted,
                        color: tokens.colors.textPrimary,
                    },
                }}
            >
                <MoreVertIcon fontSize="small" />
            </IconButton>

            <Menu
                anchorEl={anchorEl}
                open={isOpen}
                onClose={handleClose}
                transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                PaperProps={{
                    elevation: 0,
                    sx: {
                        mt: 1,
                        borderRadius: tokens.radii.md,
                        minWidth: '180px',
                        border: `1px solid ${tokens.colors.border}`,
                        boxShadow: tokens.shadows.popover,
                        py: 0.5,
                    },
                }}
            >
                <MenuItem
                    onClick={handleOpenProfile}
                    sx={{
                        borderRadius: tokens.radii.sm,
                        mx: 0.75,
                        my: 0.25,
                        px: 1.5,
                        py: 1,
                        '&:hover': { backgroundColor: tokens.colors.surfaceMuted },
                    }}
                >
                    <ListItemIcon sx={{ minWidth: '34px', color: tokens.colors.primary }}>
                        <AccountCircleOutlinedIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                        primary="Profile"
                        primaryTypographyProps={{ fontSize: '13.5px', fontWeight: 500, color: tokens.colors.textPrimary }}
                    />
                </MenuItem>

                <Divider sx={{ my: 0.5, mx: 1, borderColor: tokens.colors.borderSubtle }} />

                <MenuItem
                    onClick={handleLogoutConfirmation}
                    sx={{
                        borderRadius: tokens.radii.sm,
                        mx: 0.75,
                        my: 0.25,
                        px: 1.5,
                        py: 1,
                        color: tokens.colors.danger,
                        '&:hover': {
                            backgroundColor: tokens.colors.dangerSoft,
                        },
                    }}
                >
                    <ListItemIcon sx={{ minWidth: '34px', color: tokens.colors.danger }}>
                        <LogoutOutlinedIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                        primary="Logout"
                        primaryTypographyProps={{ fontSize: '13.5px', fontWeight: 500 }}
                    />
                </MenuItem>
            </Menu>

            <LogoutConfirmationModal
                open={confirmationModalOpen}
                handleClose={closeConfirmationModal}
                handleLogout={handleLogout}
            />
        </>
    );
};

export default HeaderMenu;
