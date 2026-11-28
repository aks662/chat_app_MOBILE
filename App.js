/**
 * ================================================================
 *  App.js — ROOT ENTRY POINT
 * ================================================================
 *
 * Main entry point of the QuickChat messenger app.
 * Sets up:
 *   1. AuthProvider  → Manages logged-in user session
 *   2. ChatProvider  → Manages Socket.IO IPC, messages, drafts, and local storage
 *   3. NavigationContainer + Stack Navigator → Screen routing
 *
 * Flow:
 *   - Checking AsyncStorage session → Loading indicator
 *   - Not logged in                 → LoginScreen
 *   - Logged in                     → ChatListScreen ⇄ ChatScreen
 */

import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { ChatProvider } from './src/context/ChatContext';

import LoginScreen from './src/screens/LoginScreen';
import ChatListScreen from './src/screens/ChatListScreen';
import ChatScreen from './src/screens/ChatScreen';

const Stack = createNativeStackNavigator();

/**
 * AppNavigator — Selects which screens to show based on authentication state.
 * Waits for saved session check before rendering Login or ChatList.
 */
function AppNavigator() {
  const { user, isLoading } = useAuth();

  // Show a brief splash loader while checking saved session in AsyncStorage
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0088CC" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#0088CC' }, // Telegram-inspired blue header
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '600', fontSize: 18 },
        animation: 'slide_from_right',
      }}
    >
      {!user ? (
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{ headerShown: false }}
        />
      ) : (
        <>
          <Stack.Screen
            name="ChatList"
            component={ChatListScreen}
            options={{
              title: 'QuickChat',
              headerBackVisible: false,
            }}
          />
          <Stack.Screen
            name="Chat"
            component={ChatScreen}
            options={({ route }) => ({
              title: route.params?.userName || 'Chat',
            })}
          />
        </>
      )}
    </Stack.Navigator>
  );
}

/**
 * App — Root component wrapping the app in AuthProvider, ChatProvider,
 * and React Navigation's NavigationContainer.
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ChatProvider>
          <NavigationContainer>
            <StatusBar style="light" />
            <AppNavigator />
          </NavigationContainer>
        </ChatProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F0F4F8',
  },
});

