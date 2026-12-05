import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { io } from 'socket.io-client';

import LoginDialog from '../LoginDialog';
import AccountProvider, { AccountContext } from '../../../context/AccountProvider';
import { loginWithGoogle } from '../../../service/api';

let latestGoogleProps = null;

jest.mock('@react-oauth/google', () => ({
    GoogleLogin: (props) => {
        latestGoogleProps = props;
        return (
            <button
                type="button"
                onClick={() => props.onSuccess?.({ credential: 'raw-google-id-token-header.payload.sig' })}
            >
                Mock Google Sign In
            </button>
        );
    }
}));

jest.mock('../../../service/api', () => ({
    loginWithGoogle: jest.fn()
}));

jest.mock('socket.io-client', () => ({
    io: jest.fn()
}));

describe('Stage 0B: LoginDialog Google credential exchange', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        io.mockImplementation(() => ({
            connected: false,
            auth: {},
            connect: jest.fn(),
            disconnect: jest.fn(),
            emit: jest.fn(),
            on: jest.fn(),
            off: jest.fn()
        }));
        latestGoogleProps = null;
        window.localStorage.clear();
        window.sessionStorage.clear();
    });

    test('sends raw Google credential to POST /auth/google without decoding, stores token in memory, and never calls /add', async () => {
        const axiosPostSpy = jest.spyOn(axios, 'post');
        const publicUser = {
            _id: 'mongo-user-1',
            sub: 'verified-google-sub-1',
            name: 'Alice Verified',
            email: 'alice@example.com',
            picture: 'https://example.com/alice.png',
            about: ''
        };
        loginWithGoogle.mockResolvedValueOnce({
            token: 'app-jwt-header.payload.signature',
            user: publicUser
        });

        let latestContext = null;
        const ContextObserver = () => {
            const ctx = require('react').useContext(AccountContext);
            latestContext = ctx;
            return null;
        };

        render(
            <AccountProvider>
                <ContextObserver />
                <LoginDialog />
            </AccountProvider>
        );

        expect(latestGoogleProps).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'Mock Google Sign In' }));

        await waitFor(() => {
            expect(loginWithGoogle).toHaveBeenCalledTimes(1);
            expect(loginWithGoogle).toHaveBeenCalledWith('raw-google-id-token-header.payload.sig');
        });

        await waitFor(() => {
            expect(latestContext?.isAuthenticated).toBe(true);
        });

        expect(latestContext.account).toEqual(publicUser);
        expect(latestContext.authToken).toBe('app-jwt-header.payload.signature');
        expect(axiosPostSpy).not.toHaveBeenCalledWith(expect.stringMatching(/\/add$/), expect.anything());
        expect(window.localStorage.getItem('whatsapp-clone-account')).toBeNull();
        expect(window.sessionStorage.length).toBe(0);

        axiosPostSpy.mockRestore();
    });

    test('shows server authentication error when Google credential is rejected without creating a session', async () => {
        const authErr = new Error('Invalid or expired Google credential.');
        authErr.status = 401;
        loginWithGoogle.mockRejectedValueOnce(authErr);

        const setAuthSession = jest.fn();

        render(
            <AccountContext.Provider value={{ setAuthSession }}>
                <LoginDialog />
            </AccountContext.Provider>
        );

        fireEvent.click(screen.getByRole('button', { name: 'Mock Google Sign In' }));

        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('Invalid or expired Google credential.');
        expect(setAuthSession).not.toHaveBeenCalled();
    });
});
