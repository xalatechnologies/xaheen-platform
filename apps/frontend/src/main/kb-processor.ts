/**
 * Knowledge Base Processor Service
 * Converts uploaded documents to proper KB format and creates vector embeddings
 */

import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { app } from 'electron';
import { EventEmitter } from 'events';
import { findPythonCommand, parsePythonCommand } from './python-detector';
import { ensureDir, safeWriteFile, safeReadFile } from './fs-utils';

const DEBUG = process.env.DEBUG === 'true' || process.env.NODE_ENV === 'development';

function debug(...args: unknown[]): void {
  if (DEBUG) {
    console.warn('[KBProcessor]', ...args);
  }
}

/** Knowledge base document categories */
export type KBCategory = 'prd' | 'requirements' | 'data' | 'ui-ux' | 'decisions' | 'tasks';

/** Document chunk for vector storage */
export interface KBChunk {
  id: string;
  documentId: string;
  content: string;
  metadata: {
    category: KBCategory;
    filename: string;
    section?: string;
    position: number;
  };
  embedding?: number[];
}

/** Indexed document metadata */
export interface KBDocument {
  id: string;
  filename: string;
  category: KBCategory;
  path: string;
  hash: string;
  chunks: number;
  indexedAt: string;
  size: number;
}

/** Vector index for a project */
export interface KBIndex {
  version: number;
  projectPath: string;
  documents: KBDocument[];
  lastUpdated: string;
}

/** Processing progress event */
export interface KBProcessingProgress {
  stage: 'converting' | 'chunking' | 'embedding' | 'indexing' | 'complete' | 'error';
  message: string;
  progress?: number;
}

/** Category templates for document conversion */
const CATEGORY_TEMPLATES: Record<KBCategory, string> = {
  prd: `# Product Requirements Document (PRD)

## Overview
**Product Name:** [Extract from document]
**Version:** 1.0
**Last Updated:** [Today's date]

## Problem Statement
[Extract the problem being solved]

## Goals & Objectives
[List main goals]

## Target Users
[Identify user personas]

## Scope
### In Scope
[What's included]

### Out of Scope
[What's excluded]

## User Journeys
[Key user flows]

## Success Metrics
[How success is measured]

## Constraints & Risks
[Known limitations and risks]`,

  requirements: `# Software Requirements Specification Document (SRSD)

## Functional Requirements
[List functional requirements with IDs like FR-001]

## Non-Functional Requirements
### Performance
[Performance requirements]

### Security
[Security requirements]

### Accessibility
[Accessibility requirements]

## Data Requirements
[Data storage and handling requirements]

## Integration Requirements
[External system integrations]

## Acceptance Criteria
[How requirements will be validated]`,

  data: `# Data Model & ERD

## Source of Truth
- \`erd.canvas.json\` is the canonical editable representation
- \`schema.prisma\` and \`erd.mmd\` are generated exports

## Entities
[List all entities/tables with descriptions]

## Relationships
[Describe relationships between entities]

## Invariants
[Business rules and constraints]

## Data Dictionary
[Field definitions and types]`,

  'ui-ux': `# UX Design Document

## User Flows
[Key user journeys with steps]

## Screen Inventory
[List of screens/views]

## Component Specifications
[UI component details]

## Design Tokens
[Colors, typography, spacing]

## Accessibility Notes
[A11y considerations]`,

  decisions: `# Architecture Decision Record (ADR)

## Status
[Proposed/Accepted/Deprecated]

## Context
[Why this decision is needed]

## Decision
[What was decided]

## Consequences
### Positive
[Benefits]

### Negative
[Drawbacks]

## Alternatives Considered
[Other options evaluated]`,

  tasks: `# Task List

## Backlog
[Pending tasks with priority]

## In Progress
[Current work items]

## Done
[Completed tasks]

## Task Details
[Detailed task descriptions]`
};

/**
 * Knowledge Base Processor
 * Handles document conversion and vector indexing
 */
export class KBProcessor extends EventEmitter {
  private pythonCmd: string | null = null;

  constructor() {
    super();
    this.initPython();
  }

  private async initPython(): Promise<void> {
    this.pythonCmd = await findPythonCommand();
  }

  /**
   * Get the vector index path for a project
   */
  private getIndexPath(projectPath: string): string {
    return path.join(projectPath, 'docs', 'knowledge_base', '.kb_index.json');
  }

  /**
   * Get the chunks directory for a project
   */
  private getChunksDir(projectPath: string): string {
    return path.join(projectPath, 'docs', 'knowledge_base', '.chunks');
  }

  /**
   * Load or create the KB index
   */
  async loadIndex(projectPath: string): Promise<KBIndex> {
    const indexPath = this.getIndexPath(projectPath);
    
    if (fs.existsSync(indexPath)) {
      try {
        const content = safeReadFile(indexPath);
        if (content) {
          return JSON.parse(content) as KBIndex;
        }
      } catch (err) {
        debug('Failed to load index:', err);
      }
    }

    return {
      version: 1,
      projectPath,
      documents: [],
      lastUpdated: new Date().toISOString()
    };
  }

  /**
   * Save the KB index
   */
  async saveIndex(projectPath: string, index: KBIndex): Promise<void> {
    const indexPath = this.getIndexPath(projectPath);
    ensureDir(path.dirname(indexPath));
    index.lastUpdated = new Date().toISOString();
    safeWriteFile(indexPath, JSON.stringify(index, null, 2));
  }

  /**
   * Convert uploaded document to proper KB format using AI
   */
  async convertDocument(
    content: string,
    targetCategory: KBCategory,
    filename: string,
    onProgress?: (progress: KBProcessingProgress) => void
  ): Promise<string> {
    onProgress?.({ stage: 'converting', message: 'Analyzing document structure...' });

    const template = CATEGORY_TEMPLATES[targetCategory];
    const prompt = this.buildConversionPrompt(content, targetCategory, template);

    try {
      // Use Perplexity or fallback to template-based conversion
      const converted = await this.callConversionAI(prompt, content, targetCategory);
      onProgress?.({ stage: 'converting', message: 'Document converted successfully', progress: 100 });
      return converted;
    } catch (err) {
      debug('AI conversion failed, using template extraction:', err);
      // Fallback: Extract key sections and fit into template
      return this.templateBasedConversion(content, targetCategory, template);
    }
  }

  /**
   * Build conversion prompt for AI
   */
  private buildConversionPrompt(content: string, category: KBCategory, template: string): string {
    const categoryDescriptions: Record<KBCategory, string> = {
      prd: 'Product Requirements Document - captures product vision, goals, users, and scope',
      requirements: 'Software Requirements Specification - functional and non-functional requirements',
      data: 'Data Model documentation - entities, relationships, and data dictionary',
      'ui-ux': 'UX Design documentation - user flows, screens, and design specifications',
      decisions: 'Architecture Decision Record - technical decisions with context and rationale',
      tasks: 'Task list - organized backlog with priorities and details'
    };

    return `Convert the following document into a well-structured ${categoryDescriptions[category]}.

Use this template structure:
${template}

Guidelines:
1. Extract and organize relevant information from the source document
2. Use clear, professional language
3. Add section headers and formatting
4. Include all relevant details from the source
5. If information is missing for a section, note it as "[To be defined]"
6. Maintain any technical details, code snippets, or specifications
7. Use markdown formatting

Source document:
---
${content}
---

Output the converted document in markdown format:`;
  }

  /**
   * Call AI service for document conversion
   */
  private async callConversionAI(prompt: string, content: string, category: KBCategory): Promise<string> {
    // Try to use Perplexity API if available
    const perplexityKey = process.env.PERPLEXITY_API_KEY;
    
    if (perplexityKey) {
      try {
        const response = await fetch('https://api.perplexity.ai/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${perplexityKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'sonar',
            messages: [
              { role: 'system', content: 'You are a technical documentation expert. Convert documents to well-structured formats.' },
              { role: 'user', content: prompt }
            ],
            max_tokens: 4096,
            temperature: 0.1
          })
        });

        if (response.ok) {
          const data = await response.json();
          return data.choices?.[0]?.message?.content || this.templateBasedConversion(content, category, CATEGORY_TEMPLATES[category]);
        }
      } catch (err) {
        debug('Perplexity API error:', err);
      }
    }

    // Fallback to template-based conversion
    return this.templateBasedConversion(content, category, CATEGORY_TEMPLATES[category]);
  }

  /**
   * Template-based conversion fallback
   */
  private templateBasedConversion(content: string, category: KBCategory, template: string): string {
    // Extract sections from content using common patterns
    const sections = this.extractSections(content);
    
    // Fill template with extracted content
    let result = template;
    
    // Replace placeholder sections with actual content
    for (const [heading, sectionContent] of Object.entries(sections)) {
      const pattern = new RegExp(`\\[${heading}[^\\]]*\\]`, 'gi');
      result = result.replace(pattern, sectionContent || '[To be defined]');
    }

    // Append any remaining content that didn't fit the template
    const unmatchedContent = this.getUnmatchedContent(content, sections);
    if (unmatchedContent.trim()) {
      result += '\n\n## Additional Information\n\n' + unmatchedContent;
    }

    return result;
  }

  /**
   * Extract sections from document content
   */
  private extractSections(content: string): Record<string, string> {
    const sections: Record<string, string> = {};
    
    // Split by markdown headers
    const headerPattern = /^#{1,3}\s+(.+)$/gm;
    const matches = [...content.matchAll(headerPattern)];
    
    for (let i = 0; i < matches.length; i++) {
      const match = matches[i];
      const heading = match[1].toLowerCase().trim();
      const startIndex = match.index! + match[0].length;
      const endIndex = matches[i + 1]?.index || content.length;
      const sectionContent = content.slice(startIndex, endIndex).trim();
      
      // Map common headings
      const mappings: Record<string, string[]> = {
        'problem': ['problem', 'issue', 'challenge', 'pain point'],
        'goals': ['goal', 'objective', 'aim', 'target'],
        'users': ['user', 'persona', 'audience', 'customer'],
        'scope': ['scope', 'boundary', 'limit'],
        'requirements': ['requirement', 'feature', 'functionality'],
        'data': ['data', 'model', 'entity', 'schema'],
        'design': ['design', 'ui', 'ux', 'interface'],
        'decision': ['decision', 'choice', 'approach'],
        'task': ['task', 'todo', 'action', 'item']
      };

      for (const [key, keywords] of Object.entries(mappings)) {
        if (keywords.some(kw => heading.includes(kw))) {
          sections[key] = sectionContent;
          break;
        }
      }
    }

    return sections;
  }

  /**
   * Get content that wasn't matched to any section
   */
  private getUnmatchedContent(content: string, sections: Record<string, string>): string {
    let remaining = content;
    for (const sectionContent of Object.values(sections)) {
      remaining = remaining.replace(sectionContent, '');
    }
    // Remove headers
    remaining = remaining.replace(/^#{1,3}\s+.+$/gm, '');
    return remaining.trim();
  }

  /**
   * Chunk document for vector storage
   */
  chunkDocument(
    content: string,
    documentId: string,
    category: KBCategory,
    filename: string
  ): KBChunk[] {
    const chunks: KBChunk[] = [];
    
    // Split by sections first
    const sections = content.split(/(?=^#{1,3}\s)/m);
    let position = 0;

    for (const section of sections) {
      if (!section.trim()) continue;

      // Extract section header
      const headerMatch = section.match(/^(#{1,3})\s+(.+)$/m);
      const sectionName = headerMatch?.[2] || 'Content';

      // Split large sections into smaller chunks (max ~500 tokens / ~2000 chars)
      const maxChunkSize = 2000;
      let sectionContent = section;

      while (sectionContent.length > 0) {
        let chunkContent: string;
        
        if (sectionContent.length <= maxChunkSize) {
          chunkContent = sectionContent;
          sectionContent = '';
        } else {
          // Find a good break point (paragraph, sentence, or word boundary)
          let breakPoint = sectionContent.lastIndexOf('\n\n', maxChunkSize);
          if (breakPoint < maxChunkSize / 2) {
            breakPoint = sectionContent.lastIndexOf('. ', maxChunkSize);
          }
          if (breakPoint < maxChunkSize / 2) {
            breakPoint = sectionContent.lastIndexOf(' ', maxChunkSize);
          }
          if (breakPoint < 0) breakPoint = maxChunkSize;

          chunkContent = sectionContent.slice(0, breakPoint + 1).trim();
          sectionContent = sectionContent.slice(breakPoint + 1).trim();
        }

        if (chunkContent.trim()) {
          chunks.push({
            id: crypto.randomUUID(),
            documentId,
            content: chunkContent,
            metadata: {
              category,
              filename,
              section: sectionName,
              position: position++
            }
          });
        }
      }
    }

    return chunks;
  }

  /**
   * Generate embeddings for chunks using Ollama or OpenAI
   */
  async generateEmbeddings(
    chunks: KBChunk[],
    onProgress?: (progress: KBProcessingProgress) => void
  ): Promise<KBChunk[]> {
    onProgress?.({ stage: 'embedding', message: 'Generating embeddings...', progress: 0 });

    // Try Ollama first (local, free)
    const ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    const embeddingModel = process.env.OLLAMA_EMBEDDING_MODEL || 'nomic-embed-text';

    try {
      // Check if Ollama is available
      const statusRes = await fetch(`${ollamaUrl}/api/tags`, { method: 'GET' });
      if (!statusRes.ok) throw new Error('Ollama not available');

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        
        const response = await fetch(`${ollamaUrl}/api/embeddings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: embeddingModel,
            prompt: chunk.content
          })
        });

        if (response.ok) {
          const data = await response.json();
          chunk.embedding = data.embedding;
        }

        const progress = Math.round(((i + 1) / chunks.length) * 100);
        onProgress?.({ stage: 'embedding', message: `Embedding chunk ${i + 1}/${chunks.length}`, progress });
      }

      return chunks;
    } catch (err) {
      debug('Ollama embedding failed:', err);
      
      // Try OpenAI as fallback
      const openaiKey = process.env.OPENAI_API_KEY;
      if (openaiKey) {
        return this.generateOpenAIEmbeddings(chunks, openaiKey, onProgress);
      }

      // Return chunks without embeddings - will use keyword search
      onProgress?.({ stage: 'embedding', message: 'Embeddings skipped (no provider available)', progress: 100 });
      return chunks;
    }
  }

  /**
   * Generate embeddings using OpenAI
   */
  private async generateOpenAIEmbeddings(
    chunks: KBChunk[],
    apiKey: string,
    onProgress?: (progress: KBProcessingProgress) => void
  ): Promise<KBChunk[]> {
    const batchSize = 20; // OpenAI allows batching

    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      const inputs = batch.map(c => c.content);

      try {
        const response = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'text-embedding-3-small',
            input: inputs
          })
        });

        if (response.ok) {
          const data = await response.json();
          for (let j = 0; j < batch.length; j++) {
            batch[j].embedding = data.data[j].embedding;
          }
        }
      } catch (err) {
        debug('OpenAI embedding error:', err);
      }

      const progress = Math.round(Math.min(i + batchSize, chunks.length) / chunks.length * 100);
      onProgress?.({ stage: 'embedding', message: `Embedding chunks...`, progress });
    }

    return chunks;
  }

  /**
   * Save chunks to disk
   */
  async saveChunks(projectPath: string, chunks: KBChunk[]): Promise<void> {
    const chunksDir = this.getChunksDir(projectPath);
    ensureDir(chunksDir);

    // Group chunks by document
    const byDocument: Record<string, KBChunk[]> = {};
    for (const chunk of chunks) {
      if (!byDocument[chunk.documentId]) {
        byDocument[chunk.documentId] = [];
      }
      byDocument[chunk.documentId].push(chunk);
    }

    // Save each document's chunks
    for (const [docId, docChunks] of Object.entries(byDocument)) {
      const chunkFile = path.join(chunksDir, `${docId}.json`);
      safeWriteFile(chunkFile, JSON.stringify(docChunks, null, 2));
    }
  }

  /**
   * Load chunks for a document
   */
  async loadChunks(projectPath: string, documentId: string): Promise<KBChunk[]> {
    const chunkFile = path.join(this.getChunksDir(projectPath), `${documentId}.json`);
    
    if (fs.existsSync(chunkFile)) {
      const content = safeReadFile(chunkFile);
      if (content) {
        return JSON.parse(content) as KBChunk[];
      }
    }

    return [];
  }

  /**
   * Load all chunks for a project
   */
  async loadAllChunks(projectPath: string): Promise<KBChunk[]> {
    const chunksDir = this.getChunksDir(projectPath);
    const allChunks: KBChunk[] = [];

    if (!fs.existsSync(chunksDir)) {
      return allChunks;
    }

    const files = fs.readdirSync(chunksDir).filter(f => f.endsWith('.json'));
    for (const file of files) {
      const content = safeReadFile(path.join(chunksDir, file));
      if (content) {
        const chunks = JSON.parse(content) as KBChunk[];
        allChunks.push(...chunks);
      }
    }

    return allChunks;
  }

  /**
   * Process and index a document
   */
  async processDocument(
    projectPath: string,
    content: string,
    category: KBCategory,
    filename: string,
    convert: boolean = true,
    onProgress?: (progress: KBProcessingProgress) => void
  ): Promise<{ convertedContent: string; document: KBDocument }> {
    const documentId = crypto.randomUUID();
    
    // Convert document if requested
    let processedContent = content;
    if (convert) {
      processedContent = await this.convertDocument(content, category, filename, onProgress);
    }

    // Chunk the document
    onProgress?.({ stage: 'chunking', message: 'Splitting document into chunks...' });
    const chunks = this.chunkDocument(processedContent, documentId, category, filename);

    // Generate embeddings
    const embeddedChunks = await this.generateEmbeddings(chunks, onProgress);

    // Save chunks
    onProgress?.({ stage: 'indexing', message: 'Saving to index...' });
    await this.saveChunks(projectPath, embeddedChunks);

    // Update index
    const index = await this.loadIndex(projectPath);
    const document: KBDocument = {
      id: documentId,
      filename,
      category,
      path: path.join('docs', 'knowledge_base', category, filename),
      hash: crypto.createHash('md5').update(processedContent).digest('hex'),
      chunks: chunks.length,
      indexedAt: new Date().toISOString(),
      size: processedContent.length
    };

    // Remove old version if exists
    index.documents = index.documents.filter(d => 
      !(d.filename === filename && d.category === category)
    );
    index.documents.push(document);
    await this.saveIndex(projectPath, index);

    onProgress?.({ stage: 'complete', message: 'Document processed successfully', progress: 100 });

    return { convertedContent: processedContent, document };
  }

  /**
   * Semantic search across knowledge base
   */
  async search(
    projectPath: string,
    query: string,
    limit: number = 10
  ): Promise<Array<{ chunk: KBChunk; score: number }>> {
    const allChunks = await this.loadAllChunks(projectPath);
    
    if (allChunks.length === 0) {
      return [];
    }

    // Check if we have embeddings
    const hasEmbeddings = allChunks.some(c => c.embedding && c.embedding.length > 0);

    if (hasEmbeddings) {
      // Try semantic search
      try {
        const queryEmbedding = await this.getQueryEmbedding(query);
        if (queryEmbedding) {
          return this.semanticSearch(allChunks, queryEmbedding, limit);
        }
      } catch (err) {
        debug('Semantic search failed, falling back to keyword:', err);
      }
    }

    // Fallback to keyword search
    return this.keywordSearch(allChunks, query, limit);
  }

  /**
   * Get embedding for search query
   */
  private async getQueryEmbedding(query: string): Promise<number[] | null> {
    const ollamaUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    const embeddingModel = process.env.OLLAMA_EMBEDDING_MODEL || 'nomic-embed-text';

    try {
      const response = await fetch(`${ollamaUrl}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: embeddingModel, prompt: query })
      });

      if (response.ok) {
        const data = await response.json();
        return data.embedding;
      }
    } catch {
      // Try OpenAI
      const openaiKey = process.env.OPENAI_API_KEY;
      if (openaiKey) {
        const response = await fetch('https://api.openai.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openaiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'text-embedding-3-small',
            input: query
          })
        });

        if (response.ok) {
          const data = await response.json();
          return data.data[0].embedding;
        }
      }
    }

    return null;
  }

  /**
   * Semantic search using cosine similarity
   */
  private semanticSearch(
    chunks: KBChunk[],
    queryEmbedding: number[],
    limit: number
  ): Array<{ chunk: KBChunk; score: number }> {
    const results: Array<{ chunk: KBChunk; score: number }> = [];

    for (const chunk of chunks) {
      if (chunk.embedding && chunk.embedding.length > 0) {
        const score = this.cosineSimilarity(queryEmbedding, chunk.embedding);
        results.push({ chunk, score });
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    const magnitude = Math.sqrt(normA) * Math.sqrt(normB);
    return magnitude === 0 ? 0 : dotProduct / magnitude;
  }

  /**
   * Keyword-based search fallback
   */
  private keywordSearch(
    chunks: KBChunk[],
    query: string,
    limit: number
  ): Array<{ chunk: KBChunk; score: number }> {
    const queryTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 2);
    const results: Array<{ chunk: KBChunk; score: number }> = [];

    for (const chunk of chunks) {
      const content = chunk.content.toLowerCase();
      let score = 0;

      for (const term of queryTerms) {
        // Count occurrences
        const regex = new RegExp(term, 'gi');
        const matches = content.match(regex);
        if (matches) {
          score += matches.length;
        }
      }

      if (score > 0) {
        // Normalize by content length
        score = score / Math.sqrt(content.length);
        results.push({ chunk, score });
      }
    }

    results.sort((a, b) => b.score - a.score);
    return results.slice(0, limit);
  }

  /**
   * Delete document from index
   */
  async deleteDocument(projectPath: string, documentId: string): Promise<void> {
    // Remove from index
    const index = await this.loadIndex(projectPath);
    index.documents = index.documents.filter(d => d.id !== documentId);
    await this.saveIndex(projectPath, index);

    // Delete chunk file
    const chunkFile = path.join(this.getChunksDir(projectPath), `${documentId}.json`);
    if (fs.existsSync(chunkFile)) {
      fs.unlinkSync(chunkFile);
    }
  }
}

// Export singleton instance
export const kbProcessor = new KBProcessor();
