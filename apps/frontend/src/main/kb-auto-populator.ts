/**
 * KB Auto-Population Service
 * 
 * Automatically scans the project and populates the knowledge base with:
 * - Existing markdown files
 * - Code documentation (JSDoc, docstrings)
 * - Git commit history
 * - Test specifications
 * - Technology stack
 * - Configuration files
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { getEventBus } from './event-bus/event-bus';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface AutoPopulationConfig {
  projectPath: string;
  projectName: string;
  includeSources?: {
    markdown?: boolean;
    codeComments?: boolean;
    gitHistory?: boolean;
    tests?: boolean;
    config?: boolean;
  };
}

export interface AutoPopulationResult {
  success: boolean;
  stats: {
    markdownFiles: number;
    codeFiles: number;
    gitCommits: number;
    testFiles: number;
    configFiles: number;
  };
  documents: Array<{
    category: string;
    title: string;
    filePath: string;
    size: number;
  }>;
  errors: string[];
}

export class KBAutoPopulator {
  private config: AutoPopulationConfig;
  private kbPath: string;
  private errors: string[] = [];

  constructor(config: AutoPopulationConfig) {
    this.config = {
      ...config,
      includeSources: {
        markdown: true,
        codeComments: true,
        gitHistory: true,
        tests: true,
        config: true,
        ...config.includeSources,
      },
    };
    this.kbPath = path.join(config.projectPath, 'docs', 'knowledge_base');
  }

  /**
   * Run full auto-population scan
   */
  async populate(): Promise<AutoPopulationResult> {
    const stats = {
      markdownFiles: 0,
      codeFiles: 0,
      gitCommits: 0,
      testFiles: 0,
      configFiles: 0,
    };
    const documents: Array<{ category: string; title: string; filePath: string; size: number }> = [];

    try {
      // 1. Scan for markdown files
      if (this.config.includeSources?.markdown) {
        const mdDocs = await this.scanMarkdownFiles();
        stats.markdownFiles = mdDocs.length;
        documents.push(...mdDocs);
      }

      // 2. Extract code documentation
      if (this.config.includeSources?.codeComments) {
        const codeDocs = await this.extractCodeDocumentation();
        stats.codeFiles = codeDocs.length;
        documents.push(...codeDocs);
      }

      // 3. Index git history
      if (this.config.includeSources?.gitHistory) {
        const gitDoc = await this.indexGitHistory();
        if (gitDoc) {
          stats.gitCommits = 1;
          documents.push(gitDoc);
        }
      }

      // 4. Extract test specifications
      if (this.config.includeSources?.tests) {
        const testDocs = await this.extractTestSpecs();
        stats.testFiles = testDocs.length;
        documents.push(...testDocs);
      }

      // 5. Document configuration
      if (this.config.includeSources?.config) {
        const configDocs = await this.documentConfiguration();
        stats.configFiles = configDocs.length;
        documents.push(...configDocs);
      }

      // Emit event for successful auto-population
      const bus = getEventBus();
      await bus.emit({
        type: 'kb:auto-population:completed',
        source: 'kb',
        projectId: this.config.projectName,
        payload: {
          projectPath: this.config.projectPath,
          totalDocuments: documents.length,
          stats,
          documents: documents.map((d) => ({
            category: d.category,
            title: d.title,
            size: d.size,
          })),
        },
      });

      return {
        success: true,
        stats,
        documents,
        errors: this.errors,
      };
    } catch (error) {
      this.errors.push(error instanceof Error ? error.message : 'Unknown error');
      return {
        success: false,
        stats,
        documents,
        errors: this.errors,
      };
    }
  }

  /**
   * Scan for existing markdown files in the project
   */
  private async scanMarkdownFiles(): Promise<Array<{ category: string; title: string; filePath: string; size: number }>> {
    const documents: Array<{ category: string; title: string; filePath: string; size: number }> = [];
    const foundFiles: string[] = [];

    // Directories to scan (excluding node_modules, .git, etc.)
    const scanDirs = [
      this.config.projectPath,
      path.join(this.config.projectPath, 'docs'),
      path.join(this.config.projectPath, 'guides'),
    ];

    const excludeDirs = new Set([
      'node_modules',
      '.git',
      'dist',
      'build',
      'out',
      '.next',
      'coverage',
      '.xaheen',
      'docs/knowledge_base', // Don't duplicate existing KB
    ]);

    const scanDir = (dir: string, depth: number = 0): void => {
      if (depth > 3 || !existsSync(dir)) return; // Max depth 3

      try {
        const entries = readdirSync(dir);

        for (const entry of entries) {
          const fullPath = path.join(dir, entry);
          
          // Skip excluded directories
          if (excludeDirs.has(entry) || entry.startsWith('.')) continue;

          try {
            const stat = statSync(fullPath);

            if (stat.isDirectory()) {
              scanDir(fullPath, depth + 1);
            } else if (entry.toLowerCase().endsWith('.md')) {
              foundFiles.push(fullPath);
            }
          } catch (err) {
            // Skip files we can't access
            continue;
          }
        }
      } catch (err) {
        this.errors.push(`Failed to scan directory ${dir}: ${err}`);
      }
    };

    // Scan all directories
    scanDirs.forEach(dir => scanDir(dir));

    // Process found markdown files
    for (const filePath of foundFiles) {
      try {
        const content = readFileSync(filePath, 'utf-8');
        const relativePath = path.relative(this.config.projectPath, filePath);
        const fileName = path.basename(filePath, '.md');

        // Determine category based on location/content
        let category = 'requirements'; // Default category
        if (relativePath.includes('README')) {
          category = 'requirements';
        } else if (relativePath.includes('guide') || relativePath.includes('tutorial')) {
          category = 'requirements';
        } else if (relativePath.includes('api') || relativePath.includes('API')) {
          category = 'requirements';
        } else if (relativePath.toLowerCase().includes('design')) {
          category = 'ui-ux';
        }

        // Copy to KB if not already there
        const destPath = path.join(this.kbPath, category, `${fileName}.md`);
        const destDir = path.dirname(destPath);

        if (!existsSync(destDir)) {
          const { mkdirSync } = await import('fs');
          mkdirSync(destDir, { recursive: true });
        }

        // Add metadata header
        const kbContent = `---
source: ${relativePath}
auto_indexed: true
indexed_at: ${new Date().toISOString()}
---

${content}`;

        writeFileSync(destPath, kbContent, 'utf-8');

        documents.push({
          category,
          title: fileName,
          filePath: destPath,
          size: content.length,
        });
      } catch (err) {
        this.errors.push(`Failed to process ${filePath}: ${err}`);
      }
    }

    return documents;
  }

  /**
   * Extract documentation from code comments
   */
  private async extractCodeDocumentation(): Promise<Array<{ category: string; title: string; filePath: string; size: number }>> {
    const documents: Array<{ category: string; title: string; filePath: string; size: number }> = [];

    // Scan for code files with substantial documentation
    const codeExtensions = ['.ts', '.tsx', '.js', '.jsx', '.py'];
    const foundFiles: Array<{ path: string; docs: string[] }> = [];

    const scanDir = (dir: string, depth: number = 0): void => {
      if (depth > 4 || !existsSync(dir)) return;

      try {
        const entries = readdirSync(dir);

        for (const entry of entries) {
          const fullPath = path.join(dir, entry);
          
          // Skip common excluded directories
          if (['node_modules', '.git', 'dist', 'build', 'out', '.next', 'coverage'].includes(entry)) {
            continue;
          }

          try {
            const stat = statSync(fullPath);

            if (stat.isDirectory()) {
              scanDir(fullPath, depth + 1);
            } else if (codeExtensions.some(ext => entry.endsWith(ext))) {
              const content = readFileSync(fullPath, 'utf-8');
              const docs = this.extractDocComments(content);
              
              if (docs.length > 0) {
                foundFiles.push({ path: fullPath, docs });
              }
            }
          } catch (err) {
            continue;
          }
        }
      } catch (err) {
        this.errors.push(`Failed to scan code directory ${dir}: ${err}`);
      }
    };

    // Scan project for code files
    scanDir(path.join(this.config.projectPath, 'src'));
    scanDir(path.join(this.config.projectPath, 'apps'));

    // Group documentation by directory/module
    const moduleGroups = new Map<string, string[]>();

    for (const { path: filePath, docs } of foundFiles) {
      const relativePath = path.relative(this.config.projectPath, filePath);
      const parts = relativePath.split(path.sep);
      const moduleName = parts.slice(0, 2).join('/'); // Group by first 2 levels

      if (!moduleGroups.has(moduleName)) {
        moduleGroups.set(moduleName, []);
      }

      moduleGroups.get(moduleName)!.push(
        `## ${path.basename(filePath)}\n\n` +
        `**Path:** \`${relativePath}\`\n\n` +
        docs.join('\n\n---\n\n')
      );
    }

    // Create KB documents for each module
    for (const [moduleName, docSections] of moduleGroups) {
      const title = `CODE_DOCS_${moduleName.replace(/[\/\\]/g, '_')}`;
      const content = `# Code Documentation: ${moduleName}

**Auto-generated:** ${new Date().toISOString()}

This document contains extracted documentation from code comments, JSDoc, and docstrings.

${docSections.join('\n\n')}
`;

      const destPath = path.join(this.kbPath, 'requirements', `${title}.md`);
      const destDir = path.dirname(destPath);

      if (!existsSync(destDir)) {
        const { mkdirSync } = await import('fs');
        mkdirSync(destDir, { recursive: true });
      }

      writeFileSync(destPath, content, 'utf-8');

      documents.push({
        category: 'requirements',
        title,
        filePath: destPath,
        size: content.length,
      });
    }

    return documents;
  }

  /**
   * Extract JSDoc/docstring comments from code
   */
  private extractDocComments(content: string): string[] {
    const docs: string[] = [];

    // Match JSDoc-style comments /** ... */
    const jsdocRegex = /\/\*\*\s*\n([^\*]|\*(?!\/))*\*\//g;
    const jsdocMatches = content.match(jsdocRegex);
    if (jsdocMatches) {
      docs.push(...jsdocMatches.map(doc => doc.replace(/^\s*\*\s?/gm, '').trim()));
    }

    // Match Python docstrings """ ... """
    const docstringRegex = /"""\s*\n(.*?)\n\s*"""/gs;
    const docstringMatches = content.match(docstringRegex);
    if (docstringMatches) {
      docs.push(...docstringMatches.map(doc => doc.replace(/"""/g, '').trim()));
    }

    // Filter out very short comments (< 50 chars)
    return docs.filter(doc => doc.length > 50);
  }

  /**
   * Index git commit history
   */
  private async indexGitHistory(): Promise<{ category: string; title: string; filePath: string; size: number } | null> {
    try {
      // Check if git repo
      const { stdout: isGit } = await execAsync('git rev-parse --is-inside-work-tree', {
        cwd: this.config.projectPath,
      });

      if (!isGit.trim()) return null;

      // Get recent commits (last 100)
      const { stdout: commits } = await execAsync(
        'git log -100 --pretty=format:"%H|%an|%ae|%ad|%s" --date=iso',
        { cwd: this.config.projectPath }
      );

      const commitLines = commits.trim().split('\n');
      const commitData = commitLines.map(line => {
        const [hash, author, email, date, message] = line.split('|');
        return { hash, author, email, date, message };
      });

      // Group commits by month
      const monthlyCommits = new Map<string, typeof commitData>();

      for (const commit of commitData) {
        const month = commit.date.substring(0, 7); // YYYY-MM
        if (!monthlyCommits.has(month)) {
          monthlyCommits.set(month, []);
        }
        monthlyCommits.get(month)!.push(commit);
      }

      // Create KB document
      let content = `# Development History

**Auto-generated:** ${new Date().toISOString()}

This document contains the project's git commit history for context and reference.

## Recent Activity

`;

      for (const [month, commits] of Array.from(monthlyCommits.entries()).sort((a, b) => b[0].localeCompare(a[0]))) {
        content += `\n### ${month}\n\n`;
        content += `**Commits:** ${commits.length}\n\n`;
        
        // Show first 10 commits of the month
        for (const commit of commits.slice(0, 10)) {
          content += `- **${commit.message}**\n`;
          content += `  - Author: ${commit.author}\n`;
          content += `  - Date: ${commit.date}\n`;
          content += `  - Hash: \`${commit.hash.substring(0, 8)}\`\n\n`;
        }

        if (commits.length > 10) {
          content += `*... and ${commits.length - 10} more commits*\n\n`;
        }
      }

      const title = 'DEVELOPMENT_HISTORY';
      const destPath = path.join(this.kbPath, 'requirements', `${title}.md`);
      const destDir = path.dirname(destPath);

      if (!existsSync(destDir)) {
        const { mkdirSync } = await import('fs');
        mkdirSync(destDir, { recursive: true });
      }

      writeFileSync(destPath, content, 'utf-8');

      return {
        category: 'requirements',
        title,
        filePath: destPath,
        size: content.length,
      };
    } catch (err) {
      this.errors.push(`Failed to index git history: ${err}`);
      return null;
    }
  }

  /**
   * Extract test specifications
   */
  private async extractTestSpecs(): Promise<Array<{ category: string; title: string; filePath: string; size: number }>> {
    const documents: Array<{ category: string; title: string; filePath: string; size: number }> = [];

    // Find test files
    const testFiles: Array<{ path: string; content: string }> = [];
    const testPatterns = [
      /\.test\.(ts|tsx|js|jsx)$/,
      /\.spec\.(ts|tsx|js|jsx)$/,
      /_test\.py$/,
      /test_.*\.py$/,
    ];

    const scanDir = (dir: string, depth: number = 0): void => {
      if (depth > 4 || !existsSync(dir)) return;

      try {
        const entries = readdirSync(dir);

        for (const entry of entries) {
          const fullPath = path.join(dir, entry);
          
          if (['node_modules', '.git', 'dist', 'build'].includes(entry)) continue;

          try {
            const stat = statSync(fullPath);

            if (stat.isDirectory()) {
              scanDir(fullPath, depth + 1);
            } else if (testPatterns.some(pattern => pattern.test(entry))) {
              const content = readFileSync(fullPath, 'utf-8');
              testFiles.push({ path: fullPath, content });
            }
          } catch (err) {
            continue;
          }
        }
      } catch (err) {
        this.errors.push(`Failed to scan test directory ${dir}: ${err}`);
      }
    };

    scanDir(path.join(this.config.projectPath, 'src'));
    scanDir(path.join(this.config.projectPath, 'tests'));
    scanDir(path.join(this.config.projectPath, 'apps'));

    // Extract test descriptions
    const testSpecs: Array<{ file: string; suite: string; tests: string[] }> = [];

    for (const { path: filePath, content } of testFiles) {
      const relativePath = path.relative(this.config.projectPath, filePath);
      
      // Extract describe() and it()/test() calls
      const suiteRegex = /describe\(['"](.+?)['"]/g;
      const testRegex = /(it|test)\(['"](.+?)['"]/g;

      const suites = Array.from(content.matchAll(suiteRegex)).map(m => m[1]);
      const tests = Array.from(content.matchAll(testRegex)).map(m => m[2]);

      if (suites.length > 0 || tests.length > 0) {
        testSpecs.push({
          file: relativePath,
          suite: suites[0] || path.basename(filePath, path.extname(filePath)),
          tests,
        });
      }
    }

    if (testSpecs.length === 0) return documents;

    // Create KB document
    let content = `# Test Coverage

**Auto-generated:** ${new Date().toISOString()}

This document outlines the project's test specifications and coverage.

## Test Suites

`;

    for (const spec of testSpecs) {
      content += `\n### ${spec.suite}\n\n`;
      content += `**File:** \`${spec.file}\`\n\n`;
      content += `**Tests:**\n\n`;
      
      for (const test of spec.tests) {
        content += `- ${test}\n`;
      }
      content += '\n';
    }

    const title = 'TEST_COVERAGE';
    const destPath = path.join(this.kbPath, 'requirements', `${title}.md`);
    const destDir = path.dirname(destPath);

    if (!existsSync(destDir)) {
      const { mkdirSync } = await import('fs');
      mkdirSync(destDir, { recursive: true });
    }

    writeFileSync(destPath, content, 'utf-8');

    documents.push({
      category: 'requirements',
      title,
      filePath: destPath,
      size: content.length,
    });

    return documents;
  }

  /**
   * Document project configuration
   */
  private async documentConfiguration(): Promise<Array<{ category: string; title: string; filePath: string; size: number }>> {
    const documents: Array<{ category: string; title: string; filePath: string; size: number }> = [];

    // Config files to document
    const configFiles = [
      'package.json',
      'tsconfig.json',
      'vite.config.ts',
      'tailwind.config.js',
      '.env.example',
      'docker-compose.yml',
      'Dockerfile',
    ];

    let content = `# Project Configuration

**Auto-generated:** ${new Date().toISOString()}

This document outlines the project's configuration and technology stack.

`;

    // Read and document each config file
    for (const configFile of configFiles) {
      const configPath = path.join(this.config.projectPath, configFile);
      
      if (!existsSync(configPath)) continue;

      try {
        const configContent = readFileSync(configPath, 'utf-8');
        
        content += `\n## ${configFile}\n\n`;
        content += '```' + this.getLanguageForFile(configFile) + '\n';
        content += configContent;
        content += '\n```\n\n';

        // Extract key information from package.json
        if (configFile === 'package.json') {
          try {
            const pkg = JSON.parse(configContent);
            content += `\n### Key Information\n\n`;
            content += `- **Name:** ${pkg.name}\n`;
            content += `- **Version:** ${pkg.version}\n`;
            content += `- **Description:** ${pkg.description || 'N/A'}\n\n`;

            if (pkg.dependencies) {
              content += `\n### Dependencies\n\n`;
              for (const [name, version] of Object.entries(pkg.dependencies)) {
                content += `- ${name}: ${version}\n`;
              }
              content += '\n';
            }
          } catch (err) {
            // Invalid JSON, skip parsing
          }
        }
      } catch (err) {
        this.errors.push(`Failed to read ${configFile}: ${err}`);
      }
    }

    const title = 'CONFIGURATION';
    const destPath = path.join(this.kbPath, 'requirements', `${title}.md`);
    const destDir = path.dirname(destPath);

    if (!existsSync(destDir)) {
      const { mkdirSync } = await import('fs');
      mkdirSync(destDir, { recursive: true });
    }

    writeFileSync(destPath, content, 'utf-8');

    documents.push({
      category: 'requirements',
      title,
      filePath: destPath,
      size: content.length,
    });

    return documents;
  }

  /**
   * Get syntax highlighting language for file
   */
  private getLanguageForFile(filename: string): string {
    const ext = path.extname(filename);
    const langMap: Record<string, string> = {
      '.json': 'json',
      '.ts': 'typescript',
      '.js': 'javascript',
      '.yml': 'yaml',
      '.yaml': 'yaml',
      '.md': 'markdown',
      '': 'bash', // For files like .env.example
    };
    return langMap[ext] || '';
  }
}

/**
 * Run auto-population for a project
 */
export async function autoPopulateKB(
  projectPath: string,
  projectName: string,
  options?: Partial<AutoPopulationConfig['includeSources']>
): Promise<AutoPopulationResult> {
  const populator = new KBAutoPopulator({
    projectPath,
    projectName,
    includeSources: options,
  });

  return await populator.populate();
}
