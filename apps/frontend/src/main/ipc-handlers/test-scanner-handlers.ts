/**
 * Test Scanner IPC Handlers
 * Scans project directories for test files
 */

import { ipcMain } from 'electron';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';

const execAsync = promisify(exec);

interface TestFile {
  path: string;
  relativePath: string;
  name: string;
  content: string | null;
}

interface TestScanResult {
  files: TestFile[];
  totalFiles: number;
}

export function setupTestScannerHandlers(): void {
  ipcMain.handle('test-scanner:scan', async (_event, projectPath: string) => {
    try {
      const testFiles: TestFile[] = [];
      
      // Use find command to locate test files
      const findCmd = `find "${projectPath}" -type f \\( -name "*.test.ts" -o -name "*.test.tsx" -o -name "*.test.js" -o -name "*.test.jsx" -o -name "*.spec.ts" -o -name "*.spec.tsx" -o -name "*.spec.js" -o -name "test_*.py" -o -name "*_test.py" -o -name "*_test.go" \\) ! -path "*/node_modules/*" ! -path "*/.venv/*" ! -path "*/.git/*" ! -path "*/dist/*" ! -path "*/build/*" 2>/dev/null | head -500`;
      
      const { stdout } = await execAsync(findCmd, { maxBuffer: 10 * 1024 * 1024 });
      const files = stdout.split('\n').filter(f => f.trim());
      
      for (const fullPath of files) {
        const relativePath = fullPath.replace(projectPath + '/', '');
        const fileName = path.basename(fullPath);
        
        let content: string | null = null;
        try {
          // Read file content to extract test names
          content = await fs.promises.readFile(fullPath, 'utf-8');
        } catch {
          // Skip if can't read
        }
        
        testFiles.push({
          path: fullPath,
          relativePath,
          name: fileName,
          content,
        });
      }
      
      return {
        success: true,
        data: {
          files: testFiles,
          totalFiles: testFiles.length,
        } as TestScanResult,
      };
    } catch (error) {
      return {
        success: false,
        error: `Failed to scan tests: ${error}`,
      };
    }
  });
}
