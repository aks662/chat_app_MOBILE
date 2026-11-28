/**
 * ================================================================
 *  ChatListScreen.js — CONTACTS & CONVERSATION LIST
 * ================================================================
 *
 * The main screen after login. Shows all users and conversations.
 * Styled like Telegram's chat list — clean and minimal.
 *
 * Features:
 *   - List of all registered users (online = green dot)
 *   - Last message preview for each conversation
 *   - Unread message count badge
 *   - Draft indicator (shows "Draft:" if unsent text exists)
 *   - Pull-to-refresh to reload user list
 *   - Logout button in header
 *   - Tap a user to open the chat
 *
 * Navigation:
 *   Tapping a user navigates to ChatScreen with the user's info.
 */

import React, { useEffect, useCallback, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { getServerUrl } from '../config/socket';
import ChatListItem from '../components/ChatListItem';

export default function ChatListScreen({ navigation }) {
  // ─── State & Context ─────────────────────────────────────────
  const { user, logout, isConnected } = useAuth();
  const { users, generateChatId, getLastMessage, getUnreadCount, drafts, refreshUsers } = useChat();
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // ─── Header Configuration ────────────────────────────────────
  // Set up the header with the user's name and a logout button
  useEffect(() => {
    navigation.setOptions({
      // Show "QuickChat" as the title
      title: 'QuickChat',
      // Right side: logout button
      headerRight: () => (
        <TouchableOpacity
          onPress={handleLogout}
          style={styles.headerButton}
        >
          <Ionicons name="log-out-outline" size={24} color="#FFF" />
        </TouchableOpacity>
      ),
      // Left side: show logged-in user info
      headerLeft: () => (
        <View style={styles.headerLeft}>
          <View style={styles.headerAvatar}>
            <Text style={styles.headerAvatarText}>
              {user ? user.charAt(0).toUpperCase() : '?'}
            </Text>
          </View>
        </View>
      ),
    });
  }, [navigation, user]);

  /**
   * handleLogout — Confirms and executes logout.
   * Shows an alert dialog before logging out.
   */
  function handleLogout() {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: () => logout(),
        },
      ]
    );
  }

  /**
   * handleRefresh — Pull-to-refresh handler.
   * Fetches latest user list from the server and reconnects if needed.
   */
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshUsers();
    setRefreshing(false);
  }, [refreshUsers]);

  /**
   * handleUserPress — Opens a chat when a user is tapped.
   * Navigates to ChatScreen with the selected user's info.
   *
   * @param {object} chatUser - The user object to chat with
   */
  function handleUserPress(chatUser) {
    navigation.navigate('Chat', {
      userName: chatUser.username,
      userAvatar: chatUser.avatar,
      userOnline: chatUser.online,
    });
  }

  /**
   * filteredUsers — Filters contacts by the search query, then sorts:
   *   1. Users with messages come first (recent conversations)
   *   2. Online users come before offline users
   *   3. Alphabetical within each group
   */
  const filteredUsers = users.filter((u) =>
    u.username.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    const chatIdA = generateChatId(a.username);
    const chatIdB = generateChatId(b.username);
    const lastMsgA = getLastMessage(chatIdA);
    const lastMsgB = getLastMessage(chatIdB);

    // Users with messages come first
    if (lastMsgA && !lastMsgB) return -1;
    if (!lastMsgA && lastMsgB) return 1;

    // Sort by last message time (most recent first)
    if (lastMsgA && lastMsgB) {
      return new Date(lastMsgB.timestamp) - new Date(lastMsgA.timestamp);
    }

    // Online users come before offline
    if (a.online && !b.online) return -1;
    if (!a.online && b.online) return 1;

    // Alphabetical fallback
    return a.username.localeCompare(b.username);
  });

  /**
   * renderItem — Renders a single user/chat in the list.
   * Uses the ChatListItem component for the UI.
   */
  function renderItem({ item }) {
    const chatId = generateChatId(item.username);
    const lastMessage = getLastMessage(chatId);
    const unreadCount = getUnreadCount(chatId);
    const draft = drafts[chatId] || '';

    return (
      <ChatListItem
        user={item}
        lastMessage={lastMessage}
        unreadCount={unreadCount}
        draft={draft}
        onPress={() => handleUserPress(item)}
      />
    );
  }

  /**
   * renderEmptyState — Shows a friendly message when no users are online.
   */
  function renderEmptyState() {
    return (
      <View style={styles.emptyContainer}>
        <Ionicons name="people-outline" size={64} color="#CCC" />
        <Text style={styles.emptyTitle}>No one here yet</Text>
        <Text style={styles.emptySubtitle}>
          Waiting for other users to join...
        </Text>
        <Text style={styles.emptyHint}>
          Open the app on another device or simulator{'\n'}and log in with a different username
        </Text>
      </View>
    );
  }

  // ─── Render ──────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      {/* Connection status banner shown only when disconnected from Express server */}
      {!isConnected && (
        <View style={styles.offlineBanner}>
          <Ionicons name="cloud-offline-outline" size={16} color="#FFF" />
          <Text style={styles.offlineBannerText}>
            Connecting to server ({getServerUrl()})...
          </Text>
        </View>
      )}

      {/* Search bar to filter contacts */}
      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color="#999" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search users..."
          placeholderTextColor="#999"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color="#999" />
          </TouchableOpacity>
        )}
      </View>

      {/* User/Chat list */}
      <FlatList
        data={sortedUsers}
        renderItem={renderItem}
        keyExtractor={(item) => item.username}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={['#0088CC']}      // Android spinner color
            tintColor="#0088CC"        // iOS spinner color
          />
        }
        contentContainerStyle={
          sortedUsers.length === 0 ? styles.emptyList : undefined
        }
      />
    </View>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  // Header styles
  headerButton: {
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
  },
  headerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerAvatarText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
  },
  // Search bar
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F4F8',
    marginHorizontal: 12,
    marginVertical: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 15,
    color: '#1A1A2E',
    paddingVertical: 2,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E53935',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  offlineBannerText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '500',
    marginLeft: 6,
  },
  // Empty state
  emptyContainer: {
    alignItems: 'center',
    paddingTop: 80,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
    textAlign: 'center',
  },
  emptyHint: {
    fontSize: 12,
    color: '#BBB',
    marginTop: 24,
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyList: {
    flexGrow: 1,
  },
});

