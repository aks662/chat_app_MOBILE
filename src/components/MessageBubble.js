/**
 * ================================================================
 *  MessageBubble.js — CHAT MESSAGE BUBBLE COMPONENT
 * ================================================================
 *
 * Renders a single message as a bubble (like Telegram/WhatsApp).
 * - Sent messages (mine) appear on the RIGHT with a green background
 * - Received messages appear on the LEFT with a white background
 *
 * Props:
 *   @param {object} message   - The message object { id, text, from, timestamp, ... }
 *   @param {boolean} isMine   - True if this message was sent by the current user
 *   @param {function} onLongPress - Callback when the message is long-pressed (for delete)
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatTime } from '../utils/helpers';

export default function MessageBubble({ message, isMine, onLongPress }) {
  return (
    <TouchableOpacity
      onLongPress={onLongPress}  // Long-press triggers delete dialog
      activeOpacity={0.8}
      delayLongPress={500}       // 500ms hold to trigger long press
      style={[
        styles.wrapper,
        isMine ? styles.wrapperRight : styles.wrapperLeft, // Position left or right
      ]}
    >
      {/* The bubble container */}
      <View
        style={[
          styles.bubble,
          isMine ? styles.bubbleMine : styles.bubbleTheirs, // Color based on sender
        ]}
      >
        {/* Message text */}
        <Text
          style={[
            styles.messageText,
            isMine ? styles.textMine : styles.textTheirs,
          ]}
        >
          {message.text}
        </Text>

        {/* Timestamp and read status */}
        <View style={styles.metaRow}>
          <Text
            style={[
              styles.timestamp,
              isMine ? styles.timestampMine : styles.timestampTheirs,
            ]}
          >
            {/* Format the ISO timestamp to a readable time like "2:30 PM" */}
            {formatTime(message.timestamp)}
          </Text>

          {/* Show double-check icon for sent messages (like WhatsApp/Telegram) */}
          {isMine && (
            <Ionicons
              name="checkmark-done"
              size={14}
              color="#4CAF50"
              style={styles.checkIcon}
            />
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Wrapper positions the bubble left or right
  wrapper: {
    marginVertical: 2,
    paddingHorizontal: 4,
  },
  wrapperRight: {
    alignItems: 'flex-end',   // Sent messages → right side
  },
  wrapperLeft: {
    alignItems: 'flex-start', // Received messages → left side
  },

  // The bubble itself
  bubble: {
    maxWidth: '78%',           // Don't take up the full width
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  bubbleMine: {
    backgroundColor: '#EFFDDE', // Light green (Telegram sent message color)
    borderBottomRightRadius: 4, // Pointy corner on sender side
  },
  bubbleTheirs: {
    backgroundColor: '#FFFFFF', // White (received message)
    borderBottomLeftRadius: 4,  // Pointy corner on receiver side
    // Subtle shadow for depth
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },

  // Message text
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  textMine: {
    color: '#1A1A2E',
  },
  textTheirs: {
    color: '#1A1A2E',
  },

  // Timestamp row (time + check icon)
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 4,
  },
  timestamp: {
    fontSize: 11,
  },
  timestampMine: {
    color: '#6B9F78',  // Darker green for readability on green bubble
  },
  timestampTheirs: {
    color: '#999',
  },
  checkIcon: {
    marginLeft: 4,
  },
});

