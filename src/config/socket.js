/**
 * ================================================================
 *  socket.js — SOCKET.IO CLIENT CONFIGURATION
 * ================================================================
 *
 * Configures the Socket.IO client that connects to our Express server.
 * This is the client-side endpoint of our IPC (Inter-Process Communication)
 * architecture — it opens the WebSocket channel for real-time messaging.
 *
 * Server URL Resolution:
 *   1. Custom URL saved by the user in LoginScreen → Server Settings (APK-friendly)
 *   2. Expo Go dev server LAN IP via `Constants.expoConfig.hostUri`
 *   3. Standalone APK fallback (`DEFAULT_LAN_URL`) so a built APK works on Wi-Fi
 */

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { io } from 'socket.io-client';

// ─── Server Configuration ────────────────────────────────────────

const SERVER_PORT = 3001;

// Default LAN server URL used by standalone APK builds when no custom URL is saved
const DEFAULT_LAN_URL = `http://10.254.200.124:${SERVER_PORT}`;

/**
 * resolveDefaultServerUrl — Determines the initial Express server URL.
 *   1. Extracts LAN IP from Expo Go's hostUri when running in Expo Go.
 *   2. Falls back to DEFAULT_LAN_URL (or localhost on web) for standalone APKs.
 *
 * @returns {string} The resolved server URL
 */
function resolveDefaultServerUrl() {
  try {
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
    // Ignore Constants read error and use fallback
  }

  if (Platform.OS === 'web') {
    return `http://localhost:${SERVER_PORT}`;
  }
  return DEFAULT_LAN_URL;
}

let currentServerUrl = resolveDefaultServerUrl();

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
const socket = io(currentServerUrl, {
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  timeout: 10000,
  transports: ['websocket', 'polling'],
});

/**
 * normalizeServerUrl — Ensures the URL has http:// or https:// and no trailing slash.
 *
 * @param {string} url - Raw URL input from user
 * @returns {string} Normalized URL
 */
export function normalizeServerUrl(url) {
  let clean = (url || '').trim().replace(/\/+$/, '');
  if (!clean) return resolveDefaultServerUrl();
  if (!/^https?:\/\//i.test(clean)) {
    clean = `http://${clean}`;
  }
  return clean;
}

/**
 * setServerUrl — Updates the Socket.IO manager URI dynamically so users
 * can switch servers inside a standalone APK without rebuilding.
 *
 * @param {string} url - New Express server URL
 * @returns {string} The applied normalized URL
 */
export function setServerUrl(url) {
  const normalized = normalizeServerUrl(url);
  currentServerUrl = normalized;

  const wasConnected = socket.connected;
  if (wasConnected) {
    socket.disconnect();
  }

  socket.io.uri = normalized;
  if (socket.io.opts) {
    delete socket.io.opts.hostname;
    delete socket.io.opts.port;
    delete socket.io.opts.secure;
  }

  if (wasConnected) {
    socket.connect();
  }
  return normalized;
}

/**
 * getServerUrl — Returns the currently configured Express server URL.
 *
 * @returns {string} Server URL string
 */
export const getServerUrl = () => currentServerUrl;

export default socket;
