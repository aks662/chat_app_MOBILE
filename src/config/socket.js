/**
 * ================================================================
 *  socket.js — SOCKET.IO CLIENT CONFIGURATION
 * ================================================================
 *
 * Configures the Socket.IO client that connects to our Express server.
 * This is the client-side endpoint of our IPC (Inter-Process Communication)
 * architecture — it opens the WebSocket channel for real-time messaging.
 *
 * Automatic IP Detection for Expo Go:
 *   When running in Expo Go on a physical phone, `Constants.expoConfig.hostUri`
 *   already contains your computer's LAN IP (e.g., "192.168.1.42:8081").
 *   We extract that IP automatically and point to port 3001!
 *   If you host the server elsewhere, just set MANUAL_SERVER_URL below.
 */

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { io } from 'socket.io-client';

// ─── Server Configuration ────────────────────────────────────────

const SERVER_PORT = 3001;

// Optional: set this if you host the Express server on a remote URL or custom IP
const MANUAL_SERVER_URL = '';

/**
 * resolveServerUrl — Automatically determines the Express server URL.
 *   1. Uses MANUAL_SERVER_URL if provided.
 *   2. Extracts the LAN IP from Expo's dev server hostUri (works in Expo Go!).
 *   3. Falls back to Android emulator (10.0.2.2) or iOS/Web localhost.
 *
 * @returns {string} The resolved server URL
 */
function resolveServerUrl() {
  if (MANUAL_SERVER_URL) {
    return MANUAL_SERVER_URL;
  }

  try {
    // Expo Go provides the host machine's LAN IP in hostUri (e.g. "192.168.1.5:8081")
    const hostUri =
      Constants?.expoConfig?.hostUri ||
      Constants?.manifest2?.extra?.expoGo?.debuggerHost ||
      Constants?.manifest?.debuggerHost;

    if (hostUri && typeof hostUri === 'string') {
      const hostIp = hostUri.split(':')[0];
      if (hostIp) {
        return `http://${hostIp}:${SERVER_PORT}`;
      }
    }
  } catch (e) {
    // Ignore Constants read error and use platform fallback
  }

  // Fallback for emulators/simulators when hostUri is unavailable
  if (Platform.OS === 'android') {
    return `http://10.0.2.2:${SERVER_PORT}`;
  }
  return `http://localhost:${SERVER_PORT}`;
}

const SERVER_URL = resolveServerUrl();

// ─── IPC Message Types (must match server/index.js) ──────────────
export const IPC = {
  // User lifecycle
  REGISTER:          'ipc:register',
  REGISTER_SUCCESS:  'ipc:register:success',
  REGISTER_ERROR:    'ipc:register:error',
  USERS_LIST:        'ipc:users:list',

  // Messaging
  MESSAGE_SEND:      'ipc:message:send',
  MESSAGE_RECEIVE:   'ipc:message:receive',
  MESSAGE_DELETE:    'ipc:message:delete',
  MESSAGE_DELETED:   'ipc:message:deleted',
  MESSAGES_HISTORY:  'ipc:messages:history',

  // Status
  TYPING_START:      'ipc:typing:start',
  TYPING_STOP:       'ipc:typing:stop',
  USER_ONLINE:       'ipc:user:online',
  USER_OFFLINE:      'ipc:user:offline',
};

// ─── Socket Instance ─────────────────────────────────────────────
const socket = io(SERVER_URL, {
  autoConnect: false,        // Connect manually after login
  reconnection: true,        // Auto-reconnect on temporary network drops
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  timeout: 10000,
  transports: ['websocket', 'polling'], // Prefer WebSocket, fall back cleanly if needed
});

/**
 * getServerUrl — Returns the resolved Express server URL.
 *
 * @returns {string} Server URL string
 */
export const getServerUrl = () => SERVER_URL;

export default socket;
