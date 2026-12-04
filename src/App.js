import { lazy, Suspense } from 'react';
import { ThemeProvider, CssBaseline } from '@mui/material';

import { GoogleOAuthProvider } from '@react-oauth/google';
import AccountProvider from "./context/AccountProvider";
import appTheme from './theme/theme';

import Loader from './components/Loader/Loader';

const Messenger = lazy(() => import('./components/Messenger'));

const App = () => {
    const clientId = process.env.REACT_APP_GOOGLE_CLIENT_ID || '94553721167-clh0t57pq0uhr9b1tkr4ij58p1s3e5lg.apps.googleusercontent.com';

    return (
        <ThemeProvider theme={appTheme}>
            <CssBaseline />
            <GoogleOAuthProvider clientId={clientId}>
                <AccountProvider>
                    <Suspense fallback={<Loader fullPage message="Opening WhatsApp..." />}>
                        <Messenger />
                    </Suspense>
                </AccountProvider>
            </GoogleOAuthProvider>
        </ThemeProvider>
    );
};

export default App;
