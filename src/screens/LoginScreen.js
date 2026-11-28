/**
 * ================================================================
 *  LoginScreen.js — USER LOGIN SCREEN
 * ================================================================
 *
 * The first screen users see. They enter a username to get started.
 * No password required — this is a simple project setup.
 *
 * Features:
 *   - Clean, Telegram-inspired UI with app logo
 *   - Username text input with validation
 *   - Loading state while connecting
 *   - Keyboard-aware layout
 *
 * Flow:
 *   1. User types a username
 *   2. Presses "Start Chatting"
 *   3. AuthContext.login() saves the name and connects to server
 *   4. Navigation automatically switches to ChatListScreen
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';

export default function LoginScreen() {
  // ─── State ───────────────────────────────────────────────────
  const [username, setUsername] = useState('');     // Text input value
  const [isConnecting, setIsConnecting] = useState(false); // Loading state
  const [showServerConfig, setShowServerConfig] = useState(false);

  // Get auth actions and server URL config from AuthContext
  const { login, serverUrl, updateServerUrl } = useAuth();
  const [serverInput, setServerInput] = useState(serverUrl);

  /**
   * handleLogin — Validates the username and attempts to log in.
   * Shows an alert if the username is too short.
   * Shows a loading spinner while connecting.
   */
  async function handleLogin() {
    // Validate: username must be at least 2 characters
    if (username.trim().length < 2) {
      Alert.alert('Invalid Username', 'Please enter at least 2 characters.');
      return;
    }

    // Validate: no spaces allowed (keeps things simple)
    if (username.trim().includes(' ')) {
      Alert.alert('Invalid Username', 'Username cannot contain spaces.');
      return;
    }

    setIsConnecting(true);

    try {
      // Apply any edited server URL before connecting
      if (showServerConfig && serverInput.trim() !== serverUrl) {
        await updateServerUrl(serverInput);
      }

      // Attempt to log in via AuthContext
      const success = await login(username);
      if (!success) {
        Alert.alert('Error', 'Could not connect. Please try again.');
      }
      // If successful, navigation switches automatically (see App.js)
    } catch (error) {
      Alert.alert('Connection Error', 'Unable to connect to server.');
    } finally {
      setIsConnecting(false);
    }
  }

  // ─── Render ──────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.content}>
        {/* ── App Logo & Title ── */}
        <View style={styles.logoContainer}>
          {/* Chat bubble icon as the app logo */}
          <View style={styles.logoCircle}>
            <Ionicons name="chatbubbles" size={48} color="#FFFFFF" />
          </View>
          <Text style={styles.appName}>QuickChat</Text>
          <Text style={styles.tagline}>Simple. Fast. Private.</Text>
        </View>

        {/* ── Login Form ── */}
        <View style={styles.formContainer}>
          <Text style={styles.label}>Enter your username</Text>

          {/* Username input field */}
          <View style={styles.inputWrapper}>
            <Ionicons name="person-outline" size={20} color="#999" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              placeholder="e.g., akshit"
              placeholderTextColor="#999"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"       // Don't auto-capitalize
              autoCorrect={false}         // Don't auto-correct
              maxLength={20}              // Limit username length
              returnKeyType="go"          // Show "Go" on keyboard
              onSubmitEditing={handleLogin} // Allow submitting via keyboard
              editable={!isConnecting}     // Disable while connecting
            />
          </View>

          {/* Login button */}
          <TouchableOpacity
            style={[styles.button, isConnecting && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={isConnecting}
            activeOpacity={0.7}
          >
            {isConnecting ? (
              // Show spinner while connecting
              <ActivityIndicator color="#FFF" size="small" />
            ) : (
              <Text style={styles.buttonText}>Start Chatting →</Text>
            )}
          </TouchableOpacity>

          {/* Info text */}
          <Text style={styles.infoText}>
            No account needed — just pick a name and start chatting!
          </Text>

          {/* Collapsible Server Settings for standalone APK usage */}
          <TouchableOpacity
            style={styles.serverToggle}
            onPress={() => {
              setServerInput(serverUrl);
              setShowServerConfig((prev) => !prev);
            }}
          >
            <Ionicons name="server-outline" size={14} color="#0088CC" />
            <Text style={styles.serverToggleText}>
              {showServerConfig ? 'Hide Server URL' : 'Server Settings'}
            </Text>
          </TouchableOpacity>

          {showServerConfig && (
            <View style={styles.serverBox}>
              <Text style={styles.serverLabel}>Express Server URL</Text>
              <TextInput
                style={styles.serverInput}
                placeholder="http://192.168.1.10:3001"
                placeholderTextColor="#999"
                value={serverInput}
                onChangeText={setServerInput}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
            </View>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F0F4F8', // Light gray background
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  // Logo section
  logoContainer: {
    alignItems: 'center',
    marginBottom: 48,
  },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#0088CC', // Telegram blue
    justifyContent: 'center',
    alignItems: 'center',
    // Subtle shadow for depth
    shadowColor: '#0088CC',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  appName: {
    fontSize: 32,
    fontWeight: '700',
    color: '#1A1A2E',
    marginTop: 16,
  },
  tagline: {
    fontSize: 16,
    color: '#666',
    marginTop: 4,
  },
  // Form section
  formContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    // Card shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E6ED',
    marginBottom: 16,
  },
  inputIcon: {
    paddingLeft: 14,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 10,
    fontSize: 16,
    color: '#1A1A2E',
  },
  button: {
    backgroundColor: '#0088CC',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    // Button shadow
    shadowColor: '#0088CC',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  infoText: {
    textAlign: 'center',
    fontSize: 12,
    color: '#999',
    marginTop: 16,
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    paddingVertical: 4,
  },
  serverToggleText: {
    fontSize: 12,
    color: '#0088CC',
    fontWeight: '600',
    marginLeft: 5,
  },
  serverBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E0E6ED',
  },
  serverLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666',
    marginBottom: 6,
  },
  serverInput: {
    backgroundColor: '#F5F7FA',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E6ED',
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#1A1A2E',
  },
});

