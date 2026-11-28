/**
 * ================================================================
 *  storageService.js — LOCAL STORAGE SERVICE (AsyncStorage)
 * ================================================================
 *
 * This service manages all data persistence on the user's device.
 * Instead of a remote database, we store everything locally using
 * AsyncStorage (the device's personal storage).
 *
 * What we store:
 *   1. Messages      → Chat history for each conversation
 *   2. Drafts        → Unsent message text (preserved when switching chats)
 *   3. User session  → The logged-in username (persists across app restarts)
 *
 * Storage Key Format:
 *   - Messages:  '@quickchat:messages:{chatId}'
 *   - Drafts:    '@quickchat:draft:{chatId}'
 *   - User:      '@quickchat:user'
 *
 * All functions are async because AsyncStorage operations are asynchronous.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Storage Key Prefixes ────────────────────────────────────────
// Using prefixes prevents key collisions with other app data.

const KEYS = {
  MESSAGES_PREFIX: '@quickchat:messages:',  // + chatId
  DRAFT_PREFIX:    '@quickchat:draft:',     // + chatId
  USER:            '@quickchat:user',       // Current user session
  SERVER_URL:      '@quickchat:server_url', // Optional custom Express server URL
};

// ─── Message Storage Functions ───────────────────────────────────

/**
 * saveMessages — Saves the full message array for a chat to device storage.
 * Called whenever new messages arrive or messages are deleted.
 *
 * @param {string} chatId - The chat ID (e.g., "alice_bob")
 * @param {Array} messages - Array of message objects to save
 * @returns {Promise<void>}
 */
export async function saveMessages(chatId, messages) {
  try {
    const key = KEYS.MESSAGES_PREFIX + chatId;
    // Convert the messages array to a JSON string for storage
    const jsonValue = JSON.stringify(messages);
    await AsyncStorage.setItem(key, jsonValue);
  } catch (error) {
    console.error('❌ Error saving messages:', error);
  }
}

/**
 * loadMessages — Retrieves stored messages for a chat from device storage.
 * Called when opening a conversation to show cached messages instantly.
 *
 * @param {string} chatId - The chat ID to load messages for
 * @returns {Promise<Array>} Array of message objects (empty if none stored)
 */
export async function loadMessages(chatId) {
  try {
    const key = KEYS.MESSAGES_PREFIX + chatId;
    const jsonValue = await AsyncStorage.getItem(key);
    // Parse the JSON string back into an array, or return empty array
    return jsonValue != null ? JSON.parse(jsonValue) : [];
  } catch (error) {
    console.error('❌ Error loading messages:', error);
    return [];
  }
}

/**
 * deleteMessageFromStorage — Removes a single message from stored chat history.
 * Called when a user deletes a message (mutual delete).
 *
 * @param {string} chatId - The chat ID containing the message
 * @param {string} messageId - The ID of the message to delete
 * @returns {Promise<Array>} The updated messages array after deletion
 */
export async function deleteMessageFromStorage(chatId, messageId) {
  try {
    // Load current messages
    const messages = await loadMessages(chatId);
    // Filter out the deleted message
    const updatedMessages = messages.filter((msg) => msg.id !== messageId);
    // Save the filtered array back to storage
    await saveMessages(chatId, updatedMessages);
    return updatedMessages;
  } catch (error) {
    console.error('❌ Error deleting message from storage:', error);
    return [];
  }
}

/**
 * clearChatMessages — Removes all messages for a specific chat.
 * Could be used for a "Clear Chat" feature.
 *
 * @param {string} chatId - The chat ID to clear
 * @returns {Promise<void>}
 */
export async function clearChatMessages(chatId) {
  try {
    const key = KEYS.MESSAGES_PREFIX + chatId;
    await AsyncStorage.removeItem(key);
  } catch (error) {
    console.error('❌ Error clearing chat messages:', error);
  }
}

// ─── Draft Storage Functions ─────────────────────────────────────

/**
 * saveDraft — Saves an unsent message draft for a specific chat.
 * Called as the user types (debounced) so their text isn't lost
 * when they switch to another chat.
 *
 * @param {string} chatId - The chat ID to save the draft for
 * @param {string} text - The draft text to save
 * @returns {Promise<void>}
 */
export async function saveDraft(chatId, text) {
  try {
    const key = KEYS.DRAFT_PREFIX + chatId;
    if (text && text.trim().length > 0) {
      // Save the draft text
      await AsyncStorage.setItem(key, text);
    } else {
      // If text is empty, remove the draft entirely
      await AsyncStorage.removeItem(key);
    }
  } catch (error) {
    console.error('❌ Error saving draft:', error);
  }
}

/**
 * loadDraft — Retrieves a saved draft for a specific chat.
 * Called when opening a conversation to restore any unsent text.
 *
 * @param {string} chatId - The chat ID to load the draft for
 * @returns {Promise<string>} The draft text, or empty string if none
 */
export async function loadDraft(chatId) {
  try {
    const key = KEYS.DRAFT_PREFIX + chatId;
    const draft = await AsyncStorage.getItem(key);
    return draft || '';
  } catch (error) {
    console.error('❌ Error loading draft:', error);
    return '';
  }
}

/**
 * clearDraft — Removes a saved draft for a specific chat.
 * Called after the user sends their message (draft is no longer needed).
 *
 * @param {string} chatId - The chat ID to clear the draft for
 * @returns {Promise<void>}
 */
export async function clearDraft(chatId) {
  try {
    const key = KEYS.DRAFT_PREFIX + chatId;
    await AsyncStorage.removeItem(key);
  } catch (error) {
    console.error('❌ Error clearing draft:', error);
  }
}

// ─── User Session Functions ──────────────────────────────────────

/**
 * saveUser — Saves the current user's username to device storage.
 * This persists the login session across app restarts.
 *
 * @param {string} username - The username to save
 * @returns {Promise<void>}
 */
export async function saveUser(username) {
  try {
    await AsyncStorage.setItem(KEYS.USER, username);
  } catch (error) {
    console.error('❌ Error saving user:', error);
  }
}

/**
 * loadUser — Retrieves the saved username from device storage.
 * Called on app startup to check if the user was previously logged in.
 *
 * @returns {Promise<string|null>} The saved username, or null if not logged in
 */
export async function loadUser() {
  try {
    return await AsyncStorage.getItem(KEYS.USER);
  } catch (error) {
    console.error('❌ Error loading user:', error);
    return null;
  }
}

/**
 * clearUser — Removes the saved user session (logout).
 * Called when the user logs out of the app.
 *
 * @returns {Promise<void>}
 */
export async function clearUser() {
  try {
    await AsyncStorage.removeItem(KEYS.USER);
  } catch (error) {
    console.error('❌ Error clearing user:', error);
  }
}

/**
 * saveServerUrl — Saves a custom Express server URL to device storage.
 * Useful in standalone APKs when the server IP or hosted URL changes.
 *
 * @param {string} url - Server URL (e.g., "http://192.168.1.10:3001")
 * @returns {Promise<void>}
 */
export async function saveServerUrl(url) {
  try {
    const trimmed = url ? url.trim() : '';
    if (trimmed) {
      await AsyncStorage.setItem(KEYS.SERVER_URL, trimmed);
    } else {
      await AsyncStorage.removeItem(KEYS.SERVER_URL);
    }
  } catch (error) {
    console.error('❌ Error saving server URL:', error);
  }
}

/**
 * loadServerUrl — Retrieves any saved custom Express server URL.
 *
 * @returns {Promise<string|null>} Saved URL or null
 */
export async function loadServerUrl() {
  try {
    return await AsyncStorage.getItem(KEYS.SERVER_URL);
  } catch (error) {
    console.error('❌ Error loading server URL:', error);
    return null;
  }
}

/**
 * clearAllData — Nuclear option: removes ALL app data from storage.
 * Useful for a "Reset App" feature or debugging.
 *
 * @returns {Promise<void>}
 */
export async function clearAllData() {
  try {
    // Get all keys that belong to our app
    const allKeys = await AsyncStorage.getAllKeys();
    const appKeys = allKeys.filter((key) => key.startsWith('@quickchat:'));
    // Remove them all at once (batch operation for performance)
    await AsyncStorage.multiRemove(appKeys);
  } catch (error) {
    console.error('❌ Error clearing all data:', error);
  }
}

/**
 * loadAllCachedMessages — Loads all stored chat histories from AsyncStorage
 * at once when the app starts, so ChatListScreen immediately shows previews.
 *
 * @returns {Promise<Object>} Map of { [chatId]: Array<Message> }
 */
export async function loadAllCachedMessages() {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const msgKeys = allKeys.filter((key) => key.startsWith(KEYS.MESSAGES_PREFIX));
    if (msgKeys.length === 0) return {};

    const pairs = await AsyncStorage.multiGet(msgKeys);
    const result = {};
    for (const [key, value] of pairs) {
      if (value) {
        const chatId = key.replace(KEYS.MESSAGES_PREFIX, '');
        result[chatId] = JSON.parse(value);
      }
    }
    return result;
  } catch (error) {
    console.error('❌ Error loading all cached messages:', error);
    return {};
  }
}

/**
 * loadAllDrafts — Loads every saved draft from AsyncStorage on app launch
 * so "Draft: ..." previews appear right away in ChatListScreen.
 *
 * @returns {Promise<Object>} Map of { [chatId]: string }
 */
export async function loadAllDrafts() {
  try {
    const allKeys = await AsyncStorage.getAllKeys();
    const draftKeys = allKeys.filter((key) => key.startsWith(KEYS.DRAFT_PREFIX));
    if (draftKeys.length === 0) return {};

    const pairs = await AsyncStorage.multiGet(draftKeys);
    const result = {};
    for (const [key, value] of pairs) {
      if (value) {
        const chatId = key.replace(KEYS.DRAFT_PREFIX, '');
        result[chatId] = value;
      }
    }
    return result;
  } catch (error) {
    console.error('❌ Error loading all drafts:', error);
    return {};
  }
}

