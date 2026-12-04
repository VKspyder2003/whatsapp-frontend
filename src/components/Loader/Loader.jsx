import { Box, CircularProgress, Typography, styled } from "@mui/material";
import { tokens } from "../../theme/theme";

const Wrapper = styled(Box, {
    shouldForwardProp: (prop) => !['fullPage', 'fill', 'compact'].includes(prop)
})(({ fullPage, fill, compact }) => ({
    width: '100%',
    minHeight: fullPage ? '100vh' : fill ? '100%' : compact ? '100px' : '220px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: fullPage ? tokens.colors.appBg : 'transparent',
    padding: compact ? '12px' : '28px',
    boxSizing: 'border-box'
}));

const Content = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'compact'
})(({ compact }) => ({
    minWidth: compact ? 'auto' : '210px',
    maxWidth: '300px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: compact ? '10px' : '12px',
    padding: compact ? '0' : '22px 26px',
    borderRadius: compact ? 0 : tokens.radii.md,
    border: compact ? 'none' : `1px solid ${tokens.colors.border}`,
    backgroundColor: compact ? 'transparent' : 'rgba(255, 255, 255, 0.94)',
    boxShadow: compact ? 'none' : tokens.shadows.sm,
    textAlign: 'center'
}));

const Loader = ({ message = 'Loading...', fullPage = false, fill = false, compact = false, size = 34 }) => {
    return (
        <Wrapper fullPage={fullPage} fill={fill} compact={compact}>
            <Content compact={compact}>
                <CircularProgress
                    size={compact ? Math.min(size, 26) : size}
                    thickness={4}
                    sx={{ color: tokens.colors.primary }}
                />
                {message && (
                    <Typography
                        variant="body2"
                        sx={{
                            color: tokens.colors.textSecondary,
                            fontWeight: 500,
                            fontSize: '13.5px',
                            lineHeight: 1.45
                        }}
                    >
                        {message}
                    </Typography>
                )}
            </Content>
        </Wrapper>
    );
};

export default Loader;
