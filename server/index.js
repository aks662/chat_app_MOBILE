/**
 * ================================================================
 *  MESSENGER APP — EXPRESS + SOCKET.IO SERVER (IPC BROKER)
 * ================================================================
 *
 * This server powers real-time messaging between mobile clients.
 * It uses an IPC (Inter-Process Communication) architecture:
 *
 *   ┌──────────┐   IPC Messages    ┌──────────┐
 *   │ Client A │ ◄═══════════════► │  SERVER  │
 *   └──────────┘   (Socket.IO)     │ (Broker) │
 *                                   │          │
 *   ┌──────────┐   IPC Messages    │          │
 *   │ Client B │ ◄═══════════════► │          │
 *   └──────────┘                   └──────────┘
 *
 * How it works:
 *   1. Clients register (like processes registering on an IPC bus)
 *   2. Clients send typed IPC messages (register, send, delete, typing)
 *   3. Server routes messages to the right recipient(s)
 *   4. On mutual delete, server deletes the message and notifies BOTH endpoints
 *
 * All server data is held in-memory (Maps) for zero-lag speed, while
 * each mobile client persists messages & drafts in its local AsyncStorage.
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

// ─── Express Setup ───────────────────────────────────────────────
const app = express();
app.use(cors());          // Allow cross-origin requests from Expo Go
app.use(express.json());  // Parse JSON request bodies

// Create HTTP server and attach Socket.IO for low-latency WebSocket transport
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingInterval: 10000, // Heartbeat ping every 10s
  pingTimeout: 5000,   // Mark disconnected if no pong within 5s
});

// ─── In-Memory Data Stores ───────────────────────────────────────

/**
 * users — Map of all registered users.
 * Key:   username (string)
 * Value: { username, socketId, online, lastSeen, avatar }
 */
const users = new Map();

/**
 * messages — Map of messages grouped by chatId.
 * Key:   chatId (string, e.g. "alice_bob")
 * Value: Array of message objects
 */
const messages = new Map();

/**
 * deletedMessageIds — Map of deleted message IDs grouped by chatId.
 * Used so mutual deletes still apply if one user was offline when deleted.
 * Key:   chatId (string)
 * Value: Set of deleted message IDs
 */
const deletedMessageIds = new Map();

// ─── IPC Message Types (Protocol Contract) ───────────────────────
const IPC = {
  // User lifecycle
  REGISTER:          'ipc:register',
  REGISTER_SUCCESS:  'ipc:register:success',
  REGISTER_ERROR:    'ipc:register:error',
  USERS_LIST:        'ipc:users:list',

  // Messaging
  MESSAGE_SEND:      'ipc:message:send',
  MESSAGE_RECEIVE:   'ipc:message:receive',
  MESSAGE_DELETE:    'ipc:message:delete',
  MESSAGE_DELETED:   'ipc:message:deleted',
  MESSAGES_HISTORY:  'ipc:messages:history',

  // Status / typing
  TYPING_START:      'ipc:typing:start',
  TYPING_STOP:       'ipc:typing:stop',
  USER_ONLINE:       'ipc:user:online',
  USER_OFFLINE:      'ipc:user:offline',
};

// ─── Helper Functions ────────────────────────────────────────────

/**
 * generateChatId — Builds a consistent chat ID for two users.
 * Sorting alphabetically guarantees "alice_bob" === "bob_alice".
 *
 * @param {string} user1 - First username
 * @param {string} user2 - Second username
 * @returns {string} Sorted chat ID
 */
function generateChatId(user1, user2) {
  return [user1, user2].sort().join('_');
}

/**
 * generateAvatarColor — Produces a deterministic HSL color from a username
 * so each contact keeps the same avatar color across sessions.
 *
 * @param {string} username - Username to hash
 * @returns {string} HSL color string
 */
function generateAvatarColor(username) {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    hash = username.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash % 360);
  return `hsl(${hue}, 60%, 45%)`;
}

/**
 * broadcastUserList — Sends the full user directory (online & offline)
 * to every connected client whenever someone joins or disconnects.
 */
function broadcastUserList() {
  const userList = Array.from(users.values()).map((u) => ({
    username: u.username,
    online: u.online,
    lastSeen: u.lastSeen,
    avatar: u.avatar,
  }));

  io.emit(IPC.USERS_LIST, { users: userList });
}

/**
 * getMessagesForChat — Returns all stored messages for a given chatId.
 *
 * @param {string} chatId - Chat identifier
 * @returns {Array} Array of message objects
 */
function getMessagesForChat(chatId) {
  return messages.get(chatId) || [];
}

// ─── REST API Endpoints ──────────────────────────────────────────

/**
 * GET /api/users — Returns all known users and their online status.
 */
app.get('/api/users', (req, res) => {
  const userList = Array.from(users.values()).map((u) => ({
    username: u.username,
    online: u.online,
    lastSeen: u.lastSeen,
    avatar: u.avatar,
  }));
  res.json({ users: userList });
});

/**
 * GET /api/messages/:chatId — Returns stored history for a specific chat.
 */
app.get('/api/messages/:chatId', (req, res) => {
  res.json({ messages: getMessagesForChat(req.params.chatId) });
});

/**
 * GET /api/health — Health check endpoint to verify server availability.
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    connectedUsers: users.size,
    totalMessages: Array.from(messages.values()).reduce((sum, arr) => sum + arr.length, 0),
  });
});

// ─── Socket.IO IPC Bus ───────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`📡 New socket connected: ${socket.id}`);

  /**
   * IPC:REGISTER — Registers a client process with a username.
   */
  socket.on(IPC.REGISTER, (data) => {
    const username = data?.username;

    if (!username || username.trim() === '') {
      socket.emit(IPC.REGISTER_ERROR, { error: 'Username is required' });
      return;
    }

    const trimmedUsername = username.trim();
    const existingUser = users.get(trimmedUsername);

    if (existingUser && existingUser.online && existingUser.socketId !== socket.id) {
      socket.emit(IPC.REGISTER_ERROR, { error: 'Username is already online on another device' });
      return;
    }

    const avatar = generateAvatarColor(trimmedUsername);
    users.set(trimmedUsername, {
      username: trimmedUsername,
      socketId: socket.id,
      online: true,
      lastSeen: new Date().toISOString(),
      avatar,
    });

    socket.username = trimmedUsername;
    console.log(`✅ User registered: ${trimmedUsername} (socket: ${socket.id})`);

    socket.emit(IPC.REGISTER_SUCCESS, {
      username: trimmedUsername,
      avatar,
    });

    broadcastUserList();
  });

  /**
   * IPC:MESSAGE_SEND — Saves a message and delivers it immediately
   * to the recipient (if online) and echoes confirmation to the sender.
   */
  socket.on(IPC.MESSAGE_SEND, (data) => {
    const { to, text, replyTo } = data || {};
    const from = socket.username;

    if (!from || !to || !text || !text.trim()) {
      return;
    }

    const chatId = generateChatId(from, to);
    const message = {
      id: uuidv4(),
      chatId,
      from,
      to,
      text: text.trim(),
      timestamp: new Date().toISOString(),
      read: false,
      replyTo: replyTo || null,
    };

    if (!messages.has(chatId)) {
      messages.set(chatId, []);
    }
    messages.get(chatId).push(message);

    // Deliver immediately to recipient if online
    const recipientUser = users.get(to);
    if (recipientUser && recipientUser.online && recipientUser.socketId) {
      io.to(recipientUser.socketId).emit(IPC.MESSAGE_RECEIVE, { message });
    }

    // Echo confirmation back to sender
    socket.emit(IPC.MESSAGE_RECEIVE, { message });

    console.log(`💬 ${from} → ${to}: "${message.text.substring(0, 50)}"`);
  });

  /**
   * IPC:MESSAGE_DELETE — Mutual delete handler.
   * Removes the message from the server store and broadcasts IPC:MESSAGE_DELETED
   * to BOTH endpoints so it disappears from both devices.
   */
  socket.on(IPC.MESSAGE_DELETE, (data) => {
    const { messageId, chatId } = data || {};
    const from = socket.username;

    if (!from || !messageId || !chatId) return;

    const chatMessages = messages.get(chatId);
    if (!chatMessages) return;

    const msgIndex = chatMessages.findIndex((m) => m.id === messageId);
    if (msgIndex === -1) return;

    const deletedMsg = chatMessages[msgIndex];
    chatMessages.splice(msgIndex, 1);

    // Record the deleted message ID so offline clients remove it on reconnect
    if (!deletedMessageIds.has(chatId)) {
      deletedMessageIds.set(chatId, new Set());
    }
    deletedMessageIds.get(chatId).add(messageId);

    // Notify both the requester and the other chat participant
    const otherUsername = deletedMsg.from === from ? deletedMsg.to : deletedMsg.from;
    const otherUserData = users.get(otherUsername);

    socket.emit(IPC.MESSAGE_DELETED, { messageId, chatId });

    if (otherUserData && otherUserData.online && otherUserData.socketId) {
      io.to(otherUserData.socketId).emit(IPC.MESSAGE_DELETED, { messageId, chatId });
    }

    console.log(`🗑️  Deleted message ${messageId} from ${chatId} (mutual)`);
  });

  /**
   * IPC:MESSAGES_HISTORY — Sends stored message history for a chatId
   * back to the requesting client, including any mutually deleted IDs.
   */
  socket.on(IPC.MESSAGES_HISTORY, (data) => {
    const { chatId } = data || {};
    if (!chatId) return;

    const deletedSet = deletedMessageIds.get(chatId);
    socket.emit(IPC.MESSAGES_HISTORY, {
      chatId,
      messages: getMessagesForChat(chatId),
      deletedIds: deletedSet ? Array.from(deletedSet) : [],
    });
  });

  /**
   * IPC:TYPING_START — Relays typing notification to the recipient.
   */
  socket.on(IPC.TYPING_START, (data) => {
    const { to } = data || {};
    const from = socket.username;
    if (!from || !to) return;

    const recipientUser = users.get(to);
    if (recipientUser && recipientUser.online && recipientUser.socketId) {
      io.to(recipientUser.socketId).emit(IPC.TYPING_START, { from });
    }
  });

  /**
   * IPC:TYPING_STOP — Relays typing-stopped notification to the recipient.
   */
  socket.on(IPC.TYPING_STOP, (data) => {
    const { to } = data || {};
    const from = socket.username;
    if (!from || !to) return;

    const recipientUser = users.get(to);
    if (recipientUser && recipientUser.online && recipientUser.socketId) {
      io.to(recipientUser.socketId).emit(IPC.TYPING_STOP, { from });
    }
  });

  /**
   * disconnect — Marks user offline and broadcasts updated user list.
   */
  socket.on('disconnect', () => {
    const username = socket.username;
    if (username && users.has(username)) {
      const u = users.get(username);
      // Only mark offline if this is the active socket for that user
      if (u.socketId === socket.id) {
        u.online = false;
        u.lastSeen = new Date().toISOString();
        u.socketId = null;
        console.log(`👋 User disconnected: ${username}`);
        broadcastUserList();
      }
    }
  });
});

// ─── Start Server ────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('══════════════════════════════════════════════════');
  console.log(`  🚀 QuickChat IPC Server running on port ${PORT}`);
  console.log(`  📡 Socket.IO WebSocket bus ready`);
  console.log(`  🌐 http://localhost:${PORT}`);
  console.log(`  ❤️  Health: http://localhost:${PORT}/api/health`);
  console.log('══════════════════════════════════════════════════');
  console.log('');
});
