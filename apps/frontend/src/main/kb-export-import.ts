/**
 * Knowledge Base Export/Import Service
 *
 * Exports and imports KB documents as portable ZIP archives.
 * Supports selective export, version history, and conflict resolution.
 */

import { createWriteStream, createReadStream, existsSync, mkdirSync, readdirSync, statSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { pipeline } from 'stream/promises';
import archiver from 'archiver';
import extract from 'extract-zip';
import { getVersionManager } from './kb-version-manager';

export interface ExportOptions {
  includeVersions?: boolean;
  categories?: string[];
  outputPath?: string;
}

export interface ImportOptions {
  conflictStrategy?: 'skip' | 'overwrite' | 'merge';
  includeVersions?: boolean;
}

export interface ExportManifest {
  exportDate: string;
  projectName: string;
  categories: string[];
  documentCount: number;
  includesVersions: boolean;
  version: string;
}

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: string[];
  conflicts: Array<{
    path: string;
    action: 'skipped' | 'overwritten' | 'merged';
  }>;
}

/**
 * KB Export/Import Service
 */
export class KBExportImportService {
  private kbBasePath: string;
  private versionsDir: string;

  constructor(private projectPath: string) {
    this.kbBasePath = path.join(projectPath, 'docs', 'knowledge_base');
    this.versionsDir = path.join(projectPath, '.xaheen', 'kb', 'versions');
  }

  /**
   * Export KB to ZIP archive
   */
  async export(options: ExportOptions = {}): Promise<string> {
    const {
      includeVersions = false,
      categories,
      outputPath
    } = options;

    // Determine output path
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const defaultOutputPath = path.join(
      this.projectPath,
      '.xaheen',
      'exports',
      `kb-export-${timestamp}.zip`
    );
    const finalOutputPath = outputPath || defaultOutputPath;

    // Ensure export directory exists
    const exportDir = path.dirname(finalOutputPath);
    if (!existsSync(exportDir)) {
      mkdirSync(exportDir, { recursive: true });
    }

    // Create ZIP archive
    const output = createWriteStream(finalOutputPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    archive.pipe(output);

    // Build manifest
    const manifest: ExportManifest = {
      exportDate: new Date().toISOString(),
      projectName: path.basename(this.projectPath),
      categories: categories || [],
      documentCount: 0,
      includesVersions: includeVersions,
      version: '1.0.0'
    };

    // Add KB documents
    if (existsSync(this.kbBasePath)) {
      const categoriesToExport = categories && categories.length > 0
        ? categories
        : this.getAvailableCategories();

      for (const category of categoriesToExport) {
        const categoryPath = path.join(this.kbBasePath, category);
        if (existsSync(categoryPath)) {
          const files = readdirSync(categoryPath);
          for (const file of files) {
            const filePath = path.join(categoryPath, file);
            const stats = statSync(filePath);
            
            if (stats.isFile()) {
              archive.file(filePath, { name: `documents/${category}/${file}` });
              manifest.documentCount++;
            }
          }
        }
      }
    }

    // Add version history if requested
    if (includeVersions && existsSync(this.versionsDir)) {
      const categoriesToExport = categories && categories.length > 0
        ? categories
        : this.getAvailableCategories();

      for (const category of categoriesToExport) {
        const categoryVersionsPath = path.join(this.versionsDir, category);
        if (existsSync(categoryVersionsPath)) {
          archive.directory(categoryVersionsPath, `versions/${category}`);
        }
      }
    }

    // Add manifest
    archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

    // Finalize archive
    await archive.finalize();

    // Wait for stream to finish
    await new Promise((resolve, reject) => {
      output.on('close', resolve);
      output.on('error', reject);
    });

    return finalOutputPath;
  }

  /**
   * Import KB from ZIP archive
   */
  async import(archivePath: string, options: ImportOptions = {}): Promise<ImportResult> {
    const {
      conflictStrategy = 'skip',
      includeVersions = true
    } = options;

    const result: ImportResult = {
      imported: 0,
      skipped: 0,
      errors: [],
      conflicts: []
    };

    try {
      // Create temporary extraction directory
      const tempDir = path.join(this.projectPath, '.xaheen', 'temp', `import-${Date.now()}`);
      mkdirSync(tempDir, { recursive: true });

      // Extract archive
      await extract(archivePath, { dir: tempDir });

      // Read manifest
      const manifestPath = path.join(tempDir, 'manifest.json');
      if (!existsSync(manifestPath)) {
        throw new Error('Invalid archive: missing manifest.json');
      }

      const manifest: ExportManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));

      // Import documents
      const documentsDir = path.join(tempDir, 'documents');
      if (existsSync(documentsDir)) {
        const categories = readdirSync(documentsDir);

        for (const category of categories) {
          const categorySourcePath = path.join(documentsDir, category);
          const categoryDestPath = path.join(this.kbBasePath, category);

          // Ensure category directory exists
          if (!existsSync(categoryDestPath)) {
            mkdirSync(categoryDestPath, { recursive: true });
          }

          const files = readdirSync(categorySourcePath);

          for (const file of files) {
            const sourceFilePath = path.join(categorySourcePath, file);
            const destFilePath = path.join(categoryDestPath, file);

            try {
              // Check for conflicts
              if (existsSync(destFilePath)) {
                if (conflictStrategy === 'skip') {
                  result.skipped++;
                  result.conflicts.push({
                    path: path.join(category, file),
                    action: 'skipped'
                  });
                  continue;
                } else if (conflictStrategy === 'overwrite') {
                  // Overwrite existing file
                  const content = readFileSync(sourceFilePath, 'utf-8');
                  writeFileSync(destFilePath, content, 'utf-8');
                  result.imported++;
                  result.conflicts.push({
                    path: path.join(category, file),
                    action: 'overwritten'
                  });
                } else if (conflictStrategy === 'merge') {
                  // Merge strategy: rename with timestamp
                  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
                  const ext = path.extname(file);
                  const basename = path.basename(file, ext);
                  const mergedFilename = `${basename}-imported-${timestamp}${ext}`;
                  const mergedFilePath = path.join(categoryDestPath, mergedFilename);
                  
                  const content = readFileSync(sourceFilePath, 'utf-8');
                  writeFileSync(mergedFilePath, content, 'utf-8');
                  result.imported++;
                  result.conflicts.push({
                    path: path.join(category, mergedFilename),
                    action: 'merged'
                  });
                }
              } else {
                // No conflict, import directly
                const content = readFileSync(sourceFilePath, 'utf-8');
                writeFileSync(destFilePath, content, 'utf-8');
                result.imported++;
              }
            } catch (error) {
              result.errors.push(`Failed to import ${category}/${file}: ${error instanceof Error ? error.message : 'Unknown error'}`);
            }
          }
        }
      }

      // Import version history if available and requested
      if (includeVersions && manifest.includesVersions) {
        const versionsSourceDir = path.join(tempDir, 'versions');
        if (existsSync(versionsSourceDir)) {
          const categories = readdirSync(versionsSourceDir);

          for (const category of categories) {
            const categoryVersionsSource = path.join(versionsSourceDir, category);
            const categoryVersionsDest = path.join(this.versionsDir, category);

            // Ensure versions directory exists
            if (!existsSync(categoryVersionsDest)) {
              mkdirSync(categoryVersionsDest, { recursive: true });
            }

            // Copy version directories
            const docDirs = readdirSync(categoryVersionsSource);
            for (const docDir of docDirs) {
              const sourceDocVersionsPath = path.join(categoryVersionsSource, docDir);
              const destDocVersionsPath = path.join(categoryVersionsDest, docDir);

              if (!existsSync(destDocVersionsPath)) {
                mkdirSync(destDocVersionsPath, { recursive: true });
              }

              // Copy version files
              const versionFiles = readdirSync(sourceDocVersionsPath);
              for (const versionFile of versionFiles) {
                const sourceVersionPath = path.join(sourceDocVersionsPath, versionFile);
                const destVersionPath = path.join(destDocVersionsPath, versionFile);

                const content = readFileSync(sourceVersionPath, 'utf-8');
                writeFileSync(destVersionPath, content, 'utf-8');
              }
            }
          }
        }
      }

      // Clean up temp directory
      const fs = require('fs');
      fs.rmSync(tempDir, { recursive: true, force: true });

    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : 'Unknown error during import');
    }

    return result;
  }

  /**
   * Export specific documents
   */
  async exportDocuments(
    documents: Array<{ category: string; filename: string }>,
    outputPath?: string,
    includeVersions: boolean = false
  ): Promise<string> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const defaultOutputPath = path.join(
      this.projectPath,
      '.xaheen',
      'exports',
      `kb-selective-export-${timestamp}.zip`
    );
    const finalOutputPath = outputPath || defaultOutputPath;

    // Ensure export directory exists
    const exportDir = path.dirname(finalOutputPath);
    if (!existsSync(exportDir)) {
      mkdirSync(exportDir, { recursive: true });
    }

    // Create ZIP archive
    const output = createWriteStream(finalOutputPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    archive.pipe(output);

    // Build manifest
    const manifest: ExportManifest = {
      exportDate: new Date().toISOString(),
      projectName: path.basename(this.projectPath),
      categories: [...new Set(documents.map(d => d.category))],
      documentCount: documents.length,
      includesVersions: includeVersions,
      version: '1.0.0'
    };

    // Add selected documents
    for (const doc of documents) {
      const filePath = path.join(this.kbBasePath, doc.category, doc.filename);
      if (existsSync(filePath)) {
        archive.file(filePath, { name: `documents/${doc.category}/${doc.filename}` });
      }

      // Add versions if requested
      if (includeVersions) {
        const docName = path.basename(doc.filename, path.extname(doc.filename));
        const docVersionsPath = path.join(this.versionsDir, doc.category, docName);
        if (existsSync(docVersionsPath)) {
          archive.directory(docVersionsPath, `versions/${doc.category}/${docName}`);
        }
      }
    }

    // Add manifest
    archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

    // Finalize archive
    await archive.finalize();

    // Wait for stream to finish
    await new Promise((resolve, reject) => {
      output.on('close', resolve);
      output.on('error', reject);
    });

    return finalOutputPath;
  }

  /**
   * Get available categories in KB
   */
  private getAvailableCategories(): string[] {
    if (!existsSync(this.kbBasePath)) {
      return [];
    }

    return readdirSync(this.kbBasePath, { withFileTypes: true })
      .filter(dirent => dirent.isDirectory())
      .map(dirent => dirent.name);
  }

  /**
   * Get archive info without extracting
   */
  async getArchiveInfo(archivePath: string): Promise<ExportManifest | null> {
    try {
      const tempDir = path.join(this.projectPath, '.xaheen', 'temp', `info-${Date.now()}`);
      mkdirSync(tempDir, { recursive: true });

      // Extract only manifest
      await extract(archivePath, { 
        dir: tempDir,
        onEntry: (entry) => {
          // Only extract manifest.json
          if (entry.fileName !== 'manifest.json') {
            entry.skip = true;
          }
        }
      });

      const manifestPath = path.join(tempDir, 'manifest.json');
      if (!existsSync(manifestPath)) {
        return null;
      }

      const manifest: ExportManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));

      // Clean up
      const fs = require('fs');
      fs.rmSync(tempDir, { recursive: true, force: true });

      return manifest;
    } catch (error) {
      console.error('[KBExportImport] Failed to get archive info:', error);
      return null;
    }
  }
}

/**
 * Get or create export/import service instance
 */
const exportImportServices = new Map<string, KBExportImportService>();

export function getExportImportService(projectPath: string): KBExportImportService {
  if (!exportImportServices.has(projectPath)) {
    exportImportServices.set(projectPath, new KBExportImportService(projectPath));
  }
  return exportImportServices.get(projectPath)!;
}
