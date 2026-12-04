import { Drawer, Box, Typography, IconButton, styled } from "@mui/material";
import { ArrowBack } from "@mui/icons-material";

import { tokens } from "../../theme/theme";
import Profile from "./Profile";

const Header = styled(Box)`
    background-color: ${tokens.colors.primary};
    height: ${tokens.layout.headerHeight};
    min-height: ${tokens.layout.headerHeight};
    color: #FFFFFF;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 0 16px;
`;

const Title = styled(Typography)`
    font-size: 16.5px;
    font-weight: 600;
`;

const Body = styled(Box)`
    background-color: ${tokens.colors.surfaceSubtle};
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 24px 20px;
`;

const InfoDrawer = ({ open, setOpen }) => {
    const handleClose = () => {
        setOpen(false);
    };

    return (
        <Drawer
            open={open}
            onClose={handleClose}
            PaperProps={{
                sx: {
                    width: { xs: '100%', sm: 380, md: 400 },
                    maxWidth: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: tokens.shadows.shell,
                    borderRight: `1px solid ${tokens.colors.border}`,
                }
            }}
            style={{ zIndex: 1500 }}
        >
            <Header>
                <IconButton
                    size="small"
                    aria-label="Close profile"
                    onClick={handleClose}
                    sx={{ color: '#FFFFFF', '&:hover': { backgroundColor: 'rgba(255, 255, 255, 0.14)' } }}
                >
                    <ArrowBack fontSize="small" />
                </IconButton>
                <Title>Profile</Title>
            </Header>
            <Body>
                <Profile />
            </Body>
        </Drawer>
    );
};

export default InfoDrawer;
