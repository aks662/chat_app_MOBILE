/**
 * ================================================================
 *  localIpcService.js — LOCAL IPC FALLBACK SERVICE
 * ================================================================
 *
 * Allows the QuickChat APK to work 100% standalone on any Android phone
 * even when no external Express server is running on the user's Wi-Fi
 * (for example, when a teacher opens the submitted APK independently).
 *
 * How it works:
 *   - Uses the exact same message shape, chatId convention, and
 *     AsyncStorage persistence as the live Express + Socket.IO server.
 *   - Seeds 3 sample contacts (Alex, Priya, Rahul) once per username so
 *     chats are immediately populated on first open.
 *   - Simulates IPC typing indicators and replies locally when sending
 *     a message while offline, saving everything to device AsyncStorage.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveMessages, loadMessages } from './storageService';
import { generateChatId } from '../utils/helpers';

const SEEDED_PREFIX = '@quickchat:seeded:';

/**
 * DEFAULT_DEMO_CONTACTS — Built-in contacts available in standalone mode.
 */
export const DEFAULT_DEMO_CONTACTS = [
  {
    username: 'Alex',
    online: true,
    lastSeen: new Date().toISOString(),
    avatar: 'hsl(205, 65%, 45%)',
  },
  {
    username: 'Priya',
    online: true,
    lastSeen: new Date().toISOString(),
    avatar: 'hsl(330, 60%, 48%)',
  },
  {
    username: 'Rahul',
    online: false,
    lastSeen: new Date(Date.now() - 18 * 60000).toISOString(),
    avatar: 'hsl(150, 55%, 40%)',
  },
];

/**
 * createLocalId — Generates a unique message ID without needing native crypto.
 *
 * @returns {string} Unique ID string
 */
export function createLocalId() {
  return `local_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * seedDemoChatsIfNeeded — Populates initial starter messages once for a user
 * so the standalone APK opens with ready-to-inspect conversations.
 *
 * @param {string} currentUser - Logged-in username
 * @returns {Promise<void>}
 */
export async function seedDemoChatsIfNeeded(currentUser) {
  if (!currentUser) return;
  const seedKey = `${SEEDED_PREFIX}${currentUser}`;

  try {
    const alreadySeeded = await AsyncStorage.getItem(seedKey);
    if (alreadySeeded) return;

    const now = Date.now();
    const starterChats = [
      {
        partner: 'Alex',
        items: [
          {
            from: 'Alex',
            to: currentUser,
            text: `Hey ${currentUser}! Welcome to QuickChat 👋`,
            offsetMs: -12 * 60000,
            read: false,
          },
          {
            from: 'Alex',
            to: currentUser,
            text: 'Try sending a message, saving a draft, or long-pressing a bubble to delete it.',
            offsetMs: -10 * 60000,
            read: false,
          },
        ],
      },
      {
        partner: 'Priya',
        items: [
          {
            from: 'Priya',
            to: currentUser,
            text: 'Hi! All messages and drafts are stored locally on your device.',
            offsetMs: -45 * 60000,
            read: true,
          },
        ],
      },
      {
        partner: 'Rahul',
        items: [
          {
            from: currentUser,
            to: 'Rahul',
            text: 'Hey Rahul, checking the offline history!',
            offsetMs: -120 * 60000,
            read: true,
          },
          {
            from: 'Rahul',
            to: currentUser,
            text: 'Looks super fast and clean 👍',
            offsetMs: -115 * 60000,
            read: true,
          },
        ],
      },
    ];

    for (const chat of starterChats) {
      const chatId = generateChatId(currentUser, chat.partner);
      const existing = await loadMessages(chatId);
      if (existing.length === 0) {
        const formatted = chat.items.map((item, idx) => ({
          id: `seed_${chat.partner}_${idx}_${now}`,
          chatId,
          from: item.from,
          to: item.to,
          text: item.text,
          timestamp: new Date(now + item.offsetMs).toISOString(),
          read: item.read,
          replyTo: null,
        }));
        await saveMessages(chatId, formatted);
      }
    }

    await AsyncStorage.setItem(seedKey, 'true');
  } catch (error) {
    console.error('❌ Error seeding demo chats:', error);
  }
}

/**
 * generateLocalReply — Creates a friendly contextual reply for standalone mode.
 *
 * @param {string} partner - Contact name replying
 * @param {string} incomingText - Text the user just sent
 * @returns {string} Reply text
 */
export function generateLocalReply(partner, incomingText) {
  const lower = incomingText.toLowerCase();
  if (lower.includes('hi') || lower.includes('hello') || lower.includes('hey')) {
    return `Hey! Good to hear from you 😊`;
  }
  if (lower.includes('how are you')) {
    return `Doing great! Testing QuickChat right now.`;
  }
  if (lower.includes('draft')) {
    return `Drafts auto-save even when you switch between chats!`;
  }
  if (lower.includes('delete')) {
    return `You can long-press any message bubble to delete it.`;
  }
  return `${partner}: Got "${incomingText}" ✓`;
}
