import { Box, InputBase, IconButton, styled } from '@mui/material';
import { Search as SearchIcon, Close as CloseIcon } from '@mui/icons-material';
import { tokens } from '../../../theme/theme';

const Component = styled(Box)`
    background-color: ${tokens.colors.surface};
    padding: 10px 14px;
    display: flex;
    align-items: center;
    border-bottom: 1px solid ${tokens.colors.borderSubtle};
`;

const Wrapper = styled(Box)`
    display: flex;
    align-items: center;
    gap: 8px;
    border-radius: ${tokens.radii.md};
    background-color: ${tokens.colors.surfaceMuted};
    padding: 4px 10px 4px 12px;
    width: 100%;
    border: 1.5px solid transparent;
    transition: ${tokens.transitions.fast};

    &:focus-within {
        background-color: ${tokens.colors.surface};
        border-color: ${tokens.colors.primary};
        box-shadow: 0 0 0 3px rgba(13, 122, 111, 0.10);
    }
`;

const SearchGlyph = styled(SearchIcon)`
    color: ${tokens.colors.textMuted};
    font-size: 19px;
    flex-shrink: 0;
`;

const InputField = styled(InputBase)`
    flex: 1;
    font-size: 13.5px;
    color: ${tokens.colors.textPrimary};

    & .MuiInputBase-input {
        padding: 4px 0;

        &::placeholder {
            color: ${tokens.colors.textMuted};
            opacity: 1;
        }
    }
`;

const Search = ({ text = '', setText }) => {
    return (
        <Component>
            <Wrapper>
                <SearchGlyph />
                <InputField
                    placeholder="Search or start new chat"
                    inputProps={{ 'aria-label': 'search' }}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                />
                {text && (
                    <IconButton
                        size="small"
                        aria-label="Clear search"
                        onClick={() => setText('')}
                        sx={{
                            p: 0.4,
                            color: tokens.colors.textMuted,
                            '&:hover': { color: tokens.colors.textPrimary },
                        }}
                    >
                        <CloseIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                )}
            </Wrapper>
        </Component>
    );
};

export default Search;
