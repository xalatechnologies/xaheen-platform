/**
 * Provider Health Monitor
 * 
 * Monitors availability of LLM providers (Claude, OpenRouter, Ollama).
 */

import { createLogger } from '../lib/logger.js';

const logger = createLogger('provider-health');

export interface ProviderStatus {
  claude: boolean;
  openrouter: boolean;
  ollama: boolean;
  lastChecked: string;
}

interface ProviderConfig {
  anthropicApiKey?: string;
  openrouterApiKey?: string;
  ollamaBaseUrl: string;
  checkIntervalMs: number;
}

export class ProviderHealthMonitor {
  private status: ProviderStatus = {
    claude: false,
    openrouter: false,
    ollama: false,
    lastChecked: new Date().toISOString(),
  };

  private config: ProviderConfig;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.config = {
      anthropicApiKey: process.env.ANTHROPIC_API_KEY,
      openrouterApiKey: process.env.OPENROUTER_API_KEY,
      ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
      checkIntervalMs: parseInt(process.env.HEALTH_CHECK_INTERVAL || '30000', 10),
    };
  }

  async start(): Promise<void> {
    logger.info('Starting provider health monitor');
    
    // Initial check
    await this.checkAll();
    
    // Periodic checks
    this.intervalId = setInterval(async () => {
      await this.checkAll();
    }, this.config.checkIntervalMs);
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    logger.info('Provider health monitor stopped');
  }

  getStatus(): ProviderStatus {
    return { ...this.status };
  }

  async checkAll(): Promise<void> {
    const [claude, openrouter, ollama] = await Promise.all([
      this.checkClaude(),
      this.checkOpenRouter(),
      this.checkOllama(),
    ]);

    this.status = {
      claude,
      openrouter,
      ollama,
      lastChecked: new Date().toISOString(),
    };

    logger.debug('Health check complete', { status: this.status });
  }

  async checkClaude(): Promise<boolean> {
    if (!this.config.anthropicApiKey) {
      return false;
    }

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.config.anthropicApiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'ping' }],
        }),
        signal: AbortSignal.timeout(5000),
      });

      // 200 or 400 (bad request but API is up) means API is reachable
      return response.status === 200 || response.status === 400;
    } catch (error) {
      logger.debug('Claude health check failed', { error });
      return false;
    }
  }

  async checkOpenRouter(): Promise<boolean> {
    if (!this.config.openrouterApiKey) {
      return false;
    }

    try {
      const response = await fetch('https://openrouter.ai/api/v1/models', {
        headers: {
          'Authorization': `Bearer ${this.config.openrouterApiKey}`,
        },
        signal: AbortSignal.timeout(5000),
      });

      return response.status === 200;
    } catch (error) {
      logger.debug('OpenRouter health check failed', { error });
      return false;
    }
  }

  async checkOllama(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.ollamaBaseUrl}/api/tags`, {
        signal: AbortSignal.timeout(5000),
      });

      return response.status === 200;
    } catch (error) {
      logger.debug('Ollama health check failed', { error });
      return false;
    }
  }

  /**
   * Get the best available provider based on current health status.
   */
  getBestProvider(): 'claude' | 'openrouter' | 'ollama' | null {
    const fallbackOrder = (process.env.PROVIDER_FALLBACK_ORDER || 'claude,openrouter,ollama')
      .split(',')
      .map(p => p.trim()) as Array<'claude' | 'openrouter' | 'ollama'>;

    for (const provider of fallbackOrder) {
      if (this.status[provider]) {
        return provider;
      }
    }

    return null;
  }
}
