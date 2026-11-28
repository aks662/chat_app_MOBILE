/**
 * ================================================================
 *  ChatScreen.js — INDIVIDUAL CHAT / CONVERSATION SCREEN
 * ================================================================
 *
 * The core messaging screen where users send and receive messages.
 * Styled like Telegram with message bubbles, typing indicators,
 * and an input bar.
 *
 * Features:
 *   - Real-time message display (sent = right/green, received = left/white)
 *   - Auto-scroll to latest message
 *   - Typing indicator ("typing..." shown when other user is typing)
 *   - Draft preservation (unsent text saved when leaving screen)
 *   - Long-press to delete a message (mutual delete for both users)
 *   - Online/offline status in header
 *   - Keyboard-aware layout (input bar rises above keyboard)
 *
 * IPC Flow:
 *   User types → sendMessage() → IPC:MESSAGE_SEND → Server → IPC:MESSAGE_RECEIVE → Both users
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import MessageBubble from '../components/MessageBubble';

export default function ChatScreen({ route, navigation }) {
  // ─── Route Params ────────────────────────────────────────────
  // These are passed from ChatListScreen when a user is tapped
  const { userName, userOnline } = route.params;

  // ─── State & Context ─────────────────────────────────────────
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const {
    users,
    chatMessages,
    typingUsers,
    generateChatId,
    sendMessage,
    deleteMessage,
    requestChatHistory,
    loadLocalMessages,
    markChatAsRead,
    startTyping,
    stopTyping,
    updateDraft,
    getDraft,
  } = useChat();

  const [inputText, setInputText] = useState('');  // Current text in input field
  const [isLoading, setIsLoading] = useState(true); // Loading messages state

  // Refs
  const flatListRef = useRef(null);    // Reference to the message list (for auto-scroll)
  const typingTimerRef = useRef(null); // Timer for typing indicator debounce

  // Generate the chat ID for this conversation
  const chatId = generateChatId(userName);

  // Get messages for this specific chat
  const messages = chatMessages[chatId] || [];

  // Live online status from ChatContext (falls back to route param)
  const livePartner = users.find((u) => u.username === userName);
  const isOnline = livePartner ? livePartner.online : userOnline;

  // Check if the other user is currently typing
  const isOtherTyping = typingUsers[userName] || false;

  // ─── Header Configuration ────────────────────────────────────
  // Customize the header to show the chat partner's name and live status
  useEffect(() => {
    navigation.setOptions({
      title: userName,
      headerTitle: () => (
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>{userName}</Text>
          <Text style={styles.headerSubtitle}>
            {isOtherTyping
              ? 'typing...'
              : isOnline
              ? 'online'
              : 'offline'}
          </Text>
        </View>
      ),
    });
  }, [navigation, userName, isOnline, isOtherTyping]);

  // ─── Load Messages & Draft on Mount ──────────────────────────
  useEffect(() => {
    /**
     * initializeChat — Loads cached messages from device storage,
     * restores any saved draft, and requests fresh history from server.
     */
    async function initializeChat() {
      setIsLoading(true);

      // 1. Load messages from device storage (instant, cached)
      await loadLocalMessages(chatId);

      // 2. Load saved draft (unsent text from previous visit)
      const savedDraft = await getDraft(chatId);
      if (savedDraft) {
        setInputText(savedDraft);
      }

      // 3. Request fresh message history from server (IPC call)
      requestChatHistory(chatId);

      setIsLoading(false);
    }

    initializeChat();
  }, [chatId]);

  // ─── Save Draft on Unmount ───────────────────────────────────
  // When the user navigates away, save whatever they've typed
  useEffect(() => {
    return () => {
      // This runs when the screen is unmounted (user navigates back)
      // Note: we use a ref-based approach because the cleanup function
      // captures the initial inputText value. The actual save happens
      // in handleTextChange via debounce.
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  // ─── Auto-Scroll & Mark Read ─────────────────────────────────
  // Scroll to the latest message and clear unread count while viewing this chat
  useEffect(() => {
    markChatAsRead(chatId);
    if (messages.length > 0) {
      // Small delay to ensure the list has rendered the new item
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [chatId, messages.length, markChatAsRead]);

  // ─── Event Handlers ──────────────────────────────────────────

  /**
   * handleTextChange — Called every time the user types in the input.
   * Updates the input text, saves a draft (debounced), and
   * sends typing indicators to the other user.
   *
   * @param {string} text - The current input text
   */
  function handleTextChange(text) {
    setInputText(text);

    // Save draft after user stops typing for 500ms (debounced)
    // This avoids saving on every keystroke (would be wasteful)
    updateDraft(chatId, text);

    // Send typing indicator to the other user
    if (text.length > 0) {
      startTyping(userName);

      // Clear existing typing timer
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }

      // Stop typing indicator after 2 seconds of no typing
      typingTimerRef.current = setTimeout(() => {
        stopTyping(userName);
      }, 2000);
    } else {
      // Input is empty → stop typing indicator
      stopTyping(userName);
    }
  }

  /**
   * handleSend — Sends the current input text as a message.
   * Clears the input, sends via IPC, and provides haptic feedback.
   */
  function handleSend() {
    const text = inputText.trim();
    if (!text) return;

    // Send the message via IPC (ChatContext → Socket.IO → Server)
    sendMessage(userName, text);

    // Clear the input field
    setInputText('');

    // Stop typing indicator
    stopTyping(userName);
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    // Haptic feedback on send (subtle vibration)
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  /**
   * handleDeleteMessage — Shows a confirmation dialog and deletes
   * a message from both sides (mutual delete).
   *
   * @param {object} message - The message object to delete
   */
  function handleDeleteMessage(message) {
    // Haptic feedback on long press
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    Alert.alert(
      'Delete Message',
      'This message will be deleted for both you and the recipient.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete for Everyone',
          style: 'destructive',
          onPress: () => {
            // Send delete request via IPC
            deleteMessage(message.id, chatId);
          },
        },
      ]
    );
  }

  /**
   * renderMessage — Renders a single message bubble.
   * Determines if the message was sent by the current user
   * and passes appropriate styling props.
   *
   * @param {object} param - FlatList render item param
   * @param {object} param.item - The message object
   */
  function renderMessage({ item }) {
    const isMine = item.from === user; // Did I send this message?

    return (
      <MessageBubble
        message={item}
        isMine={isMine}
        onLongPress={() => handleDeleteMessage(item)}
      />
    );
  }

  /**
   * renderTypingIndicator — Shows "typing..." when the other user is typing.
   * Displayed as the list footer (below the last message).
   */
  function renderTypingIndicator() {
    if (!isOtherTyping) return null;

    return (
      <View style={styles.typingContainer}>
        <View style={styles.typingBubble}>
          <View style={styles.typingDots}>
            <View style={[styles.dot, styles.dot1]} />
            <View style={[styles.dot, styles.dot2]} />
            <View style={[styles.dot, styles.dot3]} />
          </View>
        </View>
      </View>
    );
  }

  /**
   * renderEmptyChat — Shows a prompt when the conversation has no messages yet.
   */
  function renderEmptyChat() {
    return (
      <View style={styles.emptyChatContainer}>
        <Ionicons name="chatbubble-ellipses-outline" size={48} color="#CCC" />
        <Text style={styles.emptyChatText}>No messages yet</Text>
        <Text style={styles.emptyChatSubtext}>
          Say hello to {userName}! 👋
        </Text>
      </View>
    );
  }

  // ─── Render ──────────────────────────────────────────────────
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 80}
    >
      {/* ── Message List ── */}
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={renderEmptyChat}
        ListFooterComponent={renderTypingIndicator}
        contentContainerStyle={[
          styles.messageList,
          messages.length === 0 && styles.emptyMessageList,
        ]}
        // Performance optimizations
        initialNumToRender={20}
        maxToRenderPerBatch={10}
        windowSize={10}
        // Auto-scroll behavior
        onContentSizeChange={() => {
          if (messages.length > 0) {
            flatListRef.current?.scrollToEnd({ animated: false });
          }
        }}
      />

      {/* ── Input Bar ── */}
      <View style={[styles.inputBar, { paddingBottom: Math.max(8, insets.bottom) }]}>
        {/* Text input */}
        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.textInput}
            placeholder="Message..."
            placeholderTextColor="#999"
            value={inputText}
            onChangeText={handleTextChange}
            multiline                    // Allow multi-line messages
            maxLength={2000}             // Max message length
            returnKeyType="default"      // "Return" key (not "Send" — allows newlines)
          />
        </View>

        {/* Send button (only visible when there's text) */}
        {inputText.trim().length > 0 && (
          <TouchableOpacity
            style={styles.sendButton}
            onPress={handleSend}
            activeOpacity={0.7}
          >
            <Ionicons name="send" size={20} color="#FFF" />
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E8ECF0', // Light gray chat background (Telegram-style)
  },
  // Header
  headerTitleContainer: {
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '600',
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    marginTop: 1,
  },
  // Message list
  messageList: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  emptyMessageList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  // Empty chat state
  emptyChatContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyChatText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#999',
    marginTop: 12,
  },
  emptyChatSubtext: {
    fontSize: 14,
    color: '#BBB',
    marginTop: 4,
  },
  // Typing indicator
  typingContainer: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  typingBubble: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'flex-start',
    maxWidth: 70,
  },
  typingDots: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#999',
    marginHorizontal: 2,
    opacity: 0.4,
  },
  dot1: { opacity: 0.4 },
  dot2: { opacity: 0.6 },
  dot3: { opacity: 0.8 },
  // Input bar
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#FFF',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
  },
  inputWrapper: {
    flex: 1,
    backgroundColor: '#F0F4F8',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 10 : 4,
    marginRight: 8,
    maxHeight: 120, // Limit multi-line expansion
  },
  textInput: {
    fontSize: 16,
    color: '#1A1A2E',
    maxHeight: 100,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0088CC',
    justifyContent: 'center',
    alignItems: 'center',
    // Subtle shadow
    shadowColor: '#0088CC',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
});

