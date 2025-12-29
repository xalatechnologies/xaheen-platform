/**
 * Test Scanner Preload API
 * Exposes test file scanning operations to the renderer process
 */

import { ipcRenderer } from 'electron';
import type { IPCResult } from '../../../shared/types';

export interface TestFile {
  path: string;
  relativePath: string;
  name: string;
  content: string | null;
}

export interface TestScanResult {
  files: TestFile[];
  totalFiles: number;
}

export interface TestScannerAPI {
  scanTests: (projectPath: string) => Promise<IPCResult<TestScanResult>>;
}

export function createTestScannerAPI(): TestScannerAPI {
  return {
    scanTests: (projectPath: string): Promise<IPCResult<TestScanResult>> =>
      ipcRenderer.invoke('test-scanner:scan', projectPath),
  };
}
