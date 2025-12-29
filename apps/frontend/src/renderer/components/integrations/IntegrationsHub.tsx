/**
 * XAHEEN Integrations Hub
 *
 * Beautiful, seamless UI for managing all integrations.
 * OAuth-first flow with API key fallback.
 * Uses high-quality SVG brand icons.
 */

import React, { useState, useEffect } from 'react';
import { githubService } from '../../../shared/services/github';
import { openaiService } from '../../../shared/services/openai';
import { claudeService } from '../../../shared/services/claude';
import { perplexityService } from '../../../shared/services/perplexity';
import { notionService } from '../../../shared/services/notion';
import { slackService } from '../../../shared/services/slack';

// SVG Brand Icons
const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="icon-svg">
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/>
  </svg>
);

const OpenAIIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="icon-svg">
    <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z"/>
  </svg>
);

const ClaudeIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="icon-svg">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
  </svg>
);

const PerplexityIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="icon-svg">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
    <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.5"/>
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth="1.5" fill="none"/>
  </svg>
);

const NotionIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="icon-svg">
    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.934zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952l1.449.327s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.14c-.093-.514.28-.887.747-.933zM2.24 1.688l13.262-.9c1.634-.14 2.055-.046 3.083.7l4.25 2.987c.7.513.933.653.933 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.828c0-.84.374-1.54 1.494-1.633z"/>
  </svg>
);

const SlackIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="icon-svg">
    <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zm0 1.271a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zm10.122 2.521a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zm-1.268 0a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zm-2.523 10.122a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zm0-1.268a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"/>
  </svg>
);

interface Integration {
  id: string;
  name: string;
  Icon: React.FC;
  color: string;
  description: string;
  docsUrl: string;
  keyPlaceholder: string;
  hasOAuth: boolean;
  service: {
    isConnected: boolean;
    connect: (key: string) => Promise<{ success: boolean; error?: string }>;
    disconnect: () => void;
    checkOAuthAvailable?: () => Promise<boolean>;
    connectWithOAuth?: () => Promise<{ success: boolean; error?: string }>;
  };
}

const INTEGRATIONS: Integration[] = [
  {
    id: 'github',
    name: 'GitHub',
    Icon: GitHubIcon,
    color: '#238636',
    description: 'Connect repositories, manage code, create issues',
    docsUrl: 'https://github.com/settings/tokens',
    keyPlaceholder: 'ghp_xxxxxxxxxxxxxxxxxxxx',
    hasOAuth: true,
    service: {
      get isConnected() { return githubService.isConnected; },
      connect: (key) => githubService.connectWithToken(key),
      disconnect: () => githubService.disconnect(),
      checkOAuthAvailable: () => githubService.checkOAuthAvailable(),
      connectWithOAuth: () => githubService.authenticateWithOAuth(),
    },
  },
  {
    id: 'openai',
    name: 'OpenAI',
    Icon: OpenAIIcon,
    color: '#10a37f',
    description: 'GPT-4, DALL·E, Whisper, and Embeddings',
    docsUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxx',
    hasOAuth: false,
    service: {
      get isConnected() { return openaiService.isConnected; },
      connect: (key) => openaiService.connect(key),
      disconnect: () => openaiService.disconnect(),
    },
  },
  {
    id: 'claude',
    name: 'Anthropic Claude',
    Icon: ClaudeIcon,
    color: '#d97706',
    description: 'Claude models for analysis and coding',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    keyPlaceholder: 'sk-ant-xxxxxxxxxxxxxxxxxxxx',
    hasOAuth: false,
    service: {
      get isConnected() { return claudeService.isConnected; },
      connect: (key) => claudeService.connect(key),
      disconnect: () => claudeService.disconnect(),
    },
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    Icon: PerplexityIcon,
    color: '#6366f1',
    description: 'AI-powered search with citations',
    docsUrl: 'https://www.perplexity.ai/settings/api',
    keyPlaceholder: 'pplx-xxxxxxxxxxxxxxxxxxxx',
    hasOAuth: false,
    service: {
      get isConnected() { return perplexityService.isConnected; },
      connect: (key) => perplexityService.connect(key),
      disconnect: () => perplexityService.disconnect(),
    },
  },
  {
    id: 'notion',
    name: 'Notion',
    Icon: NotionIcon,
    color: '#000000',
    description: 'Access pages, databases, and docs',
    docsUrl: 'https://www.notion.so/my-integrations',
    keyPlaceholder: 'secret_xxxxxxxxxxxxxxxxxxxx',
    hasOAuth: true,
    service: {
      get isConnected() { return notionService.isConnected; },
      connect: (key) => notionService.connect(key),
      disconnect: () => notionService.disconnect(),
      checkOAuthAvailable: () => notionService.checkOAuthAvailable(),
      connectWithOAuth: () => notionService.connectWithOAuth(),
    },
  },
  {
    id: 'slack',
    name: 'Slack',
    Icon: SlackIcon,
    color: '#4a154b',
    description: 'Send messages, manage channels',
    docsUrl: 'https://api.slack.com/apps',
    keyPlaceholder: 'xoxb-xxxxxxxxxxxxxxxxxxxx',
    hasOAuth: true,
    service: {
      get isConnected() { return slackService.isConnected; },
      connect: (key) => slackService.connect(key),
      disconnect: () => slackService.disconnect(),
      checkOAuthAvailable: () => slackService.checkOAuthAvailable(),
      connectWithOAuth: () => slackService.connectWithOAuth(),
    },
  },
];

export function IntegrationsHub() {
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [showKeyInput, setShowKeyInput] = useState<string | null>(null);
  const [keyInputs, setKeyInputs] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [oauthAvailable, setOauthAvailable] = useState<Record<string, boolean>>({});
  const [, forceUpdate] = useState({});

  useEffect(() => {
    // Check OAuth availability for each integration
    INTEGRATIONS.forEach(async (integration) => {
      if (integration.service.checkOAuthAvailable) {
        const available = await integration.service.checkOAuthAvailable();
        setOauthAvailable((prev) => ({ ...prev, [integration.id]: available }));
      }
    });
  }, []);

  // Primary connect action - tries OAuth first, shows key input for API-key-only services
  const handleConnect = async (integration: Integration) => {
    setConnectingId(integration.id);
    setErrors((prev) => ({ ...prev, [integration.id]: '' }));

    // If OAuth is available, try it first
    if (integration.hasOAuth && oauthAvailable[integration.id] && integration.service.connectWithOAuth) {
      const result = await integration.service.connectWithOAuth();
      if (result.success) {
        forceUpdate({});
        setConnectingId(null);
        return;
      }
      // OAuth failed, fall back to showing key input
      setErrors((prev) => ({ ...prev, [integration.id]: result.error || '' }));
    }
    
    // Show API key input
    setShowKeyInput(integration.id);
    setConnectingId(null);
  };

  const handleKeyConnect = async (integration: Integration) => {
    const key = keyInputs[integration.id]?.trim();
    if (!key) {
      setErrors((prev) => ({ ...prev, [integration.id]: 'Please enter an API key' }));
      return;
    }

    setConnectingId(integration.id);
    setErrors((prev) => ({ ...prev, [integration.id]: '' }));

    const result = await integration.service.connect(key);
    
    if (result.success) {
      setKeyInputs((prev) => ({ ...prev, [integration.id]: '' }));
      setShowKeyInput(null);
      forceUpdate({});
    } else {
      setErrors((prev) => ({ ...prev, [integration.id]: result.error || 'Connection failed' }));
    }
    
    setConnectingId(null);
  };

  const handleDisconnect = (integration: Integration) => {
    integration.service.disconnect();
    forceUpdate({});
  };

  return (
    <div className="integrations-hub">
      <div className="integrations-grid">
        {INTEGRATIONS.map((integration) => {
          const isConnected = integration.service.isConnected;
          const isConnecting = connectingId === integration.id;
          const showKey = showKeyInput === integration.id;
          const error = errors[integration.id];
          const Icon = integration.Icon;

          return (
            <div
              key={integration.id}
              className={`integration-card ${isConnected ? 'connected' : ''}`}
            >
              <div className="card-main">
                <div className="card-icon" style={{ color: integration.color }}>
                  <Icon />
                </div>
                <div className="card-info">
                  <h3>{integration.name}</h3>
                  <p>{integration.description}</p>
                </div>
                <div className="card-action">
                  {isConnected ? (
                    <div className="connected-actions">
                      <span className="status-badge">
                        <span className="status-dot" />
                        Connected
                      </span>
                      <button 
                        className="btn-disconnect"
                        onClick={() => handleDisconnect(integration)}
                      >
                        Disconnect
                      </button>
                    </div>
                  ) : (
                    <button 
                      className="btn-connect"
                      onClick={() => handleConnect(integration)}
                      disabled={isConnecting}
                      style={{ '--accent': integration.color } as React.CSSProperties}
                    >
                      {isConnecting ? (
                        <span className="spinner" />
                      ) : (
                        'Connect'
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* API Key Input (shown when OAuth unavailable or failed) */}
              {showKey && !isConnected && (
                <div className="key-input-section">
                  {error && <div className="error-msg">{error}</div>}
                  <div className="key-input-row">
                    <input
                      type="password"
                      placeholder={integration.keyPlaceholder}
                      value={keyInputs[integration.id] || ''}
                      onChange={(e) => setKeyInputs((prev) => ({ ...prev, [integration.id]: e.target.value }))}
                      onKeyDown={(e) => e.key === 'Enter' && handleKeyConnect(integration)}
                      autoFocus
                    />
                    <button
                      className="btn-submit"
                      onClick={() => handleKeyConnect(integration)}
                      disabled={isConnecting}
                      style={{ background: integration.color }}
                    >
                      {isConnecting ? '...' : '→'}
                    </button>
                  </div>
                  <div className="key-help">
                    <a href={integration.docsUrl} target="_blank" rel="noopener noreferrer">
                      Get API key →
                    </a>
                    <button className="btn-cancel" onClick={() => setShowKeyInput(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Error display for connected state */}
              {error && isConnected && (
                <div className="error-msg">{error}</div>
              )}
            </div>
          );
        })}
      </div>

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .integrations-hub {
    width: 100%;
  }

  .integrations-grid {
    display: grid;
    gap: 12px;
  }

  .integration-card {
    background: var(--bg-card, #141414);
    border: 1px solid var(--border, #262626);
    border-radius: 12px;
    overflow: hidden;
    transition: all 0.2s ease;
  }

  .integration-card:hover {
    border-color: #383838;
  }

  .integration-card.connected {
    border-color: rgba(34, 197, 94, 0.3);
    background: linear-gradient(135deg, rgba(34, 197, 94, 0.03) 0%, transparent 50%);
  }

  .card-main {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 16px;
  }

  .card-icon {
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .icon-svg {
    width: 28px;
    height: 28px;
  }

  .card-info {
    flex: 1;
    min-width: 0;
  }

  .card-info h3 {
    font-size: 0.9375rem;
    font-weight: 600;
    margin: 0 0 2px;
    color: #fff;
  }

  .card-info p {
    font-size: 0.8125rem;
    color: #888;
    margin: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .card-action {
    flex-shrink: 0;
  }

  .btn-connect {
    padding: 8px 20px;
    background: var(--accent, #333);
    border: none;
    border-radius: 8px;
    color: #fff;
    font-size: 0.875rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
    min-width: 90px;
  }

  .btn-connect:hover:not(:disabled) {
    filter: brightness(1.1);
    transform: translateY(-1px);
  }

  .btn-connect:disabled {
    opacity: 0.7;
    cursor: wait;
  }

  .spinner {
    display: inline-block;
    width: 14px;
    height: 14px;
    border: 2px solid rgba(255,255,255,0.3);
    border-top-color: #fff;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .connected-actions {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .status-badge {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.8125rem;
    color: #22c55e;
    font-weight: 500;
  }

  .status-dot {
    width: 8px;
    height: 8px;
    background: #22c55e;
    border-radius: 50%;
    animation: pulse 2s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.6; transform: scale(0.9); }
  }

  .btn-disconnect {
    padding: 6px 12px;
    background: transparent;
    border: 1px solid #333;
    border-radius: 6px;
    color: #888;
    font-size: 0.75rem;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-disconnect:hover {
    color: #ef4444;
    border-color: #ef4444;
    background: rgba(239, 68, 68, 0.1);
  }

  .key-input-section {
    padding: 0 16px 16px;
    animation: slideDown 0.2s ease-out;
  }

  @keyframes slideDown {
    from { opacity: 0; transform: translateY(-8px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .key-input-row {
    display: flex;
    gap: 8px;
  }

  .key-input-row input {
    flex: 1;
    padding: 10px 12px;
    background: #0a0a0a;
    border: 1px solid #333;
    border-radius: 8px;
    color: #fff;
    font-size: 0.875rem;
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
  }

  .key-input-row input:focus {
    outline: none;
    border-color: #555;
  }

  .btn-submit {
    width: 44px;
    border: none;
    border-radius: 8px;
    color: #fff;
    font-size: 1.125rem;
    font-weight: bold;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-submit:hover:not(:disabled) {
    filter: brightness(1.1);
  }

  .key-help {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 8px;
  }

  .key-help a {
    font-size: 0.75rem;
    color: #666;
    text-decoration: none;
    transition: color 0.2s;
  }

  .key-help a:hover {
    color: #888;
  }

  .btn-cancel {
    background: none;
    border: none;
    font-size: 0.75rem;
    color: #666;
    cursor: pointer;
    transition: color 0.2s;
  }

  .btn-cancel:hover {
    color: #888;
  }

  .error-msg {
    padding: 8px 10px;
    background: rgba(239, 68, 68, 0.1);
    border: 1px solid rgba(239, 68, 68, 0.2);
    border-radius: 6px;
    color: #ef4444;
    font-size: 0.8125rem;
    margin-bottom: 10px;
  }
`;

export default IntegrationsHub;
