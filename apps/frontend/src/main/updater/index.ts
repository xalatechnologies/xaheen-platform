/**
 * XAHEEN Updater Module
 * Re-exports all updater functions for backward compatibility
 */

export { checkForUpdates } from './update-checker';
export { downloadAndApplyUpdate } from './update-installer';
export { getBundledVersion, getEffectiveVersion } from './version-manager';
export { getEffectiveSourcePath, getBundledSourcePath } from './path-resolver';
export type { AutoBuildUpdateCheck } from './types';
