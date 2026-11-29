/**
 * ================================================================
 *  ChatContext.js — CHAT & MESSAGING CONTEXT (IPC Client)
 * ================================================================
 *
 * This is the core messaging engine of the app. It manages:
 *   1. Real-time message receiving via Socket.IO (IPC)
 *   2. User list (who's online/offline)
 *   3. Message sending, deleting
 *   4. Typing indicators
 *   5. Local message caching (AsyncStorage)
 *   6. Draft management (unsent messages)
 *
 * IPC Architecture:
 *   This context acts as the "client process" in our IPC setup.
 *   It listens for IPC messages from the server (broker) and
 *   dispatches actions accordingly. All communication with the
 *   server goes through typed IPC events.
 *
 * Usage in any component:
 *   const { users, sendMessage, deleteMessage, ... } = useChat();
 */

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import socket, { IPC, getServerUrl } from '../config/socket';
import { useAuth } from './AuthContext';
import {
  saveMessages,
  loadMessages,
  loadAllCachedMessages,
  loadAllDrafts,
  saveDraft,
  loadDraft,
  clearDraft,
} from '../services/storageService';
import {
  DEFAULT_DEMO_CONTACTS,
  createLocalId,
  seedDemoChatsIfNeeded,
  generateLocalReply,
} from '../services/localIpcService';

// Create the context
const ChatContext = createContext(null);

/**
 * ChatProvider — Wraps the app and provides all chat functionality.
 * Listens to IPC events from the server and updates state accordingly.
 *
 * @param {object} props
 * @param {React.ReactNode} props.children - Child components
 */
export function ChatProvider({ children }) {
  // ─── State ───────────────────────────────────────────────────
  const { user } = useAuth();                      // Current logged-in user
  const [users, setUsers] = useState([]);           // List of all registered users
  const [chatMessages, setChatMessages] = useState({}); // Messages by chatId: { chatId: [msg, ...] }
  const [typingUsers, setTypingUsers] = useState({}); // Who's typing: { username: true }
  const [drafts, setDrafts] = useState({});          // Draft messages: { chatId: 'text' }

  // Refs to avoid stale closures in socket callbacks
  const chatMessagesRef = useRef(chatMessages);
  const draftsRef = useRef(drafts);
  const userRef = useRef(user);
  const typingTimersRef = useRef({}); // Per-sender typing expiry timers

  // Keep refs in sync with state
  useEffect(() => { chatMessagesRef.current = chatMessages; }, [chatMessages]);
  useEffect(() => { draftsRef.current = drafts; }, [drafts]);
  useEffect(() => { userRef.current = user; }, [user]);

  /**
   * extractPartnerFromChatId — Extracts the other participant's username
   * from a sorted chatId string relative to the logged-in user.
   *
   * @param {string} chatId - Combined chat ID
   * @param {string} currentUser - Logged-in username
   * @returns {string|null} Partner username or null
   */
  function extractPartnerFromChatId(chatId, currentUser) {
    if (!chatId || !currentUser) return null;
    if (chatId.startsWith(`${currentUser}_`)) {
      return chatId.slice(currentUser.length + 1);
    }
    if (chatId.endsWith(`_${currentUser}`)) {
      return chatId.slice(0, chatId.length - currentUser.length - 1);
    }
    return null;
  }

  /**
   * generateAvatarColor — Generates a consistent avatar color for cached contacts.
   *
   * @param {string} username - Contact username
   * @returns {string} HSL color string
   */
  function generateAvatarColor(username) {
    let hash = 0;
    for (let i = 0; i < username.length; i++) {
      hash = username.charCodeAt(i) + ((hash << 5) - hash);
    }
    return `hsl(${Math.abs(hash % 360)}, 60%, 45%)`;
  }

  /**
   * mergeUsersWithCachedPartners — Combines server-reported users with
   * locally cached contacts so offline history & drafts remain accessible.
   */
  function mergeUsersWithCachedPartners(serverUsers, cachedMsgs, cachedDrafts, currentUser) {
    const map = new Map();
    for (const u of serverUsers) {
      if (u.username !== currentUser) {
        map.set(u.username, u);
      }
    }

    const allChatIds = new Set([
      ...Object.keys(cachedMsgs || {}),
      ...Object.keys(cachedDrafts || {}),
    ]);

    for (const chatId of allChatIds) {
      const partner = extractPartnerFromChatId(chatId, currentUser);
      if (partner && partner !== currentUser && !map.has(partner)) {
        map.set(partner, {
          username: partner,
          online: false,
          lastSeen: null,
          avatar: generateAvatarColor(partner),
        });
      }
    }

    return Array.from(map.values());
  }

  // ─── Hydrate cached messages & drafts from AsyncStorage on login ──
  useEffect(() => {
    if (!user) {
      setUsers([]);
      setChatMessages({});
      setTypingUsers({});
      setDrafts({});
      return;
    }

    /**
     * hydrateFromStorage — Seeds starter standalone chats on first launch, then
     * loads all saved messages and drafts from device local storage.
     */
    async function hydrateFromStorage() {
      await seedDemoChatsIfNeeded(user);
      const [cachedMessages, cachedDrafts] = await Promise.all([
        loadAllCachedMessages(),
        loadAllDrafts(),
      ]);
      setChatMessages(cachedMessages);
      setDrafts(cachedDrafts);
      const baseContacts = socket.connected ? [] : DEFAULT_DEMO_CONTACTS;
      setUsers((prev) =>
        mergeUsersWithCachedPartners(
          prev.length > 0 ? prev : baseContacts,
          cachedMessages,
          cachedDrafts,
          user
        )
      );
    }

    hydrateFromStorage();
  }, [user]);

  // ─── IPC Event Listeners ───────────────────────────────────
  // Set up listeners for all IPC messages from the server.
  // These run once when the user logs in and clean up on logout.

  useEffect(() => {
    if (!user) return; // Don't listen if not logged in

    /**
     * IPC:USERS_LIST — Server broadcasts the updated user list.
     * Merge with any locally cached contacts so old chats/drafts stay visible.
     */
    function handleUsersList(data) {
      setUsers(() =>
        mergeUsersWithCachedPartners(
          data.users || [],
          chatMessagesRef.current,
          draftsRef.current,
          userRef.current
        )
      );
    }

    /**
     * IPC:MESSAGE_RECEIVE — Server delivers a new message.
     * We add it to the local state AND save to device storage.
     * This handles both sent confirmations and incoming messages.
     */
    function handleMessageReceive(data) {
      const { message } = data;
      const { chatId } = message;

      setChatMessages((prev) => {
        // Get existing messages for this chat
        const existing = prev[chatId] || [];

        // Avoid duplicates (server sends confirmation to sender too)
        const alreadyExists = existing.some((m) => m.id === message.id);
        if (alreadyExists) return prev;

        // Add the new message and sort by timestamp
        const updated = [...existing, message].sort(
          (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
        );

        // Persist to device storage (async, non-blocking)
        saveMessages(chatId, updated);

        return { ...prev, [chatId]: updated };
      });
    }

    /**
     * IPC:MESSAGE_DELETED — Server confirms a message was deleted.
     * Remove it from local state AND device storage (mutual delete).
     */
    function handleMessageDeleted(data) {
      const { messageId, chatId } = data;

      setChatMessages((prev) => {
        const existing = prev[chatId] || [];
        const updated = existing.filter((m) => m.id !== messageId);

        // Persist the deletion to device storage
        saveMessages(chatId, updated);

        return { ...prev, [chatId]: updated };
      });
    }

    /**
     * IPC:MESSAGES_HISTORY — Server sends chat history.
     * Merge with local messages while removing any mutually deleted IDs.
     */
    function handleMessagesHistory(data) {
      const { chatId, messages: serverMessages, deletedIds = [] } = data;
      const deletedSet = new Set(deletedIds);

      setChatMessages((prev) => {
        // Keep local messages that haven't been mutually deleted
        const localMessages = (prev[chatId] || []).filter((m) => !deletedSet.has(m.id));
        const serverIds = new Set(serverMessages.map((m) => m.id));
        const localOnly = localMessages.filter((m) => !serverIds.has(m.id));
        const merged = [...serverMessages, ...localOnly].sort(
          (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
        );

        // Persist merged messages
        saveMessages(chatId, merged);

        return { ...prev, [chatId]: merged };
      });
    }

    /**
     * IPC:TYPING_START — Another user started typing in a chat.
     * Resets the 3s expiry timer per sender so continuous typing stays visible.
     */
    function handleTypingStart(data) {
      const { from } = data;
      setTypingUsers((prev) => ({ ...prev, [from]: true }));

      if (typingTimersRef.current[from]) {
        clearTimeout(typingTimersRef.current[from]);
      }

      typingTimersRef.current[from] = setTimeout(() => {
        setTypingUsers((prev) => {
          const updated = { ...prev };
          delete updated[from];
          return updated;
        });
        delete typingTimersRef.current[from];
      }, 3000);
    }

    /**
     * IPC:TYPING_STOP — Another user stopped typing.
     * Clears any pending expiry timer and hides the typing indicator.
     */
    function handleTypingStop(data) {
      const { from } = data;
      if (typingTimersRef.current[from]) {
        clearTimeout(typingTimersRef.current[from]);
        delete typingTimersRef.current[from];
      }
      setTypingUsers((prev) => {
        const updated = { ...prev };
        delete updated[from];
        return updated;
      });
    }

    // ── Register all IPC listeners ──
    socket.on(IPC.USERS_LIST, handleUsersList);
    socket.on(IPC.MESSAGE_RECEIVE, handleMessageReceive);
    socket.on(IPC.MESSAGE_DELETED, handleMessageDeleted);
    socket.on(IPC.MESSAGES_HISTORY, handleMessagesHistory);
    socket.on(IPC.TYPING_START, handleTypingStart);
    socket.on(IPC.TYPING_STOP, handleTypingStop);

    // ── Cleanup: remove listeners and timers when user logs out ──
    return () => {
      socket.off(IPC.USERS_LIST, handleUsersList);
      socket.off(IPC.MESSAGE_RECEIVE, handleMessageReceive);
      socket.off(IPC.MESSAGE_DELETED, handleMessageDeleted);
      socket.off(IPC.MESSAGES_HISTORY, handleMessagesHistory);
      socket.off(IPC.TYPING_START, handleTypingStart);
      socket.off(IPC.TYPING_STOP, handleTypingStop);

      Object.values(typingTimersRef.current).forEach(clearTimeout);
      typingTimersRef.current = {};
    };
  }, [user]);

  // ─── Action Functions ──────────────────────────────────────
  // These are called by screen components to perform chat actions.

  /**
   * generateChatId — Creates a consistent chat ID for two users.
   * Sorts alphabetically so "alice_bob" always equals "bob_alice".
   *
   * @param {string} otherUser - The other user's username
   * @returns {string} The chat ID
   */
  const generateChatId = useCallback(
    (otherUser) => {
      if (!user) return '';
      return [user, otherUser].sort().join('_');
    },
    [user]
  );

  /**
   * sendMessage — Sends a text message to another user.
   * Emits an IPC message to the server, which routes it to the recipient.
   *
   * @param {string} to - Recipient username
   * @param {string} text - Message content
   */
  const sendMessage = useCallback(
    (to, text) => {
      if (!text || !text.trim() || !user) return;
      const cleanText = text.trim();
      const chatId = generateChatId(to);

      if (socket.connected) {
        // Live server mode: send via Socket.IO IPC
        socket.emit(IPC.MESSAGE_SEND, {
          to,
          text: cleanText,
        });
      } else {
        // Standalone APK mode: process via local IPC bus & AsyncStorage
        const outgoingMsg = {
          id: createLocalId(),
          chatId,
          from: user,
          to,
          text: cleanText,
          timestamp: new Date().toISOString(),
          read: true,
          replyTo: null,
        };

        setChatMessages((prev) => {
          const updated = [...(prev[chatId] || []), outgoingMsg];
          saveMessages(chatId, updated);
          return { ...prev, [chatId]: updated };
        });

        // Simulate realistic typing + reply from demo contact
        const isDemoContact = DEFAULT_DEMO_CONTACTS.some((c) => c.username === to);
        if (isDemoContact) {
          setTimeout(() => {
            setTypingUsers((prev) => ({ ...prev, [to]: true }));
          }, 350);

          setTimeout(() => {
            setTypingUsers((prev) => {
              const next = { ...prev };
              delete next[to];
              return next;
            });

            const replyMsg = {
              id: createLocalId(),
              chatId,
              from: to,
              to: user,
              text: generateLocalReply(to, cleanText),
              timestamp: new Date().toISOString(),
              read: false,
              replyTo: null,
            };

            setChatMessages((prev) => {
              const updated = [...(prev[chatId] || []), replyMsg];
              saveMessages(chatId, updated);
              return { ...prev, [chatId]: updated };
            });
          }, 1150);
        }
      }

      // Clear the draft for this chat (message was sent)
      clearDraft(chatId);
      setDrafts((prev) => {
        const updated = { ...prev };
        delete updated[chatId];
        return updated;
      });
    },
    [user, generateChatId]
  );

  /**
   * deleteMessage — Requests deletion of a message from both sides.
   * Uses the live Express IPC server when connected, or removes directly
   * from local state and AsyncStorage in standalone mode.
   *
   * @param {string} messageId - ID of the message to delete
   * @param {string} chatId - ID of the chat containing the message
   */
  const deleteMessage = useCallback((messageId, chatId) => {
    if (socket.connected) {
      socket.emit(IPC.MESSAGE_DELETE, { messageId, chatId });
      return;
    }

    setChatMessages((prev) => {
      const existing = prev[chatId] || [];
      const updated = existing.filter((m) => m.id !== messageId);
      saveMessages(chatId, updated);
      return { ...prev, [chatId]: updated };
    });
  }, []);

  /**
   * requestChatHistory — Asks the server for the message history
   * of a specific chat. Used when opening a conversation.
   *
   * @param {string} chatId - The chat ID to get history for
   */
  const requestChatHistory = useCallback((chatId) => {
    if (socket.connected) {
      socket.emit(IPC.MESSAGES_HISTORY, { chatId });
    }
  }, []);

  /**
   * loadLocalMessages — Loads cached messages from device storage.
   * Called when opening a chat to show messages immediately
   * (before server history arrives).
   *
   * @param {string} chatId - The chat ID to load messages for
   */
  const loadLocalMessages = useCallback(async (chatId) => {
    const localMsgs = await loadMessages(chatId);
    if (localMsgs.length > 0) {
      setChatMessages((prev) => ({
        ...prev,
        [chatId]: localMsgs,
      }));
    }
  }, []);

  /**
   * startTyping — Notifies the server (and the recipient) that
   * the current user has started typing.
   *
   * @param {string} to - The username of the chat partner
   */
  const startTyping = useCallback(
    (to) => {
      if (!user || !socket.connected) return;
      socket.emit(IPC.TYPING_START, { to });
    },
    [user]
  );

  /**
   * stopTyping — Notifies the server that the current user
   * has stopped typing.
   *
   * @param {string} to - The username of the chat partner
   */
  const stopTyping = useCallback(
    (to) => {
      if (!user || !socket.connected) return;
      socket.emit(IPC.TYPING_STOP, { to });
    },
    [user]
  );

  /**
   * updateDraft — Saves a draft message for a chat.
   * This persists the unsent text to device storage so it's
   * still there when the user switches chats and comes back.
   *
   * @param {string} chatId - The chat ID to save the draft for
   * @param {string} text - The draft text
   */
  const updateDraft = useCallback((chatId, text) => {
    // Update in-memory state (immediate)
    setDrafts((prev) => ({ ...prev, [chatId]: text }));
    // Persist to device storage (async)
    saveDraft(chatId, text);
  }, []);

  /**
   * getDraft — Retrieves a saved draft for a chat.
   * First checks in-memory state, then falls back to device storage.
   *
   * @param {string} chatId - The chat ID to get the draft for
   * @returns {Promise<string>} The draft text, or empty string
   */
  const getDraft = useCallback(
    async (chatId) => {
      // Check in-memory first (faster)
      if (drafts[chatId] !== undefined) {
        return drafts[chatId];
      }
      // Fall back to device storage
      const storedDraft = await loadDraft(chatId);
      if (storedDraft) {
        setDrafts((prev) => ({ ...prev, [chatId]: storedDraft }));
      }
      return storedDraft;
    },
    [drafts]
  );

  /**
   * getLastMessage — Returns the most recent message in a chat.
   * Used by the chat list to show a preview of each conversation.
   *
   * @param {string} chatId - The chat ID
   * @returns {object|null} The last message object, or null
   */
  const getLastMessage = useCallback(
    (chatId) => {
      const msgs = chatMessages[chatId];
      if (!msgs || msgs.length === 0) return null;
      return msgs[msgs.length - 1];
    },
    [chatMessages]
  );

  /**
   * getUnreadCount — Returns the count of unread messages in a chat.
   * A message is "unread" if it was sent by someone else and not yet read.
   *
   * @param {string} chatId - The chat ID
   * @returns {number} Number of unread messages
   */
  const getUnreadCount = useCallback(
    (chatId) => {
      const msgs = chatMessages[chatId] || [];
      return msgs.filter((m) => m.from !== user && !m.read).length;
    },
    [chatMessages, user]
  );

  /**
   * markChatAsRead — Marks all incoming messages in a chat as read
   * in React state and AsyncStorage when the user views the conversation.
   *
   * @param {string} chatId - The chat ID to mark as read
   */
  const markChatAsRead = useCallback(
    (chatId) => {
      if (!chatId || !user) return;
      setChatMessages((prev) => {
        const msgs = prev[chatId];
        if (!msgs || msgs.length === 0) return prev;

        const hasUnread = msgs.some((m) => m.from !== user && !m.read);
        if (!hasUnread) return prev;

        const updated = msgs.map((m) =>
          m.from !== user && !m.read ? { ...m, read: true } : m
        );
        saveMessages(chatId, updated);
        return { ...prev, [chatId]: updated };
      });
    },
    [user]
  );

  /**
   * refreshUsers — Fetches the latest user list from the Express REST API
   * and reconnects Socket.IO if currently disconnected.
   *
   * @returns {Promise<void>}
   */
  const refreshUsers = useCallback(async () => {
    try {
      if (!socket.connected) {
        socket.connect();
      }
      const response = await fetch(`${getServerUrl()}/api/users`);
      if (response.ok) {
        const data = await response.json();
        setUsers(() =>
          mergeUsersWithCachedPartners(
            data.users || [],
            chatMessagesRef.current,
            draftsRef.current,
            userRef.current
          )
        );
      }
    } catch (error) {
      console.error('❌ Error refreshing users:', error);
    }
  }, []);

  // ─── Context Value ───────────────────────────────────────────
  const contextValue = {
    users,              // Array of other users
    chatMessages,       // Object: { chatId: [messages] }
    typingUsers,        // Object: { username: true }
    drafts,             // Object: { chatId: 'draft text' }
    generateChatId,     // Function(otherUser) → chatId
    sendMessage,        // Function(to, text) → void
    deleteMessage,      // Function(messageId, chatId) → void
    requestChatHistory, // Function(chatId) → void
    loadLocalMessages,  // Function(chatId) → Promise
    startTyping,        // Function(to) → void
    stopTyping,         // Function(to) → void
    updateDraft,        // Function(chatId, text) → void
    getDraft,           // Function(chatId) → Promise<string>
    getLastMessage,     // Function(chatId) → message|null
    getUnreadCount,     // Function(chatId) → number
    markChatAsRead,     // Function(chatId) → void
    refreshUsers,       // Function() → Promise<void>
  };

  return (
    <ChatContext.Provider value={contextValue}>
      {children}
    </ChatContext.Provider>
  );
}

/**
 * useChat — Custom hook to access chat functionality.
 * Must be used inside a <ChatProvider>.
 *
 * @returns {object} All chat state and action functions
 *
 * Example:
 *   const { sendMessage, chatMessages } = useChat();
 *   sendMessage('bob', 'Hello!');
 */
export function useChat() {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
}

