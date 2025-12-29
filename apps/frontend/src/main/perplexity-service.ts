/**
 * Perplexity API Service
 * Provides web search and deep research capabilities using Perplexity AI
 */

import { app } from 'electron';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEBUG = process.env.DEBUG === 'true' || process.env.NODE_ENV === 'development';

function debug(...args: unknown[]): void {
  if (DEBUG) {
    console.warn('[PerplexityService]', ...args);
  }
}

/** Perplexity model types */
export type PerplexityModel =
  | 'sonar'              // Fast, lightweight search
  | 'sonar-pro'          // Advanced search with more sources
  | 'sonar-reasoning'    // Complex reasoning with search
  | 'sonar-reasoning-pro'; // Most capable reasoning

/** Search focus areas */
export type SearchFocus =
  | 'web'           // General web search
  | 'academic'      // Academic papers and research
  | 'news'          // Recent news articles
  | 'youtube'       // YouTube videos
  | 'reddit'        // Reddit discussions
  | 'writing';      // Writing assistance

/** Citation from search results */
export interface PerplexityCitation {
  url: string;
  title?: string;
  snippet?: string;
}

/** Search request options */
export interface PerplexitySearchOptions {
  query: string;
  model?: PerplexityModel;
  focus?: SearchFocus;
  maxTokens?: number;
  temperature?: number;
  systemPrompt?: string;
  returnCitations?: boolean;
  returnImages?: boolean;
}

/** Research request for deep analysis */
export interface PerplexityResearchOptions {
  topic: string;
  context?: string;
  depth?: 'quick' | 'standard' | 'deep';
  focus?: SearchFocus;
  followUpQuestions?: string[];
}

/** Search/Research result */
export interface PerplexityResult {
  id: string;
  content: string;
  citations: PerplexityCitation[];
  images?: string[];
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

/** Stream chunk for real-time responses */
export interface PerplexityStreamChunk {
  id: string;
  delta: string;
  citations?: PerplexityCitation[];
  done: boolean;
}

/**
 * Perplexity API Service
 */
export class PerplexityService extends EventEmitter {
  private apiKey: string | null = null;
  private baseUrl = 'https://api.perplexity.ai';

  constructor() {
    super();
    this.loadApiKey();
  }

  /**
   * Load API key from settings or environment
   */
  private loadApiKey(): void {
    // Try environment variable first
    if (process.env.PERPLEXITY_API_KEY) {
      this.apiKey = process.env.PERPLEXITY_API_KEY;
      debug('API key loaded from environment:', this.apiKey.slice(0, 8) + '...');
      return;
    }

    // Try settings file
    try {
      const settingsPath = path.join(app.getPath('userData'), 'settings.json');
      if (fs.existsSync(settingsPath)) {
        const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
        if (settings.perplexityApiKey) {
          this.apiKey = settings.perplexityApiKey;
          debug('API key loaded from settings');
          return;
        }
      }
    } catch (err) {
      debug('Failed to load API key from settings:', err);
    }

    // Try loading from backend .env directly as fallback
    try {
      const possibleEnvPaths = [
        path.join(__dirname, '../../../backend/.env'),
        path.join(__dirname, '../../../../apps/backend/.env'),
        path.join(process.cwd(), 'apps/backend/.env'),
        path.join(process.cwd(), '.env'),
      ];

      for (const envPath of possibleEnvPaths) {
        if (fs.existsSync(envPath)) {
          const envContent = fs.readFileSync(envPath, 'utf-8');
          const match = envContent.match(/PERPLEXITY_API_KEY=(.+)/);
          if (match && match[1]) {
            this.apiKey = match[1].trim();
            debug('API key loaded from .env file:', envPath);
            return;
          }
        }
      }
    } catch (err) {
      debug('Failed to load API key from .env files:', err);
    }

    debug('No API key found in environment, settings, or .env files');
  }

  /**
   * Reload API key (call after dotenv is loaded)
   */
  reloadApiKey(): void {
    this.loadApiKey();
  }

  /**
   * Set the API key
   */
  setApiKey(apiKey: string): void {
    this.apiKey = apiKey;
  }

  /**
   * Check if API key is configured and valid
   */
  async checkApiKey(): Promise<{ valid: boolean; error?: string }> {
    if (!this.apiKey) {
      return { valid: false, error: 'No API key configured' };
    }

    try {
      // Make a minimal test request
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'sonar',
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 1
        })
      });

      if (response.ok) {
        return { valid: true };
      }

      const error = await response.text();
      return { valid: false, error: `API error: ${response.status} - ${error}` };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      return { valid: false, error: message };
    }
  }

  /**
   * Perform a web search query
   */
  async search(options: PerplexitySearchOptions): Promise<PerplexityResult> {
    if (!this.apiKey) {
      throw new Error('Perplexity API key not configured');
    }

    const model = options.model || 'sonar';
    const messages: Array<{ role: string; content: string }> = [];

    // Add system prompt if provided
    if (options.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }

    // Add focus-specific system prompt
    if (options.focus && options.focus !== 'web') {
      const focusPrompts: Record<SearchFocus, string> = {
        web: '',
        academic: 'Focus on academic papers, research publications, and scholarly sources.',
        news: 'Focus on recent news articles and current events.',
        youtube: 'Focus on YouTube videos and video content.',
        reddit: 'Focus on Reddit discussions and community insights.',
        writing: 'Help with writing, editing, and content creation.'
      };
      if (focusPrompts[options.focus]) {
        messages.push({ role: 'system', content: focusPrompts[options.focus] });
      }
    }

    messages.push({ role: 'user', content: options.query });

    const requestBody: Record<string, unknown> = {
      model,
      messages,
      max_tokens: options.maxTokens || 4096,
      temperature: options.temperature ?? 0.2,
      return_citations: options.returnCitations ?? true,
      return_images: options.returnImages ?? false
    };

    debug('Search request:', { model, query: options.query.substring(0, 100) });

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Perplexity API error: ${response.status} - ${error}`);
    }

    const data = await response.json();
    const choice = data.choices?.[0];

    return {
      id: data.id || crypto.randomUUID(),
      content: choice?.message?.content || '',
      citations: this.extractCitations(data.citations || []),
      images: data.images || [],
      model: data.model || model,
      usage: data.usage ? {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens
      } : undefined
    };
  }

  /**
   * Perform deep research on a topic with streaming
   */
  async research(
    options: PerplexityResearchOptions,
    onChunk?: (chunk: PerplexityStreamChunk) => void
  ): Promise<PerplexityResult> {
    if (!this.apiKey) {
      throw new Error('Perplexity API key not configured');
    }

    // Select model based on depth
    const modelMap: Record<string, PerplexityModel> = {
      quick: 'sonar',
      standard: 'sonar-pro',
      deep: 'sonar-reasoning-pro'
    };
    const model = modelMap[options.depth || 'standard'];

    // Build research prompt
    const researchPrompt = this.buildResearchPrompt(options);
    
    const messages: Array<{ role: string; content: string }> = [
      {
        role: 'system',
        content: `You are a research assistant. Provide comprehensive, well-structured analysis with citations. 
Format your response with clear sections, bullet points where appropriate, and cite sources inline.
Be thorough but concise. Include key facts, statistics, and expert opinions when available.`
      },
      { role: 'user', content: researchPrompt }
    ];

    const requestBody: Record<string, unknown> = {
      model,
      messages,
      max_tokens: options.depth === 'deep' ? 8192 : 4096,
      temperature: 0.1,
      return_citations: true,
      return_images: true,
      stream: !!onChunk
    };

    debug('Research request:', { model, topic: options.topic });

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Perplexity API error: ${response.status} - ${error}`);
    }

    // Handle streaming response
    if (onChunk && response.body) {
      return this.handleStreamResponse(response, onChunk);
    }

    // Handle non-streaming response
    const data = await response.json();
    const choice = data.choices?.[0];

    return {
      id: data.id || crypto.randomUUID(),
      content: choice?.message?.content || '',
      citations: this.extractCitations(data.citations || []),
      images: data.images || [],
      model: data.model || model,
      usage: data.usage ? {
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        totalTokens: data.usage.total_tokens
      } : undefined
    };
  }

  /**
   * Handle streaming response
   */
  private async handleStreamResponse(
    response: Response,
    onChunk: (chunk: PerplexityStreamChunk) => void
  ): Promise<PerplexityResult> {
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let fullContent = '';
    let citations: PerplexityCitation[] = [];
    let resultId = crypto.randomUUID();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(line => line.trim().startsWith('data:'));

        for (const line of lines) {
          const data = line.replace('data:', '').trim();
          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta?.content || '';
            
            if (delta) {
              fullContent += delta;
              onChunk({
                id: resultId,
                delta,
                done: false
              });
            }

            if (parsed.citations) {
              citations = this.extractCitations(parsed.citations);
            }

            if (parsed.id) {
              resultId = parsed.id;
            }
          } catch {
            // Skip invalid JSON chunks
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    // Send final chunk
    onChunk({
      id: resultId,
      delta: '',
      citations,
      done: true
    });

    return {
      id: resultId,
      content: fullContent,
      citations,
      model: 'sonar-pro'
    };
  }

  /**
   * Build research prompt from options
   */
  private buildResearchPrompt(options: PerplexityResearchOptions): string {
    let prompt = `Research topic: ${options.topic}\n\n`;

    if (options.context) {
      prompt += `Context: ${options.context}\n\n`;
    }

    prompt += 'Please provide:\n';
    prompt += '1. A comprehensive overview of the topic\n';
    prompt += '2. Key facts and statistics\n';
    prompt += '3. Different perspectives or approaches\n';
    prompt += '4. Recent developments or trends\n';
    prompt += '5. Practical implications or applications\n';

    if (options.followUpQuestions && options.followUpQuestions.length > 0) {
      prompt += '\nAdditionally, please address these specific questions:\n';
      options.followUpQuestions.forEach((q, i) => {
        prompt += `${i + 1}. ${q}\n`;
      });
    }

    return prompt;
  }

  /**
   * Extract citations from API response
   */
  private extractCitations(rawCitations: unknown[]): PerplexityCitation[] {
    if (!Array.isArray(rawCitations)) return [];

    return rawCitations.map((c: unknown) => {
      if (typeof c === 'string') {
        return { url: c };
      }
      if (typeof c === 'object' && c !== null) {
        const citation = c as Record<string, unknown>;
        return {
          url: String(citation.url || ''),
          title: citation.title ? String(citation.title) : undefined,
          snippet: citation.snippet ? String(citation.snippet) : undefined
        };
      }
      return { url: '' };
    }).filter(c => c.url);
  }
}

// Export singleton instance
export const perplexityService = new PerplexityService();
