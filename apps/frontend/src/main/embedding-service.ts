/**
 * Embedding Generation Service
 *
 * Generates vector embeddings for knowledge base documents using various providers.
 * Supports OpenAI, Anthropic (via Claude), and other embedding models.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';

export interface EmbeddingConfig {
  provider: 'openai' | 'anthropic' | 'voyage' | 'cohere';
  model?: string;
  apiKey: string;
  dimensions?: number;
}

export interface DocumentChunk {
  content: string;
  section?: string;
  position: number;
  metadata?: Record<string, unknown>;
}

export interface EmbeddedChunk extends DocumentChunk {
  embedding: number[];
}

/**
 * Default embedding models per provider
 */
const DEFAULT_MODELS = {
  openai: 'text-embedding-3-small', // 1536 dimensions, faster & cheaper
  anthropic: 'claude-3-5-sonnet-20241022', // Use Claude for text embeddings
  voyage: 'voyage-2',
  cohere: 'embed-english-v3.0'
};

/**
 * Default dimensions per provider
 */
const DEFAULT_DIMENSIONS = {
  openai: 1536,
  anthropic: 1536,
  voyage: 1024,
  cohere: 1024
};

/**
 * Embedding Service - Generates vector embeddings for KB documents
 */
export class EmbeddingService {
  private config: EmbeddingConfig;
  private openaiClient?: OpenAI;
  private anthropicClient?: Anthropic;

  constructor(config: EmbeddingConfig) {
    this.config = {
      ...config,
      model: config.model || DEFAULT_MODELS[config.provider],
      dimensions: config.dimensions || DEFAULT_DIMENSIONS[config.provider]
    };

    // Initialize provider clients
    if (config.provider === 'openai') {
      this.openaiClient = new OpenAI({ apiKey: config.apiKey });
    } else if (config.provider === 'anthropic') {
      this.anthropicClient = new Anthropic({ apiKey: config.apiKey });
    }
  }

  /**
   * Generate embedding for a single text chunk
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      switch (this.config.provider) {
        case 'openai':
          return await this.generateOpenAIEmbedding(text);
        case 'anthropic':
          return await this.generateAnthropicEmbedding(text);
        default:
          throw new Error(`Unsupported provider: ${this.config.provider}`);
      }
    } catch (error) {
      console.error('[EmbeddingService] Failed to generate embedding:', error);
      throw error;
    }
  }

  /**
   * Generate embeddings for multiple chunks in batch
   */
  async generateBatchEmbeddings(chunks: DocumentChunk[]): Promise<EmbeddedChunk[]> {
    const embeddedChunks: EmbeddedChunk[] = [];

    // Process in batches to avoid rate limits
    const batchSize = this.config.provider === 'openai' ? 100 : 10;

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);

      const embeddings = await Promise.all(
        batch.map(chunk => this.generateEmbedding(chunk.content))
      );

      batch.forEach((chunk, index) => {
        embeddedChunks.push({
          ...chunk,
          embedding: embeddings[index]
        });
      });

      // Rate limiting delay
      if (i + batchSize < chunks.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return embeddedChunks;
  }

  /**
   * Generate embedding using OpenAI API
   */
  private async generateOpenAIEmbedding(text: string): Promise<number[]> {
    if (!this.openaiClient) {
      throw new Error('OpenAI client not initialized');
    }

    const response = await this.openaiClient.embeddings.create({
      model: this.config.model!,
      input: text,
      encoding_format: 'float'
    });

    return response.data[0].embedding;
  }

  /**
   * Generate embedding using Anthropic (Claude)
   * Note: Claude doesn't have native embedding API, so we use a workaround
   * by getting semantic representation from the model
   */
  private async generateAnthropicEmbedding(text: string): Promise<number[]> {
    if (!this.anthropicClient) {
      throw new Error('Anthropic client not initialized');
    }

    // Use Claude to generate a semantic summary, then create a simple embedding
    // This is a fallback - ideally use a dedicated embedding service
    const message = await this.anthropicClient.messages.create({
      model: this.config.model!,
      max_tokens: 100,
      messages: [{
        role: 'user',
        content: `Summarize this text in 10 keywords separated by spaces:\n\n${text}`
      }]
    });

    const keywords = (message.content[0] as { type: 'text'; text: string }).text
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 10);

    // Create a simple hash-based embedding from keywords
    // Note: This is not ideal - recommend using OpenAI or Voyage for production
    return this.createHashEmbedding(keywords.join(' '));
  }

  /**
   * Create a simple hash-based embedding (fallback method)
   * Note: This is not a true semantic embedding - use proper embedding services in production
   */
  private createHashEmbedding(text: string): number[] {
    const embedding = new Array(this.config.dimensions!).fill(0);
    const words = text.toLowerCase().split(/\s+/);

    words.forEach((word, wordIndex) => {
      for (let i = 0; i < word.length; i++) {
        const charCode = word.charCodeAt(i);
        const index = (charCode + wordIndex * 13) % embedding.length;
        embedding[index] += Math.sin(charCode * (wordIndex + 1)) * 0.1;
      }
    });

    // Normalize
    const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0));
    return embedding.map(val => magnitude > 0 ? val / magnitude : 0);
  }

  /**
   * Chunk markdown content into smaller pieces for embedding
   */
  static chunkMarkdown(content: string, maxChunkSize: number = 500): DocumentChunk[] {
    const chunks: DocumentChunk[] = [];

    // Split by headers first
    const sections = content.split(/(?=^#{1,6}\s)/m);
    let position = 0;

    sections.forEach(section => {
      if (!section.trim()) return;

      // Extract section title from header
      const headerMatch = section.match(/^(#{1,6})\s+(.+)/m);
      const sectionTitle = headerMatch ? headerMatch[2].trim() : undefined;

      // Split large sections into smaller chunks
      let remaining = section;

      while (remaining.length > 0) {
        let chunk = remaining.slice(0, maxChunkSize);

        // Try to break at sentence or paragraph boundary
        if (remaining.length > maxChunkSize) {
          const breakPoints = [
            chunk.lastIndexOf('\n\n'),
            chunk.lastIndexOf('. '),
            chunk.lastIndexOf('.\n'),
            chunk.lastIndexOf('! '),
            chunk.lastIndexOf('? ')
          ];

          const breakPoint = Math.max(...breakPoints);
          if (breakPoint > maxChunkSize * 0.5) {
            chunk = remaining.slice(0, breakPoint + 1);
          }
        }

        const trimmedChunk = chunk.trim();
        if (trimmedChunk.length > 0) {
          chunks.push({
            content: trimmedChunk,
            section: sectionTitle,
            position,
            metadata: {
              length: trimmedChunk.length,
              hasHeader: !!headerMatch
            }
          });
          position++;
        }

        remaining = remaining.slice(chunk.length);
      }
    });

    return chunks;
  }

  /**
   * Process a markdown document: chunk and embed
   */
  async processDocument(content: string): Promise<EmbeddedChunk[]> {
    const chunks = EmbeddingService.chunkMarkdown(content);
    return await this.generateBatchEmbeddings(chunks);
  }
}

/**
 * Embedding Storage Service - Stores embeddings in Supabase
 */
export class EmbeddingStorageService {
  private supabase: SupabaseClient;
  private projectId: string;

  constructor(supabaseUrl: string, supabaseKey: string, projectId: string) {
    this.supabase = createClient(supabaseUrl, supabaseKey);
    this.projectId = projectId;
  }

  /**
   * Store document with embeddings in Supabase
   */
  async storeDocument(
    category: string,
    title: string,
    content: string,
    filePath: string,
    embeddedChunks: EmbeddedChunk[]
  ): Promise<{ documentId: string; chunkCount: number }> {
    try {
      // 1. Get or create project
      let supabaseProjectId = await this.ensureProject();

      // 2. Upsert document
      const { data: doc, error: docError } = await this.supabase
        .from('kb_documents')
        .upsert({
          project_id: supabaseProjectId,
          external_id: `${category}/${title}`,
          category,
          title,
          content,
          file_path: filePath,
          file_hash: this.hashContent(content),
          indexed_at: new Date().toISOString()
        }, { onConflict: 'external_id' })
        .select('id')
        .single();

      if (docError || !doc) {
        throw new Error(`Failed to upsert document: ${docError?.message}`);
      }

      // 3. Delete old chunks
      await this.supabase
        .from('kb_chunks')
        .delete()
        .eq('document_id', doc.id);

      // 4. Insert new chunks with embeddings
      const chunksToInsert = embeddedChunks.map(chunk => ({
        document_id: doc.id,
        project_id: supabaseProjectId,
        content: chunk.content,
        embedding: chunk.embedding,
        position: chunk.position,
        section: chunk.section,
        metadata: chunk.metadata || {}
      }));

      const { error: chunksError } = await this.supabase
        .from('kb_chunks')
        .insert(chunksToInsert);

      if (chunksError) {
        throw new Error(`Failed to insert chunks: ${chunksError.message}`);
      }

      return {
        documentId: doc.id,
        chunkCount: embeddedChunks.length
      };
    } catch (error) {
      console.error('[EmbeddingStorage] Failed to store document:', error);
      throw error;
    }
  }

  /**
   * Ensure project exists in Supabase
   */
  private async ensureProject(): Promise<string> {
    const { data, error } = await this.supabase
      .from('projects')
      .select('id')
      .eq('external_id', this.projectId)
      .single();

    if (error || !data) {
      const { data: newProject } = await this.supabase
        .from('projects')
        .insert({ external_id: this.projectId, name: this.projectId })
        .select('id')
        .single();

      return newProject!.id;
    }

    return data.id;
  }

  /**
   * Generate content hash for change detection
   */
  private hashContent(content: string): string {
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return hash.toString(36);
  }

  /**
   * Search for similar chunks using vector similarity
   */
  async searchSimilar(
    queryEmbedding: number[],
    categories?: string[],
    threshold: number = 0.7,
    limit: number = 10
  ): Promise<Array<{
    content: string;
    section?: string;
    category: string;
    title: string;
    similarity: number;
  }>> {
    try {
      const supabaseProjectId = await this.ensureProject();

      // Build query
      let query = this.supabase.rpc('search_kb_chunks', {
        query_embedding: queryEmbedding,
        match_project_id: supabaseProjectId,
        match_categories: categories || null,
        match_threshold: threshold,
        match_count: limit
      });

      const { data, error } = await query;

      if (error) {
        throw new Error(`Search failed: ${error.message}`);
      }

      return data || [];
    } catch (error) {
      console.error('[EmbeddingStorage] Search failed:', error);
      throw error;
    }
  }
}

/**
 * Get embedding configuration from environment
 */
export function getEmbeddingConfig(): EmbeddingConfig | null {
  // Try OpenAI first
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    return {
      provider: 'openai',
      apiKey: openaiKey,
      model: 'text-embedding-3-small'
    };
  }

  // Try Anthropic
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (anthropicKey) {
    return {
      provider: 'anthropic',
      apiKey: anthropicKey,
      model: 'claude-3-5-sonnet-20241022'
    };
  }

  return null;
}
