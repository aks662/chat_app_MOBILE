/**
 * ================================================================
 *  ChatListItem.js — SINGLE CHAT/USER ITEM IN THE LIST
 * ================================================================
 *
 * Renders one row in the chat list, showing:
 *   - User avatar (colored circle with initial)
 *   - Username
 *   - Online/offline status (green dot)
 *   - Last message preview
 *   - Last message time
 *   - Unread count badge
 *   - Draft indicator
 *
 * Styled like Telegram's conversation list items.
 *
 * Props:
 *   @param {object}   user         - User object { username, online, avatar, lastSeen }
 *   @param {object}   lastMessage  - Last message in this chat (or null)
 *   @param {number}   unreadCount  - Number of unread messages
 *   @param {string}   draft        - Draft text (unsent message) or empty string
 *   @param {function} onPress      - Callback when the item is tapped
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { formatTime, getInitials, truncateText, formatLastSeen } from '../utils/helpers';

export default function ChatListItem({ user, lastMessage, unreadCount, draft, onPress }) {
  /**
   * getPreviewText — Determines what text to show as the message preview.
   * Priority:
   *   1. Draft text (if exists, shown with "Draft:" prefix)
   *   2. Last message text
   *   3. "Tap to start chatting" (if no messages yet)
   */
  function getPreviewText() {
    if (draft && draft.trim().length > 0) {
      return { text: `Draft: ${truncateText(draft, 35)}`, isDraft: true };
    }
    if (lastMessage) {
      return { text: truncateText(lastMessage.text, 35), isDraft: false };
    }
    if (!user.online && user.lastSeen) {
      return { text: formatLastSeen(user.lastSeen), isDraft: false };
    }
    return { text: 'Tap to start chatting', isDraft: false };
  }

  const preview = getPreviewText();

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.6}
    >
      {/* ── Avatar Circle ── */}
      <View style={[styles.avatar, { backgroundColor: user.avatar || '#0088CC' }]}>
        <Text style={styles.avatarText}>
          {/* Show the first letter of the username */}
          {getInitials(user.username)}
        </Text>

        {/* Online indicator (green dot) */}
        {user.online && <View style={styles.onlineDot} />}
      </View>

      {/* ── Text Content (name, preview, status) ── */}
      <View style={styles.textContainer}>
        {/* Top row: username + time */}
        <View style={styles.topRow}>
          <Text style={styles.username} numberOfLines={1}>
            {user.username}
          </Text>
          {/* Show timestamp of last message */}
          {lastMessage && (
            <Text style={styles.time}>
              {formatTime(lastMessage.timestamp)}
            </Text>
          )}
        </View>

        {/* Bottom row: message preview + unread badge */}
        <View style={styles.bottomRow}>
          <Text
            style={[
              styles.preview,
              preview.isDraft && styles.draftText,         // Red color for drafts
              !lastMessage && !preview.isDraft && styles.hintText, // Gray for hints
            ]}
            numberOfLines={1}
          >
            {preview.text}
          </Text>

          {/* Unread message count badge */}
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {unreadCount > 99 ? '99+' : unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    // Bottom border separator
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F0F0F0',
  },

  // Avatar circle
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  avatarText: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '600',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#4CAF50',  // Green = online
    borderWidth: 2,
    borderColor: '#FFF',          // White ring around the dot
  },

  // Text content
  textContainer: {
    flex: 1,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  username: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A1A2E',
    flex: 1,
  },
  time: {
    fontSize: 12,
    color: '#999',
    marginLeft: 8,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  preview: {
    fontSize: 14,
    color: '#666',
    flex: 1,
  },
  draftText: {
    color: '#E53935', // Red for draft indicator
    fontStyle: 'italic',
  },
  hintText: {
    color: '#BBB',
    fontStyle: 'italic',
  },

  // Unread badge
  badge: {
    backgroundColor: '#0088CC',
    borderRadius: 12,
    minWidth: 22,
    height: 22,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginLeft: 8,
  },
  badgeText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
});

