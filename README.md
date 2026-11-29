# QuickChat — Real-Time Mobile Messenger

A lightweight, Telegram-inspired real-time messaging mobile application built with **React Native**, **Expo (SDK 58)**, and an **Express + Socket.IO** IPC message broker. Designed for smooth, zero-lag chatting in **Expo Go** as well as standalone **Android APK** builds.

---

## Features

- **Real-Time Multi-User Chat**: Instant messaging over WebSockets (`Socket.IO`) with live online/offline presence and typing indicators (`typing...`).
- **IPC (Inter-Process Communication) Architecture**: Client contexts and the Express broker communicate through a typed IPC event contract (`ipc:register`, `ipc:users:list`, `ipc:message:send`, `ipc:message:receive`, `ipc:message:delete`, `ipc:message:deleted`, `ipc:messages:history`, `ipc:typing:start`, `ipc:typing:stop`).
- **Personal Device Storage (`AsyncStorage`)**: Messages, user sessions, server URL settings, and unsent drafts are persisted locally on the user's device—no external database required.
- **Persistent Message Drafts**: Unsent text typed in any conversation is saved automatically when switching chats or restarting the app, highlighted with a `Draft:` preview in the chat list, and restored when returning to that conversation.
- **Mutual Message Deletion**: Long-pressing any message opens a **Delete for Everyone** prompt that deletes the message from the Express server and both endpoints (including offline endpoints upon reconnect via `deletedIds`).
- **Standalone Offline / Demo Mode**: When opened as a standalone APK without an external server on the network, the app falls back seamlessly to an in-app local IPC bus (`localIpcService.js`) with pre-seeded starter contacts (**Alex**, **Priya**, **Rahul**), simulated typing/replies, drafts, local persistence, and deletion.
- **Mobile-Native Polish**: Haptic feedback (`expo-haptics`), keyboard-aware layouts, safe-area inset handling, pull-to-refresh, contact search, and configurable **Server Settings** on the login screen.

---

## Architecture

```text
┌─────────────────────┐    IPC Events (Socket.IO)    ┌────────────────────────┐
│  Mobile Client A    │ ◄──────────────────────────► │  Express + Socket.IO   │
│  (Expo / RN +       │                              │  IPC Message Broker    │
│   AsyncStorage)     │                              │  (server/index.js)     │
└─────────────────────┘                              └────────────────────────┘
                                                                  ▲
┌─────────────────────┐    IPC Events (Socket.IO)                 │
│  Mobile Client B    │ ◄─────────────────────────────────────────┘
│  (Expo / RN +       │
│   AsyncStorage)     │    * If no server is reachable, clients fall back
└─────────────────────┘      to src/services/localIpcService.js locally.
```

### IPC Event Contract (`src/config/socket.js` & `server/index.js`)

| Event | Direction | Purpose |
| :--- | :--- | :--- |
| `ipc:register` / `ipc:register:success` / `ipc:register:error` | Client ⇄ Server | Register active username and reject duplicate online sessions |
| `ipc:users:list` | Server → Clients | Broadcast updated online/offline contact directory |
| `ipc:message:send` / `ipc:message:receive` | Client → Server → Both | Send and deliver messages in real time |
| `ipc:message:delete` / `ipc:message:deleted` | Client → Server → Both | Mutual message deletion across both endpoints |
| `ipc:messages:history` | Client ⇄ Server | Sync chat messages and `deletedIds` on open |
| `ipc:typing:start` / `ipc:typing:stop` | Client → Server → Peer | Real-time typing indicator events |

---

## Project Structure

```text
mobile_application/
├── App.js                          # Root navigation stack & Context providers
├── app.json                        # Expo config (SDK 58, permissions, cleartext HTTP)
├── eas.json                        # EAS Build profiles (preview outputs .apk)
├── babel.config.js                 # Babel configuration for Expo
├── package.json                    # Mobile app dependencies and scripts
├── server/
│   ├── index.js                    # Express + Socket.IO IPC broker & REST API
│   └── package.json                # Server dependencies
└── src/
    ├── config/
    │   └── socket.js               # Socket.IO client, IPC constants, LAN IP auto-detection
    ├── context/
    │   ├── AuthContext.js          # Session persistence, login/logout, server URL state
    │   └── ChatContext.js          # Messaging engine, IPC listeners, drafts, unread counts
    ├── services/
    │   ├── storageService.js       # AsyncStorage helpers for messages, drafts, and session
    │   └── localIpcService.js      # Offline/standalone local IPC fallback & starter chats
    ├── screens/
    │   ├── LoginScreen.js          # Username sign-in + collapsible Server Settings
    │   ├── ChatListScreen.js       # Telegram-style contact list, search, drafts, status bar
    │   └── ChatScreen.js           # Conversation bubbles, typing indicator, mutual delete
    ├── components/
    │   ├── ChatListItem.js         # Contact row with avatar, online dot, draft & unread badge
    │   └── MessageBubble.js        # Sent/received bubble with timestamp and long-press delete
    └── utils/
        └── helpers.js              # Chat ID generation, time/last-seen formatting, initials
```

---

## Tech Stack

- **Mobile**: React Native (`0.88`), Expo (`~58.0`), React Navigation (`@react-navigation/native`, `@react-navigation/native-stack`), AsyncStorage (`@react-native-async-storage/async-storage`), `expo-haptics`, `expo-constants`, `@expo/vector-icons`
- **Backend (IPC Broker)**: Node.js, Express (`^4.18.2`), Socket.IO (`^4.7.4`), CORS, UUID

---

## Getting Started

### 1. Install Dependencies

```bash
# Install mobile app dependencies
npm install

# Install Express + Socket.IO server dependencies
cd server && npm install && cd ..
```

### 2. Run in Development (Expo Go)

Start the Express IPC server and the Expo dev server in two terminals:

```bash
# Terminal 1 — Start the Express + Socket.IO IPC server (port 3001)
npm run server

# Terminal 2 — Start Expo Go dev server
npx expo start -c
```

- Scan the QR code with **Expo Go** on Android or iOS (on the same Wi-Fi network as your computer).
- `src/config/socket.js` automatically detects your machine's LAN IP from Expo's `hostUri`.
- Open a second device or simulator with a different username to chat in real time.

### 3. Build a Standalone Android APK (EAS Build)

`eas.json` is preconfigured so the `preview` profile builds an installable `.apk` with cleartext HTTP enabled for local Express servers:

```bash
eas build --platform android --profile preview
```

> **Note**: In a standalone `.apk`, you can tap **Server Settings** on the login screen to point the app to any Express server URL, or use it immediately offline in **Local Storage Mode**.

---

## Server API Endpoints

- `GET /api/health` — Returns server status, uptime, connected users, and message count.
- `GET /api/users` — Returns all registered users and their online/last-seen status.
- `GET /api/messages/:chatId` — Returns message history for a given `chatId`.
