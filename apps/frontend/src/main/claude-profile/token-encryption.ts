/**
 * Token Encryption Module
 * Handles OAuth token encryption/decryption using OS keychain
 */

import { safeStorage } from 'electron';

/**
 * Encrypt a token using the OS keychain (safeStorage API).
 * Returns base64-encoded encrypted data, or the raw token if encryption unavailable.
 */
export function encryptToken(token: string): string {
  try {
    if (safeStorage.isEncryptionAvailable()) {
      const encrypted = safeStorage.encryptString(token);
      // Prefix with 'enc:' to identify encrypted tokens
      return 'enc:' + encrypted.toString('base64');
    }
  } catch (error) {
    console.warn('[TokenEncryption] Encryption not available, storing token as-is:', error);
  }
  return token;
}

/**
 * Decrypt a token. Handles both encrypted (enc:...) and legacy plain tokens.
 * @throws Error if decryption fails - caller must handle and prompt for re-authentication
 */
export function decryptToken(storedToken: string): string {
  try {
    if (storedToken.startsWith('enc:') && safeStorage.isEncryptionAvailable()) {
      const encryptedData = Buffer.from(storedToken.slice(4), 'base64');
      const decrypted = safeStorage.decryptString(encryptedData);

      // Validate decrypted result
      if (!decrypted || decrypted.trim() === '') {
        throw new Error('Decryption returned empty string');
      }

      return decrypted;
    }
  } catch (error) {
    console.error('[TokenEncryption] Failed to decrypt token:', error);
    // Throw error instead of returning empty string to prevent API hangs
    throw new Error('Token decryption failed. Please re-authenticate in Settings > Claude Profiles');
  }
  // Return as-is for legacy unencrypted tokens
  return storedToken;
}

/**
 * Check if a token is encrypted
 */
export function isTokenEncrypted(storedToken: string): boolean {
  return storedToken.startsWith('enc:');
}
