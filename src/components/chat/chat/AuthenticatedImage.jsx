import { useContext, useEffect, useRef, useState } from 'react';
import { Box, CircularProgress, styled } from '@mui/material';

import { AccountContext } from '../../../context/AccountProvider';
import { fetchAuthenticatedMediaBlob } from '../../../utils/common-utils';
import { tokens } from '../../../theme/theme';

const LoadingPlaceholder = styled(Box, {
    shouldForwardProp: (prop) => prop !== 'isIncognito',
})(({ isIncognito }) => ({
    width: 'min(280px, 65vw)',
    maxWidth: '100%',
    height: '180px',
    borderRadius: '10px',
    border: `1px solid ${isIncognito ? tokens.incognito.cardBorder : tokens.colors.border}`,
    backgroundColor: isIncognito ? tokens.incognito.cardBg : tokens.colors.surfaceMuted,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
}));

export const useAuthenticatedImage = (src, onError) => {
    const context = useContext(AccountContext);
    const authToken = context?.authToken;
    const onErrorRef = useRef(onError);

    const [objectUrl, setObjectUrl] = useState('');
    const [status, setStatus] = useState(src ? 'loading' : 'error');

    useEffect(() => {
        onErrorRef.current = onError;
    }, [onError]);

    useEffect(() => {
        if (!src) {
            setObjectUrl('');
            setStatus('error');
            return undefined;
        }

        let cancelled = false;
        let createdObjectUrl = '';
        const controller = typeof AbortController === 'function' ? new AbortController() : null;

        const loadAuthenticatedImage = async () => {
            setObjectUrl('');
            setStatus('loading');

            try {
                const { blob } = await fetchAuthenticatedMediaBlob(src, {
                    signal: controller?.signal
                });

                if (cancelled || controller?.signal?.aborted) {
                    return;
                }

                const nextObjectUrl = window.URL.createObjectURL(blob);
                if (cancelled || controller?.signal?.aborted) {
                    window.URL.revokeObjectURL(nextObjectUrl);
                    return;
                }

                createdObjectUrl = nextObjectUrl;
                setObjectUrl(nextObjectUrl);
                setStatus('loaded');
            } catch (error) {
                if (cancelled || controller?.signal?.aborted || error?.name === 'AbortError') {
                    return;
                }
                setObjectUrl('');
                setStatus('error');
                onErrorRef.current?.(error);
            }
        };

        loadAuthenticatedImage();

        return () => {
            cancelled = true;
            controller?.abort?.();
            if (createdObjectUrl) {
                window.URL.revokeObjectURL(createdObjectUrl);
                createdObjectUrl = '';
            }
        };
    }, [src, authToken]);

    return { objectUrl, status };
};

const AuthenticatedImage = ({ src, alt, onError, ImageComponent = 'img', isIncognito = false, ...rest }) => {
    const { objectUrl, status } = useAuthenticatedImage(src, onError);

    if (status === 'loading') {
        return (
            <LoadingPlaceholder isIncognito={isIncognito} role="status" aria-label={`Loading ${alt || 'image'}`}>
                <CircularProgress size={22} sx={{ color: isIncognito ? tokens.incognito.accent : tokens.colors.primary }} />
            </LoadingPlaceholder>
        );
    }

    if (status !== 'loaded' || !objectUrl) {
        return null;
    }

    const Component = ImageComponent;
    return (
        <Component
            src={objectUrl}
            alt={alt}
            onError={onError}
            {...(typeof ImageComponent === 'string' ? rest : { ...rest, isIncognito })}
        />
    );
};

export default AuthenticatedImage;
