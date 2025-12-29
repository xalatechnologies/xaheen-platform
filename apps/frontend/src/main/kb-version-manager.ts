/**
 * Knowledge Base Version Manager
 *
 * Tracks document versions, enabling version history, comparison, and restoration.
 * Versions are stored in .xaheen/kb/versions/ with content-based deduplication.
 */

import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

export interface DocumentVersion {
  versionId: string;
  timestamp: string;
  contentHash: string;
  size: number;
  message?: string;
  author?: string;
}

export interface VersionedDocument {
  documentPath: string;
  category: string;
  title: string;
  versions: DocumentVersion[];
  currentVersion?: string;
}

export interface VersionDiff {
  added: Array<{ line: number; content: string }>;
  removed: Array<{ line: number; content: string }>;
  modified: Array<{ line: number; oldContent: string; newContent: string }>;
}

/**
 * KB Version Manager
 * Handles document versioning for the knowledge base
 */
export class KBVersionManager {
  private versionsDir: string;

  constructor(projectPath: string) {
    this.versionsDir = path.join(projectPath, '.xaheen', 'kb', 'versions');
    this.ensureVersionsDir();
  }

  /**
   * Ensure versions directory exists
   */
  private ensureVersionsDir(): void {
    if (!existsSync(this.versionsDir)) {
      mkdirSync(this.versionsDir, { recursive: true });
    }
  }

  /**
   * Get versions directory for a specific document
   */
  private getDocumentVersionsDir(category: string, title: string): string {
    const docDir = path.join(this.versionsDir, category, this.sanitizeFilename(title));
    if (!existsSync(docDir)) {
      mkdirSync(docDir, { recursive: true });
    }
    return docDir;
  }

  /**
   * Sanitize filename for safe directory names
   */
  private sanitizeFilename(filename: string): string {
    return filename.replace(/[^a-zA-Z0-9-_\.]/g, '_');
  }

  /**
   * Generate content hash
   */
  private hashContent(content: string): string {
    return createHash('md5').update(content).digest('hex');
  }

  /**
   * Save a new version of a document
   */
  saveVersion(
    category: string,
    title: string,
    content: string,
    message?: string,
    author?: string
  ): DocumentVersion | null {
    try {
      const contentHash = this.hashContent(content);
      const versionsDir = this.getDocumentVersionsDir(category, title);
      
      // Load version index
      const indexPath = path.join(versionsDir, 'index.json');
      let versions: DocumentVersion[] = [];
      
      if (existsSync(indexPath)) {
        const indexContent = readFileSync(indexPath, 'utf-8');
        versions = JSON.parse(indexContent);

        // Check if latest version has same content (deduplication)
        if (versions.length > 0) {
          const latestVersion = versions[versions.length - 1];
          if (latestVersion.contentHash === contentHash) {
            // Content unchanged, no new version needed
            return null;
          }
        }
      }

      // Create new version
      const timestamp = new Date().toISOString();
      const versionId = `v${Date.now()}`;
      
      const newVersion: DocumentVersion = {
        versionId,
        timestamp,
        contentHash,
        size: Buffer.byteLength(content, 'utf-8'),
        message,
        author
      };

      // Save version content
      const versionPath = path.join(versionsDir, `${versionId}.md`);
      writeFileSync(versionPath, content, 'utf-8');

      // Update index
      versions.push(newVersion);
      writeFileSync(indexPath, JSON.stringify(versions, null, 2), 'utf-8');

      return newVersion;
    } catch (error) {
      console.error('[KBVersionManager] Failed to save version:', error);
      return null;
    }
  }

  /**
   * Get version history for a document
   */
  getVersionHistory(category: string, title: string): VersionedDocument | null {
    try {
      const versionsDir = this.getDocumentVersionsDir(category, title);
      const indexPath = path.join(versionsDir, 'index.json');

      if (!existsSync(indexPath)) {
        return null;
      }

      const indexContent = readFileSync(indexPath, 'utf-8');
      const versions: DocumentVersion[] = JSON.parse(indexContent);

      return {
        documentPath: `${category}/${title}`,
        category,
        title,
        versions,
        currentVersion: versions.length > 0 ? versions[versions.length - 1].versionId : undefined
      };
    } catch (error) {
      console.error('[KBVersionManager] Failed to get version history:', error);
      return null;
    }
  }

  /**
   * Get content of a specific version
   */
  getVersion(category: string, title: string, versionId: string): string | null {
    try {
      const versionsDir = this.getDocumentVersionsDir(category, title);
      const versionPath = path.join(versionsDir, `${versionId}.md`);

      if (!existsSync(versionPath)) {
        return null;
      }

      return readFileSync(versionPath, 'utf-8');
    } catch (error) {
      console.error('[KBVersionManager] Failed to get version:', error);
      return null;
    }
  }

  /**
   * Compare two versions and generate diff
   */
  compareVersions(
    category: string,
    title: string,
    versionId1: string,
    versionId2: string
  ): VersionDiff | null {
    try {
      const content1 = this.getVersion(category, title, versionId1);
      const content2 = this.getVersion(category, title, versionId2);

      if (!content1 || !content2) {
        return null;
      }

      return this.diffContent(content1, content2);
    } catch (error) {
      console.error('[KBVersionManager] Failed to compare versions:', error);
      return null;
    }
  }

  /**
   * Generate line-by-line diff between two content strings
   */
  private diffContent(oldContent: string, newContent: string): VersionDiff {
    const oldLines = oldContent.split('\n');
    const newLines = newContent.split('\n');

    const diff: VersionDiff = {
      added: [],
      removed: [],
      modified: []
    };

    // Simple line-by-line comparison
    const maxLength = Math.max(oldLines.length, newLines.length);

    for (let i = 0; i < maxLength; i++) {
      const oldLine = oldLines[i];
      const newLine = newLines[i];

      if (oldLine === undefined && newLine !== undefined) {
        // Line added
        diff.added.push({ line: i + 1, content: newLine });
      } else if (oldLine !== undefined && newLine === undefined) {
        // Line removed
        diff.removed.push({ line: i + 1, content: oldLine });
      } else if (oldLine !== newLine) {
        // Line modified
        diff.modified.push({ line: i + 1, oldContent: oldLine, newContent: newLine });
      }
    }

    return diff;
  }

  /**
   * Delete a specific version
   */
  deleteVersion(category: string, title: string, versionId: string): boolean {
    try {
      const versionsDir = this.getDocumentVersionsDir(category, title);
      const indexPath = path.join(versionsDir, 'index.json');
      const versionPath = path.join(versionsDir, `${versionId}.md`);

      // Load index
      if (!existsSync(indexPath)) {
        return false;
      }

      const indexContent = readFileSync(indexPath, 'utf-8');
      const versions: DocumentVersion[] = JSON.parse(indexContent);

      // Remove version from index
      const filteredVersions = versions.filter(v => v.versionId !== versionId);
      
      if (filteredVersions.length === versions.length) {
        // Version not found
        return false;
      }

      // Delete version file
      if (existsSync(versionPath)) {
        const fs = require('fs');
        fs.unlinkSync(versionPath);
      }

      // Update index
      writeFileSync(indexPath, JSON.stringify(filteredVersions, null, 2), 'utf-8');

      return true;
    } catch (error) {
      console.error('[KBVersionManager] Failed to delete version:', error);
      return false;
    }
  }

  /**
   * Get all versioned documents
   */
  getAllVersionedDocuments(): VersionedDocument[] {
    try {
      const documents: VersionedDocument[] = [];

      if (!existsSync(this.versionsDir)) {
        return documents;
      }

      // Scan categories
      const categories = readdirSync(this.versionsDir, { withFileTypes: true })
        .filter(dirent => dirent.isDirectory())
        .map(dirent => dirent.name);

      for (const category of categories) {
        const categoryPath = path.join(this.versionsDir, category);
        
        // Scan documents in category
        const docDirs = readdirSync(categoryPath, { withFileTypes: true })
          .filter(dirent => dirent.isDirectory())
          .map(dirent => dirent.name);

        for (const docDir of docDirs) {
          const indexPath = path.join(categoryPath, docDir, 'index.json');
          
          if (existsSync(indexPath)) {
            const indexContent = readFileSync(indexPath, 'utf-8');
            const versions: DocumentVersion[] = JSON.parse(indexContent);

            documents.push({
              documentPath: `${category}/${docDir}`,
              category,
              title: docDir,
              versions,
              currentVersion: versions.length > 0 ? versions[versions.length - 1].versionId : undefined
            });
          }
        }
      }

      return documents;
    } catch (error) {
      console.error('[KBVersionManager] Failed to get all versioned documents:', error);
      return [];
    }
  }

  /**
   * Prune old versions (keep only N most recent)
   */
  pruneVersions(category: string, title: string, keepCount: number = 10): number {
    try {
      const versionsDir = this.getDocumentVersionsDir(category, title);
      const indexPath = path.join(versionsDir, 'index.json');

      if (!existsSync(indexPath)) {
        return 0;
      }

      const indexContent = readFileSync(indexPath, 'utf-8');
      const versions: DocumentVersion[] = JSON.parse(indexContent);

      if (versions.length <= keepCount) {
        return 0;
      }

      // Keep only the most recent versions
      const toDelete = versions.slice(0, versions.length - keepCount);
      const toKeep = versions.slice(-keepCount);

      // Delete old version files
      const fs = require('fs');
      for (const version of toDelete) {
        const versionPath = path.join(versionsDir, `${version.versionId}.md`);
        if (existsSync(versionPath)) {
          fs.unlinkSync(versionPath);
        }
      }

      // Update index
      writeFileSync(indexPath, JSON.stringify(toKeep, null, 2), 'utf-8');

      return toDelete.length;
    } catch (error) {
      console.error('[KBVersionManager] Failed to prune versions:', error);
      return 0;
    }
  }
}

/**
 * Get or create version manager instance
 */
const versionManagers = new Map<string, KBVersionManager>();

export function getVersionManager(projectPath: string): KBVersionManager {
  if (!versionManagers.has(projectPath)) {
    versionManagers.set(projectPath, new KBVersionManager(projectPath));
  }
  return versionManagers.get(projectPath)!;
}
