/**
 * XAHEEN Web Adapter
 * 
 * Provides real API implementations for browser mode.
 * This replaces the mock data with actual FastAPI backend calls.
 */

export { webApiClient } from './api-client';
export { projectAdapter } from './project-adapter';
export { buildAdapter } from './build-adapter';
export { terminalAdapter } from './terminal-adapter';
