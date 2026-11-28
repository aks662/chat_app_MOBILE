/**
 * ================================================================
 *  AuthContext.js — AUTHENTICATION & IPC CONNECTION CONTEXT
 * ================================================================
 *
 * Manages user authentication state, custom server URL, and WebSocket lifecycle.
 *
 * What it does:
 *   1. On app start → Restores saved server URL & username from AsyncStorage
 *   2. On login     → Saves username, connects to Express server, registers via IPC
 *   3. Tracks       → Live connection status (`isConnected`) and server URL
 *   4. On logout    → Disconnects socket cleanly and clears saved session
 */

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import {
  saveUser,
  loadUser,
  clearUser,
  saveServerUrl,
  loadServerUrl,
} from '../services/storageService';
import socket, { IPC, getServerUrl, setServerUrl } from '../config/socket';

const AuthContext = createContext(null);

/**
 * AuthProvider — Provides `user`, `isLoading`, `isConnected`, `serverUrl`,
 * `updateServerUrl`, `login`, `logout`.
 *
 * @param {object} props
 * @param {React.ReactNode} props.children - Child components
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [serverUrl, setServerUrlState] = useState(getServerUrl());
  const userRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    /**
     * handleConnect — Re-registers the logged-in user on initial connect
     * or automatic reconnect so the server always knows this socket's identity.
     */
    function handleConnect() {
      setIsConnected(true);
      if (userRef.current) {
        socket.emit(IPC.REGISTER, { username: userRef.current });
      }
    }

    /**
     * handleDisconnect — Updates UI indicator when connection drops.
     */
    function handleDisconnect() {
      setIsConnected(false);
    }

    /**
     * handleRegisterError — Alerts the user if the chosen username is already
     * online on another device and resets back to LoginScreen.
     */
    async function handleRegisterError(data) {
      Alert.alert('Username Unavailable', data?.error || 'Could not register username.');
      socket.disconnect();
      await clearUser();
      userRef.current = null;
      setUser(null);
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on(IPC.REGISTER_ERROR, handleRegisterError);

    /**
     * initializeSession — Restores any saved server URL first, then checks
     * AsyncStorage for a saved username and connects to the IPC server.
     */
    async function initializeSession() {
      try {
        const savedUrl = await loadServerUrl();
        if (savedUrl) {
          const appliedUrl = setServerUrl(savedUrl);
          setServerUrlState(appliedUrl);
        }

        const savedUsername = await loadUser();
        if (savedUsername) {
          userRef.current = savedUsername;
          setUser(savedUsername);
          if (!socket.connected) {
            socket.connect();
          } else {
            socket.emit(IPC.REGISTER, { username: savedUsername });
          }
        }
      } catch (error) {
        console.error('❌ Error checking saved session:', error);
      } finally {
        setIsLoading(false);
      }
    }

    initializeSession();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off(IPC.REGISTER_ERROR, handleRegisterError);
    };
  }, []);

  /**
   * updateServerUrl — Applies and saves a custom Express server URL.
   *
   * @param {string} url - New server URL (empty resets to default)
   * @returns {Promise<string>} Applied server URL
   */
  async function updateServerUrl(url) {
    const applied = setServerUrl(url);
    setServerUrlState(applied);
    await saveServerUrl(url ? applied : '');
    return applied;
  }

  /**
   * login — Logs the user in, persists username to AsyncStorage,
   * and connects to the IPC server.
   *
   * @param {string} username - Username entered on LoginScreen
   * @returns {Promise<boolean>} True if login succeeded
   */
  async function login(username) {
    try {
      const trimmed = username.trim();
      if (!trimmed) return false;

      await saveUser(trimmed);
      userRef.current = trimmed;
      setUser(trimmed);

      if (!socket.connected) {
        socket.connect();
      } else {
        socket.emit(IPC.REGISTER, { username: trimmed });
      }

      return true;
    } catch (error) {
      console.error('❌ Login error:', error);
      return false;
    }
  }

  /**
   * logout — Disconnects from the IPC server and clears saved session.
   */
  async function logout() {
    try {
      socket.disconnect();
      setIsConnected(false);
      await clearUser();
      userRef.current = null;
      setUser(null);
    } catch (error) {
      console.error('❌ Logout error:', error);
    }
  }

  const contextValue = {
    user,
    isLoading,
    isConnected,
    serverUrl,
    updateServerUrl,
    login,
    logout,
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * useAuth — Hook to access authentication & connection state.
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
