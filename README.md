# WhatsApp Clone Project

## Overview

This project is a WhatsApp Clone built with the MERN stack (MongoDB, Express.js, React, Node.js) and Socket.io for real-time messaging. It provides 1-on-1 chat, file sharing, per-user chat controls, incognito mode, and persistent authenticated sessions.

## Features

- **User Authentication via Google Login & Persistent Sessions:**
  - Signs in with Google Login and verifies credentials on the backend.
  - Keeps 30-minute access JWTs in React memory only and restores sessions across page reloads via `HttpOnly` rotating refresh cookies (`POST /auth/refresh`).
  - Supports silent single-flight token refresh and clean sign-out across open tabs.

- **Real-time Messaging & File Sharing:**
  - Uses Socket.io for instant message delivery, online/offline presence, and unread count synchronization.
  - Supports sharing PDFs, PNGs, and JPEGs with document cards, captions, authenticated blob previews, and clean downloads.

- **Message Deletion & Per-User Clear Chat:**
  - Lets users "Delete for me" or "Delete for everyone" in real time with confirmation dialogs and rollback on failure.
  - Lets a user clear a chat for themselves without affecting the other participant; after a page reload, cleared conversations with no new messages move back to "Start new chat" and reuse the same conversation ID if messaged again.

- **Incognito Mode:**
  - Lets participants toggle a privacy-focused incognito mode where messages stay in active memory without being saved to chat history.

## Tech Stack

- **React:**
  - Frontend UI library built with React 18 and Material UI (`@mui/material`).

- **Axios & React Context:**
  - Handles REST API calls with automatic Bearer token attachment, `withCredentials` cookie requests for session refresh/logout, and single-flight 401 retries.

- **Socket.io Client:**
  - Connects using authenticated JWT handshakes for real-time messages, deletion events, clear-chat sync, incognito toggles, and presence updates.

- **Environment Configuration:**
  - Stores backend URLs and the Google Client ID in `.env` so config values are not hardcoded:
    - `REACT_APP_BACKEND_URL`
    - `REACT_APP_SOCKET_URL`
    - `REACT_APP_GOOGLE_CLIENT_ID`

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure `.env`:**
   ```env
   REACT_APP_BACKEND_URL=http://localhost:8000
   REACT_APP_SOCKET_URL=http://localhost:8000
   REACT_APP_GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
   ```

3. **Run the app:**
   ```bash
   npm start
   ```

4. **Run tests or production build:**
   ```bash
   npm test
   npm run build
   ```
