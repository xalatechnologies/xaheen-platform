/**
 * ES Module compatibility utilities
 * 
 * Provides __dirname and __filename equivalents for ES modules.
 * Import this instead of using global __dirname/__filename.
 */

import { fileURLToPath } from 'url';
import { dirname } from 'path';

/**
 * Get the directory name of the current module
 * Usage: const __dirname = getDirname(import.meta.url);
 */
export function getDirname(importMetaUrl: string): string {
  return dirname(fileURLToPath(importMetaUrl));
}

/**
 * Get the filename of the current module
 * Usage: const __filename = getFilename(import.meta.url);
 */
export function getFilename(importMetaUrl: string): string {
  return fileURLToPath(importMetaUrl);
}
