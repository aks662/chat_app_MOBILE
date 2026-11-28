/**
 * ================================================================
 *  helpers.js — UTILITY FUNCTIONS
 * ================================================================
 *
 * Shared helper functions used across the app.
 * These are pure functions (no side effects) that format data
 * for display purposes.
 */

/**
 * formatTime — Converts an ISO timestamp to a human-readable time string.
 * Shows hours and minutes in 12-hour format (e.g., "2:30 PM").
 *
 * @param {string} isoString - ISO 8601 timestamp (e.g., "2024-01-15T14:30:00.000Z")
 * @returns {string} Formatted time string (e.g., "2:30 PM")
 */
export function formatTime(isoString) {
  if (!isoString) return '';

  const date = new Date(isoString);
  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';

  // Convert to 12-hour format
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 becomes 12

  return `${hours}:${minutes} ${ampm}`;
}

/**
 * formatLastSeen — Converts a "last seen" timestamp to a friendly string.
 * Shows relative time like "last seen 5 minutes ago" or "last seen yesterday".
 *
 * @param {string} isoString - ISO 8601 timestamp
 * @returns {string} Human-readable "last seen" text
 */
export function formatLastSeen(isoString) {
  if (!isoString) return 'last seen recently';

  const now = new Date();
  const lastSeen = new Date(isoString);
  const diffMs = now - lastSeen;
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMinutes < 1) return 'last seen just now';
  if (diffMinutes < 60) return `last seen ${diffMinutes}m ago`;
  if (diffHours < 24) return `last seen ${diffHours}h ago`;
  if (diffDays === 1) return 'last seen yesterday';
  return `last seen ${diffDays} days ago`;
}

/**
 * getInitials — Extracts the first letter of a username for avatar display.
 * Capitalizes the letter (e.g., "alice" → "A").
 *
 * @param {string} username - The username
 * @returns {string} Single uppercase letter
 */
export function getInitials(username) {
  if (!username) return '?';
  return username.charAt(0).toUpperCase();
}

/**
 * truncateText — Shortens text to a maximum length with ellipsis.
 * Used for message previews in the chat list.
 *
 * @param {string} text - The text to truncate
 * @param {number} maxLength - Maximum number of characters (default: 40)
 * @returns {string} Truncated text with "..." if it was shortened
 */
export function truncateText(text, maxLength = 40) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

/**
 * generateChatId — Creates a unique, consistent chat ID for two users.
 * Sorts usernames alphabetically so "alice_bob" equals "bob_alice".
 * This is a standalone version (also exists in ChatContext).
 *
 * @param {string} user1 - First username
 * @param {string} user2 - Second username
 * @returns {string} Chat ID like "alice_bob"
 */
export function generateChatId(user1, user2) {
  return [user1, user2].sort().join('_');
}

