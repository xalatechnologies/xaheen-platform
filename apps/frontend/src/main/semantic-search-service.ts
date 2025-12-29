/**
 * Semantic Search Service
 *
 * Provides natural language search over knowledge base documents using vector embeddings.
 * Wraps embedding generation and vector similarity search for easy UI integration.
 */

import { EmbeddingService, EmbeddingStorageService, getEmbeddingConfig } from './embedding-service';
import { projectStore } from './project-store';

export interface SearchResult {
  content: string;
  section?: string;
  category: string;
  title: string;
  similarity: number;
  filePath?: string;
}

export interface SearchOptions {
  categories?: string[];
  threshold?: number;
  limit?: number;
  projectId?: string;
}

/**
 * Semantic Search Service
 * Handles natural language queries over the knowledge base
 */
export class SemanticSearchService {
  private embeddingService: EmbeddingService | null = null;
  private storageService: EmbeddingStorageService | null = null;

  constructor(
    private supabaseUrl?: string,
    private supabaseKey?: string
  ) {
    this.initializeServices();
  }

  /**
   * Initialize embedding and storage services
   */
  private initializeServices(): void {
    const embeddingConfig = getEmbeddingConfig();
    if (embeddingConfig) {
      this.embeddingService = new EmbeddingService(embeddingConfig);
    }
  }

  /**
   * Search knowledge base with natural language query
   */
  async search(
    query: string,
    options: SearchOptions = {}
  ): Promise<SearchResult[]> {
    try {
      // Validate configuration
      if (!this.embeddingService) {
        throw new Error('No embedding provider configured (OPENAI_API_KEY or ANTHROPIC_API_KEY required)');
      }

      if (!this.supabaseUrl || !this.supabaseKey) {
        throw new Error('Supabase credentials not configured');
      }

      // Get project ID
      const projectId = options.projectId || this.getCurrentProjectId();
      if (!projectId) {
        throw new Error('No active project');
      }

      // Generate query embedding
      const queryEmbedding = await this.embeddingService.generateEmbedding(query);

      // Initialize storage service for this project
      this.storageService = new EmbeddingStorageService(
        this.supabaseUrl,
        this.supabaseKey,
        projectId
      );

      // Search for similar chunks
      const results = await this.storageService.searchSimilar(
        queryEmbedding,
        options.categories,
        options.threshold || 0.7,
        options.limit || 10
      );

      return results;
    } catch (error) {
      console.error('[SemanticSearch] Search failed:', error);
      throw error;
    }
  }

  /**
   * Search with category filtering
   */
  async searchByCategory(
    query: string,
    category: string,
    options: Omit<SearchOptions, 'categories'> = {}
  ): Promise<SearchResult[]> {
    return this.search(query, {
      ...options,
      categories: [category]
    });
  }

  /**
   * Search across multiple categories
   */
  async searchMultipleCategories(
    query: string,
    categories: string[],
    options: Omit<SearchOptions, 'categories'> = {}
  ): Promise<SearchResult[]> {
    return this.search(query, {
      ...options,
      categories
    });
  }

  /**
   * Get current active project ID
   */
  private getCurrentProjectId(): string | null {
    const activeProject = projectStore.getActiveProject();
    return activeProject?.id || null;
  }

  /**
   * Check if semantic search is available
   */
  isAvailable(): boolean {
    return this.embeddingService !== null && 
           !!this.supabaseUrl && 
           !!this.supabaseKey;
  }

  /**
   * Get search configuration status
   */
  getStatus(): {
    available: boolean;
    embeddingProvider?: string;
    supabaseConfigured: boolean;
  } {
    const embeddingConfig = getEmbeddingConfig();
    return {
      available: this.isAvailable(),
      embeddingProvider: embeddingConfig?.provider,
      supabaseConfigured: !!this.supabaseUrl && !!this.supabaseKey
    };
  }
}

/**
 * Singleton instance
 */
let semanticSearchService: SemanticSearchService | null = null;

/**
 * Get or create semantic search service instance
 */
export function getSemanticSearchService(
  supabaseUrl?: string,
  supabaseKey?: string
): SemanticSearchService {
  if (!semanticSearchService) {
    semanticSearchService = new SemanticSearchService(supabaseUrl, supabaseKey);
  }
  return semanticSearchService;
}

/**
 * Initialize semantic search service with Supabase credentials
 */
export function initializeSemanticSearch(
  supabaseUrl: string,
  supabaseKey: string
): void {
  semanticSearchService = new SemanticSearchService(supabaseUrl, supabaseKey);
}
