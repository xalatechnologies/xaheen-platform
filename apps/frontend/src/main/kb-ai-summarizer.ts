/**
 * KB AI Summarization Service
 * 
 * Uses Claude to automatically generate intelligent summaries for KB documents:
 * - 2-3 sentence overview
 * - Key points extraction
 * - Action items identification
 * - Automatic tagging
 * - Related concepts mapping
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import path from 'path';
import Anthropic from '@anthropic-ai/sdk';

export interface DocumentSummary {
  summary: string;
  keyPoints: string[];
  actionItems: string[];
  tags: string[];
  relatedConcepts: string[];
  generated_at: string;
}

export interface SummarizationResult {
  success: boolean;
  summary?: DocumentSummary;
  error?: string;
}

export class KBAISummarizer {
  private client: Anthropic | null = null;
  private apiKey: string | null = null;

  constructor() {
    // Try to get API key from environment
    this.apiKey = process.env.ANTHROPIC_API_KEY || null;
    
    if (this.apiKey) {
      this.client = new Anthropic({ apiKey: this.apiKey });
    }
  }

  /**
   * Check if AI summarization is available
   */
  isAvailable(): boolean {
    return this.client !== null;
  }

  /**
   * Summarize a KB document using AI
   */
  async summarizeDocument(
    content: string,
    category: string,
    title: string
  ): Promise<SummarizationResult> {
    if (!this.client) {
      return {
        success: false,
        error: 'AI summarization not available (ANTHROPIC_API_KEY not set)'
      };
    }

    try {
      const prompt = `You are analyzing a knowledge base document for a software project.

Document Category: ${category}
Document Title: ${title}

Document Content:
${content}

Please analyze this document and provide:

1. **Summary** (2-3 sentences): A concise overview of what this document covers
2. **Key Points** (3-7 bullet points): The most important information in this document
3. **Action Items** (if any): Concrete tasks, requirements, or TODOs mentioned
4. **Tags** (3-10 keywords): Relevant keywords for categorization and search
5. **Related Concepts**: Technologies, patterns, or concepts referenced that developers should know about

Format your response as JSON:
{
  "summary": "...",
  "keyPoints": ["...", "..."],
  "actionItems": ["...", "..."],
  "tags": ["...", "..."],
  "relatedConcepts": ["...", "..."]
}

Be concise but comprehensive. Focus on information that will help developers quickly understand and find this document.`;

      const message = await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1500,
        messages: [{
          role: 'user',
          content: prompt
        }]
      });

      const responseText = (message.content[0] as { type: 'text'; text: string }).text;
      
      // Extract JSON from response (handles markdown code blocks)
      let jsonText = responseText;
      const jsonMatch = responseText.match(/```json\n([\s\S]*?)\n```/) || 
                        responseText.match(/```\n([\s\S]*?)\n```/) ||
                        responseText.match(/\{[\s\S]*\}/);
      
      if (jsonMatch) {
        jsonText = jsonMatch[1] || jsonMatch[0];
      }

      const parsed = JSON.parse(jsonText);

      const summary: DocumentSummary = {
        summary: parsed.summary || '',
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
        actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems : [],
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        relatedConcepts: Array.isArray(parsed.relatedConcepts) ? parsed.relatedConcepts : [],
        generated_at: new Date().toISOString()
      };

      return {
        success: true,
        summary
      };
    } catch (error) {
      console.error('[KB AI Summarizer] Error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to summarize document'
      };
    }
  }

  /**
   * Summarize all documents in a category
   */
  async summarizeCategory(
    kbPath: string,
    category: string,
    progressCallback?: (current: number, total: number, file: string) => void
  ): Promise<{
    success: boolean;
    summaries: Array<{ file: string; summary: DocumentSummary }>;
    errors: Array<{ file: string; error: string }>;
  }> {
    const categoryPath = path.join(kbPath, category);
    
    if (!existsSync(categoryPath)) {
      return {
        success: false,
        summaries: [],
        errors: [{ file: category, error: 'Category does not exist' }]
      };
    }

    const { readdirSync } = await import('fs');
    const files = readdirSync(categoryPath).filter(f => f.endsWith('.md'));
    
    const summaries: Array<{ file: string; summary: DocumentSummary }> = [];
    const errors: Array<{ file: string; error: string }> = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      
      if (progressCallback) {
        progressCallback(i + 1, files.length, file);
      }

      try {
        const filePath = path.join(categoryPath, file);
        const content = readFileSync(filePath, 'utf-8');
        const title = path.basename(file, '.md');

        const result = await this.summarizeDocument(content, category, title);

        if (result.success && result.summary) {
          summaries.push({ file, summary: result.summary });

          // Save summary as YAML frontmatter
          this.saveSummaryToDocument(filePath, content, result.summary);
        } else {
          errors.push({ file, error: result.error || 'Unknown error' });
        }

        // Rate limiting - wait 1 second between requests
        if (i < files.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      } catch (error) {
        errors.push({ 
          file, 
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }

    return {
      success: errors.length === 0,
      summaries,
      errors
    };
  }

  /**
   * Save summary as YAML frontmatter in the document
   */
  private saveSummaryToDocument(
    filePath: string,
    content: string,
    summary: DocumentSummary
  ): void {
    // Check if document already has frontmatter
    const hasFrontmatter = content.startsWith('---\n');
    
    let newContent: string;

    if (hasFrontmatter) {
      // Replace existing frontmatter
      const endIndex = content.indexOf('\n---\n', 4);
      if (endIndex !== -1) {
        const bodyContent = content.substring(endIndex + 5);
        newContent = this.createFrontmatter(summary) + bodyContent;
      } else {
        // Malformed frontmatter, prepend new one
        newContent = this.createFrontmatter(summary) + content;
      }
    } else {
      // Add frontmatter
      newContent = this.createFrontmatter(summary) + content;
    }

    writeFileSync(filePath, newContent, 'utf-8');
  }

  /**
   * Create YAML frontmatter from summary
   */
  private createFrontmatter(summary: DocumentSummary): string {
    const yaml: string[] = [];
    yaml.push('---');
    yaml.push(`summary: "${this.escapeYaml(summary.summary)}"`);
    
    if (summary.keyPoints.length > 0) {
      yaml.push('key_points:');
      summary.keyPoints.forEach(point => {
        yaml.push(`  - "${this.escapeYaml(point)}"`);
      });
    }

    if (summary.actionItems.length > 0) {
      yaml.push('action_items:');
      summary.actionItems.forEach(item => {
        yaml.push(`  - "${this.escapeYaml(item)}"`);
      });
    }

    if (summary.tags.length > 0) {
      yaml.push('tags:');
      summary.tags.forEach(tag => {
        yaml.push(`  - ${tag}`);
      });
    }

    if (summary.relatedConcepts.length > 0) {
      yaml.push('related_concepts:');
      summary.relatedConcepts.forEach(concept => {
        yaml.push(`  - ${concept}`);
      });
    }

    yaml.push(`generated_at: ${summary.generated_at}`);
    yaml.push('---\n\n');

    return yaml.join('\n');
  }

  /**
   * Escape special characters for YAML
   */
  private escapeYaml(str: string): string {
    return str.replace(/"/g, '\\"').replace(/\n/g, ' ');
  }

  /**
   * Extract summary from document frontmatter
   */
  static extractSummary(content: string): DocumentSummary | null {
    if (!content.startsWith('---\n')) {
      return null;
    }

    const endIndex = content.indexOf('\n---\n', 4);
    if (endIndex === -1) {
      return null;
    }

    const frontmatter = content.substring(4, endIndex);
    
    try {
      // Simple YAML parser for our specific format
      const summary: Partial<DocumentSummary> = {};
      
      const summaryMatch = frontmatter.match(/summary:\s*"(.+?)"/);
      if (summaryMatch) {
        summary.summary = summaryMatch[1].replace(/\\"/g, '"');
      }

      const keyPointsMatch = frontmatter.match(/key_points:\s*\n((?:\s*-\s*".+?"\s*\n?)+)/);
      if (keyPointsMatch) {
        summary.keyPoints = keyPointsMatch[1]
          .match(/- "(.+?)"/g)
          ?.map(m => m.match(/- "(.+?)"/)?.[1] || '') || [];
      }

      const actionItemsMatch = frontmatter.match(/action_items:\s*\n((?:\s*-\s*".+?"\s*\n?)+)/);
      if (actionItemsMatch) {
        summary.actionItems = actionItemsMatch[1]
          .match(/- "(.+?)"/g)
          ?.map(m => m.match(/- "(.+?)"/)?.[1] || '') || [];
      }

      const tagsMatch = frontmatter.match(/tags:\s*\n((?:\s*-\s*\w+\s*\n?)+)/);
      if (tagsMatch) {
        summary.tags = tagsMatch[1]
          .match(/- (\w+)/g)
          ?.map(m => m.match(/- (\w+)/)?.[1] || '') || [];
      }

      const conceptsMatch = frontmatter.match(/related_concepts:\s*\n((?:\s*-\s*[\w\s]+\s*\n?)+)/);
      if (conceptsMatch) {
        summary.relatedConcepts = conceptsMatch[1]
          .match(/- ([\w\s]+)/g)
          ?.map(m => m.match(/- ([\w\s]+)/)?.[1]?.trim() || '') || [];
      }

      const generatedMatch = frontmatter.match(/generated_at:\s*(.+)/);
      if (generatedMatch) {
        summary.generated_at = generatedMatch[1].trim();
      }

      if (summary.summary) {
        return summary as DocumentSummary;
      }

      return null;
    } catch (error) {
      console.error('[KB AI Summarizer] Failed to parse frontmatter:', error);
      return null;
    }
  }
}

/**
 * Summarize all KB documents in a project
 */
export async function summarizeAllKBDocuments(
  projectPath: string,
  progressCallback?: (stage: string, current: number, total: number, detail?: string) => void
): Promise<{
  success: boolean;
  stats: {
    total: number;
    summarized: number;
    errors: number;
  };
  summaries: Array<{ category: string; file: string; summary: DocumentSummary }>;
  errors: Array<{ category: string; file: string; error: string }>;
}> {
  const summarizer = new KBAISummarizer();
  
  if (!summarizer.isAvailable()) {
    return {
      success: false,
      stats: { total: 0, summarized: 0, errors: 1 },
      summaries: [],
      errors: [{ category: '', file: '', error: 'ANTHROPIC_API_KEY not set' }]
    };
  }

  const kbPath = path.join(projectPath, 'docs', 'knowledge_base');
  const categories = ['prd', 'requirements', 'data', 'ui-ux', 'decisions', 'tasks', 'bmad'];
  
  const allSummaries: Array<{ category: string; file: string; summary: DocumentSummary }> = [];
  const allErrors: Array<{ category: string; file: string; error: string }> = [];

  for (const category of categories) {
    const categoryPath = path.join(kbPath, category);
    
    if (!existsSync(categoryPath)) continue;

    if (progressCallback) {
      progressCallback(`Summarizing ${category}`, 0, 0, category);
    }

    const result = await summarizer.summarizeCategory(
      kbPath,
      category,
      (current, total, file) => {
        if (progressCallback) {
          progressCallback(`Summarizing ${category}`, current, total, file);
        }
      }
    );

    result.summaries.forEach(s => {
      allSummaries.push({ category, ...s });
    });

    result.errors.forEach(e => {
      allErrors.push({ category, ...e });
    });
  }

  return {
    success: allErrors.length === 0,
    stats: {
      total: allSummaries.length + allErrors.length,
      summarized: allSummaries.length,
      errors: allErrors.length
    },
    summaries: allSummaries,
    errors: allErrors
  };
}
