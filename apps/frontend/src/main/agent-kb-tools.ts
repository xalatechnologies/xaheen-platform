/**
 * AI Agent Knowledge Base Query Tools
 *
 * Provides MCP-compatible tools for AI agents to access the knowledge base
 * during task execution. Enables semantic search, document retrieval,
 * and context-aware information gathering.
 */

import { readFileSync, existsSync, readdirSync } from 'fs';
import path from 'path';
import { getSemanticSearchService } from './semantic-search-service';
import { getVersionManager } from './kb-version-manager';

export interface KBQueryResult {
  content: string;
  source: {
    category: string;
    title: string;
    section?: string;
    filePath?: string;
  };
  relevance?: number;
  metadata?: Record<string, unknown>;
}

export interface KBToolContext {
  projectPath: string;
  projectId?: string;
  taskId?: string;
}

/**
 * AI Agent KB Query Tools
 * Provides intelligent KB access for autonomous agents
 */
export class AgentKBTools {
  private kbBasePath: string;

  constructor(private context: KBToolContext) {
    this.kbBasePath = path.join(context.projectPath, 'docs', 'knowledge_base');
  }

  /**
   * Semantic search across KB
   * Returns top relevant chunks for agent context
   */
  async searchKB(
    query: string,
    options: {
      categories?: string[];
      limit?: number;
      threshold?: number;
      includeMetadata?: boolean;
    } = {}
  ): Promise<KBQueryResult[]> {
    const {
      categories,
      limit = 5,
      threshold = 0.7,
      includeMetadata = false
    } = options;

    try {
      const searchService = getSemanticSearchService();
      
      if (!searchService.isAvailable()) {
        // Fallback to keyword search if semantic search unavailable
        return this.keywordSearch(query, { categories, limit });
      }

      const results = categories && categories.length > 0
        ? await searchService.searchMultipleCategories(query, categories, {
            limit,
            threshold,
            projectId: this.context.projectId
          })
        : await searchService.search(query, {
            limit,
            threshold,
            projectId: this.context.projectId
          });

      return results.map(result => ({
        content: result.content,
        source: {
          category: result.category,
          title: result.title,
          section: result.section,
          filePath: result.filePath
        },
        relevance: result.similarity,
        metadata: includeMetadata ? {
          length: result.content.length,
          category: result.category
        } : undefined
      }));
    } catch (error) {
      console.error('[AgentKBTools] Search failed:', error);
      return [];
    }
  }

  /**
   * Retrieve a specific document by category and title
   */
  async getDocument(
    category: string,
    title: string,
    options: {
      format?: 'full' | 'summary' | 'outline';
      maxLength?: number;
    } = {}
  ): Promise<KBQueryResult | null> {
    const {
      format = 'full',
      maxLength = 10000
    } = options;

    try {
      const filePath = this.findDocumentPath(category, title);
      if (!filePath) {
        return null;
      }

      let content = readFileSync(filePath, 'utf-8');

      // Apply formatting
      if (format === 'summary') {
        content = this.extractSummary(content);
      } else if (format === 'outline') {
        content = this.extractOutline(content);
      }

      // Truncate if needed
      if (content.length > maxLength) {
        content = content.substring(0, maxLength) + '\n\n[... truncated ...]';
      }

      return {
        content,
        source: {
          category,
          title,
          filePath
        }
      };
    } catch (error) {
      console.error('[AgentKBTools] Get document failed:', error);
      return null;
    }
  }

  /**
   * List all documents in a category
   */
  async listDocuments(
    category?: string,
    options: {
      includeTemplates?: boolean;
      format?: 'names' | 'metadata';
    } = {}
  ): Promise<Array<{
    category: string;
    title: string;
    size?: number;
    modified?: string;
    isTemplate?: boolean;
  }>> {
    const {
      includeTemplates = false,
      format = 'names'
    } = options;

    const documents: Array<{
      category: string;
      title: string;
      size?: number;
      modified?: string;
      isTemplate?: boolean;
    }> = [];

    try {
      const categories = category
        ? [category]
        : this.getAvailableCategories();

      for (const cat of categories) {
        const categoryPath = path.join(this.kbBasePath, cat);
        if (!existsSync(categoryPath)) continue;

        const files = readdirSync(categoryPath, { withFileTypes: true });

        for (const file of files) {
          if (!file.isFile() || !file.name.endsWith('.md')) continue;

          const isTemplate = file.name.toLowerCase().includes('template');
          if (!includeTemplates && isTemplate) continue;

          const title = path.basename(file.name, '.md');
          const doc: {
            category: string;
            title: string;
            size?: number;
            modified?: string;
            isTemplate?: boolean;
          } = {
            category: cat,
            title
          };

          if (format === 'metadata') {
            const filePath = path.join(categoryPath, file.name);
            const stats = require('fs').statSync(filePath);
            doc.size = stats.size;
            doc.modified = stats.mtime.toISOString();
            doc.isTemplate = isTemplate;
          }

          documents.push(doc);
        }
      }

      return documents;
    } catch (error) {
      console.error('[AgentKBTools] List documents failed:', error);
      return [];
    }
  }

  /**
   * Get related documents based on a reference document
   */
  async getRelatedDocuments(
    category: string,
    title: string,
    options: {
      limit?: number;
      threshold?: number;
    } = {}
  ): Promise<KBQueryResult[]> {
    const {
      limit = 3,
      threshold = 0.6
    } = options;

    try {
      // Get the reference document
      const doc = await this.getDocument(category, title, { format: 'summary' });
      if (!doc) return [];

      // Search for similar documents
      return this.searchKB(doc.content, {
        limit: limit + 1, // +1 to exclude self
        threshold
      }).then(results =>
        results.filter(r =>
          !(r.source.category === category && r.source.title === title)
        ).slice(0, limit)
      );
    } catch (error) {
      console.error('[AgentKBTools] Get related documents failed:', error);
      return [];
    }
  }

  /**
   * Query specific sections of documents
   */
  async querySections(
    query: string,
    sectionPattern: string,
    options: {
      categories?: string[];
      limit?: number;
    } = {}
  ): Promise<KBQueryResult[]> {
    const {
      categories,
      limit = 5
    } = options;

    try {
      // Search for documents
      const results = await this.searchKB(query, { categories, limit: limit * 2 });

      // Filter by section pattern
      return results
        .filter(r => {
          if (!r.source.section) return false;
          const regex = new RegExp(sectionPattern, 'i');
          return regex.test(r.source.section);
        })
        .slice(0, limit);
    } catch (error) {
      console.error('[AgentKBTools] Query sections failed:', error);
      return [];
    }
  }

  /**
   * Get document version history
   */
  async getVersionHistory(
    category: string,
    title: string,
    options: {
      limit?: number;
      includeContent?: boolean;
    } = {}
  ): Promise<Array<{
    versionId: string;
    timestamp: string;
    message?: string;
    content?: string;
  }>> {
    const {
      limit = 10,
      includeContent = false
    } = options;

    try {
      const versionManager = getVersionManager(this.context.projectPath);
      const history = versionManager.getVersionHistory(category, title);

      if (!history) return [];

      const versions = history.versions
        .slice(-limit)
        .reverse()
        .map(v => ({
          versionId: v.versionId,
          timestamp: v.timestamp,
          message: v.message,
          content: includeContent
            ? versionManager.getVersion(category, title, v.versionId) || undefined
            : undefined
        }));

      return versions;
    } catch (error) {
      console.error('[AgentKBTools] Get version history failed:', error);
      return [];
    }
  }

  /**
   * Fallback keyword search when semantic search unavailable
   */
  private async keywordSearch(
    query: string,
    options: {
      categories?: string[];
      limit?: number;
    }
  ): Promise<KBQueryResult[]> {
    const { categories, limit = 5 } = options;
    const results: KBQueryResult[] = [];
    const keywords = query.toLowerCase().split(/\s+/);

    try {
      const categoriesToSearch = categories || this.getAvailableCategories();

      for (const category of categoriesToSearch) {
        const categoryPath = path.join(this.kbBasePath, category);
        if (!existsSync(categoryPath)) continue;

        const files = readdirSync(categoryPath);

        for (const file of files) {
          if (!file.endsWith('.md')) continue;

          const filePath = path.join(categoryPath, file);
          const content = readFileSync(filePath, 'utf-8');
          const contentLower = content.toLowerCase();

          // Calculate relevance score
          let score = 0;
          for (const keyword of keywords) {
            const count = (contentLower.match(new RegExp(keyword, 'g')) || []).length;
            score += count;
          }

          if (score > 0) {
            // Extract relevant excerpt
            const excerpt = this.extractRelevantExcerpt(content, keywords);

            results.push({
              content: excerpt,
              source: {
                category,
                title: path.basename(file, '.md'),
                filePath
              },
              relevance: score / keywords.length
            });
          }
        }
      }

      // Sort by relevance and limit
      return results
        .sort((a, b) => (b.relevance || 0) - (a.relevance || 0))
        .slice(0, limit);
    } catch (error) {
      console.error('[AgentKBTools] Keyword search failed:', error);
      return [];
    }
  }

  /**
   * Extract relevant excerpt containing keywords
   */
  private extractRelevantExcerpt(content: string, keywords: string[]): string {
    const lines = content.split('\n');
    const excerptLines: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const lineLower = lines[i].toLowerCase();
      const hasKeyword = keywords.some(k => lineLower.includes(k));

      if (hasKeyword) {
        // Include context: 2 lines before and after
        const start = Math.max(0, i - 2);
        const end = Math.min(lines.length, i + 3);
        excerptLines.push(...lines.slice(start, end));
        i = end; // Skip ahead
      }

      if (excerptLines.length > 20) break; // Limit excerpt length
    }

    return excerptLines.join('\n') || content.substring(0, 500);
  }

  /**
   * Extract summary from document (first section or overview)
   */
  private extractSummary(content: string): string {
    const lines = content.split('\n');
    const summaryLines: string[] = [];
    let inSummary = false;

    for (const line of lines) {
      // Look for overview, summary, or description sections
      if (/^#{1,2}\s+(overview|summary|description)/i.test(line)) {
        inSummary = true;
        continue;
      }

      // Stop at next heading of same or higher level
      if (inSummary && /^#{1,2}\s+/i.test(line)) {
        break;
      }

      if (inSummary) {
        summaryLines.push(line);
      }

      // If no summary section found, take first paragraph
      if (!inSummary && summaryLines.length === 0 && line.trim() && !line.startsWith('#')) {
        summaryLines.push(line);
      }

      if (summaryLines.length > 10) break;
    }

    return summaryLines.join('\n').trim() || content.substring(0, 500);
  }

  /**
   * Extract outline (headers only)
   */
  private extractOutline(content: string): string {
    const lines = content.split('\n');
    const outline = lines.filter(line => /^#{1,6}\s+/.test(line));
    return outline.join('\n');
  }

  /**
   * Find document file path
   */
  private findDocumentPath(category: string, title: string): string | null {
    const possiblePaths = [
      path.join(this.kbBasePath, category, `${title}.md`),
      path.join(this.kbBasePath, category, `${title}.markdown`)
    ];

    for (const p of possiblePaths) {
      if (existsSync(p)) return p;
    }

    return null;
  }

  /**
   * Get available categories
   */
  private getAvailableCategories(): string[] {
    if (!existsSync(this.kbBasePath)) return [];

    return readdirSync(this.kbBasePath, { withFileTypes: true })
      .filter(dirent => dirent.isDirectory())
      .map(dirent => dirent.name);
  }
}

/**
 * Get agent KB tools instance
 */
export function getAgentKBTools(context: KBToolContext): AgentKBTools {
  return new AgentKBTools(context);
}

/**
 * MCP Tool Definitions for Claude Agent SDK
 * These can be registered as custom tools for agents
 */
export const KB_MCP_TOOLS = {
  kb_search: {
    name: 'kb_search',
    description: 'Search the project knowledge base semantically. Returns relevant content chunks.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Natural language search query'
        },
        categories: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional categories to search within (prd, requirements, data, ui-ux, decisions, tasks)'
        },
        limit: {
          type: 'number',
          description: 'Maximum number of results (default: 5)',
          default: 5
        }
      },
      required: ['query']
    }
  },
  kb_get_document: {
    name: 'kb_get_document',
    description: 'Retrieve a specific knowledge base document by category and title.',
    input_schema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Document category (prd, requirements, data, ui-ux, decisions, tasks)'
        },
        title: {
          type: 'string',
          description: 'Document title (without .md extension)'
        },
        format: {
          type: 'string',
          enum: ['full', 'summary', 'outline'],
          description: 'Format to return (default: full)',
          default: 'full'
        }
      },
      required: ['category', 'title']
    }
  },
  kb_list_documents: {
    name: 'kb_list_documents',
    description: 'List all documents in the knowledge base or a specific category.',
    input_schema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Optional category to filter by'
        }
      }
    }
  },
  kb_get_related: {
    name: 'kb_get_related',
    description: 'Find documents related to a reference document.',
    input_schema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Reference document category'
        },
        title: {
          type: 'string',
          description: 'Reference document title'
        },
        limit: {
          type: 'number',
          description: 'Maximum number of related documents (default: 3)',
          default: 3
        }
      },
      required: ['category', 'title']
    }
  }
};
