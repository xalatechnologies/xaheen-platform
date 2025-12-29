/**
 * Project Setup Wizard
 *
 * A beautiful, seamless onboarding experience for creating/importing projects.
 * Steps:
 * 1. Connect GitHub → Import or Create repository
 * 2. Configure Integrations → Notion, Slack, AI providers
 * 3. Done → Project ready to use
 */

import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent } from '../ui/dialog';
import { cn } from '../../lib/utils';
import { GitHubRepoPicker } from '../github/GitHubRepoPicker';
import { githubService } from '../../../shared/services/github';
import { openaiService } from '../../../shared/services/openai';
import { claudeService } from '../../../shared/services/claude';
import { perplexityService } from '../../../shared/services/perplexity';
import { notionService } from '../../../shared/services/notion';
import { slackService } from '../../../shared/services/slack';

type WizardStep = 'github' | 'integrations' | 'complete';

interface ProjectSetupWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: (projectPath: string, repoName: string) => void;
}

// SVG Icons
const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="w-4 h-4">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/>
  </svg>
);

const NotionIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.934z"/>
  </svg>
);

const SlackIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
    <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z"/>
  </svg>
);

const OpenAIIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
    <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073z"/>
  </svg>
);

interface IntegrationItem {
  id: string;
  name: string;
  description: string;
  Icon: React.FC;
  color: string;
  isConnected: () => boolean;
  connect: () => Promise<{ success: boolean; error?: string }>;
}

const INTEGRATIONS: IntegrationItem[] = [
  {
    id: 'notion',
    name: 'Notion',
    description: 'Sync documentation & notes',
    Icon: NotionIcon,
    color: '#000000',
    isConnected: () => notionService.isConnected,
    connect: () => notionService.checkOAuthAvailable().then(hasOAuth => 
      hasOAuth ? notionService.connectWithOAuth() : Promise.resolve({ success: false, error: 'Enter API key in Settings' })
    ),
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'Get notifications & updates',
    Icon: SlackIcon,
    color: '#4a154b',
    isConnected: () => slackService.isConnected,
    connect: () => slackService.checkOAuthAvailable().then(hasOAuth =>
      hasOAuth ? slackService.connectWithOAuth() : Promise.resolve({ success: false, error: 'Enter bot token in Settings' })
    ),
  },
  {
    id: 'openai',
    name: 'OpenAI',
    description: 'GPT-4 for AI assistance',
    Icon: OpenAIIcon,
    color: '#10a37f',
    isConnected: () => openaiService.isConnected,
    connect: async () => ({ success: false, error: 'Enter API key in Settings' }),
  },
];

export function ProjectSetupWizard({ open, onOpenChange, onComplete }: ProjectSetupWizardProps) {
  const [step, setStep] = useState<WizardStep>('github');
  const [projectPath, setProjectPath] = useState('');
  const [repoName, setRepoName] = useState('');
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [, forceUpdate] = useState({});

  // Reset when opened
  useEffect(() => {
    if (open) {
      setStep('github');
      setProjectPath('');
      setRepoName('');
    }
  }, [open]);

  const handleGitHubImport = (result: { project_path: string; repo_name: string }) => {
    setProjectPath(result.project_path);
    setRepoName(result.repo_name);
    setStep('integrations');
  };

  const handleConnectIntegration = async (integration: IntegrationItem) => {
    setConnectingId(integration.id);
    await integration.connect();
    forceUpdate({});
    setConnectingId(null);
  };

  const handleComplete = () => {
    setStep('complete');
    setTimeout(() => {
      onComplete(projectPath, repoName);
      onOpenChange(false);
    }, 1500);
  };

  const handleSkipIntegrations = () => {
    handleComplete();
  };

  // Step indicator
  const steps = [
    { id: 'github', label: 'Import Project', number: 1 },
    { id: 'integrations', label: 'Integrations', number: 2 },
    { id: 'complete', label: 'Ready', number: 3 },
  ];

  const currentStepIndex = steps.findIndex(s => s.id === step);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl p-0 overflow-hidden">
        {/* Header with Step Indicator */}
        <div className="wizard-header">
          <div className="step-indicator">
            {steps.map((s, idx) => (
              <React.Fragment key={s.id}>
                <div className={cn(
                  "step-dot",
                  idx < currentStepIndex && "completed",
                  idx === currentStepIndex && "active"
                )}>
                  {idx < currentStepIndex ? <CheckIcon /> : s.number}
                </div>
                {idx < steps.length - 1 && (
                  <div className={cn(
                    "step-line",
                    idx < currentStepIndex && "completed"
                  )} />
                )}
              </React.Fragment>
            ))}
          </div>
          <div className="step-labels">
            {steps.map((s, idx) => (
              <span key={s.id} className={cn(
                "step-label",
                idx === currentStepIndex && "active"
              )}>
                {s.label}
              </span>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="wizard-content">
          {step === 'github' && (
            <div className="step-github">
              <div className="step-header">
                <GitHubIcon />
                <h2>Import from GitHub</h2>
                <p>Connect your GitHub account to import or create a repository</p>
              </div>
              <div className="github-picker-container">
                <GitHubRepoPicker
                  onImport={handleGitHubImport}
                  onCancel={() => onOpenChange(false)}
                />
              </div>
            </div>
          )}

          {step === 'integrations' && (
            <div className="step-integrations">
              <div className="step-header">
                <h2>Connect Your Tools</h2>
                <p>Enhance your workflow with these optional integrations</p>
              </div>

              <div className="project-badge">
                <GitHubIcon />
                <span>{repoName}</span>
                <span className="badge-imported">Imported</span>
              </div>

              <div className="integrations-list">
                {INTEGRATIONS.map((integration) => {
                  const isConnected = integration.isConnected();
                  const isConnecting = connectingId === integration.id;
                  const Icon = integration.Icon;

                  return (
                    <div key={integration.id} className={cn(
                      "integration-row",
                      isConnected && "connected"
                    )}>
                      <div className="integration-icon" style={{ color: integration.color }}>
                        <Icon />
                      </div>
                      <div className="integration-info">
                        <h4>{integration.name}</h4>
                        <p>{integration.description}</p>
                      </div>
                      <button
                        className={cn(
                          "integration-btn",
                          isConnected && "connected"
                        )}
                        onClick={() => !isConnected && handleConnectIntegration(integration)}
                        disabled={isConnecting || isConnected}
                      >
                        {isConnected ? (
                          <>
                            <CheckIcon />
                            Connected
                          </>
                        ) : isConnecting ? (
                          <span className="spinner" />
                        ) : (
                          'Connect'
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="step-actions">
                <button className="btn-skip" onClick={handleSkipIntegrations}>
                  Skip for now
                </button>
                <button className="btn-continue" onClick={handleComplete}>
                  Continue →
                </button>
              </div>
            </div>
          )}

          {step === 'complete' && (
            <div className="step-complete">
              <div className="success-animation">
                <div className="success-circle">
                  <CheckIcon />
                </div>
              </div>
              <h2>You're all set!</h2>
              <p>Opening <strong>{repoName}</strong>...</p>
            </div>
          )}
        </div>

        <style>{wizardStyles}</style>
      </DialogContent>
    </Dialog>
  );
}

const wizardStyles = `
  .wizard-header {
    padding: 24px 32px 16px;
    border-bottom: 1px solid #222;
    background: linear-gradient(180deg, #141414 0%, #0a0a0a 100%);
  }

  .step-indicator {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0;
  }

  .step-dot {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: #222;
    border: 2px solid #333;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 600;
    color: #666;
    transition: all 0.3s ease;
  }

  .step-dot.active {
    background: #22c55e;
    border-color: #22c55e;
    color: #000;
  }

  .step-dot.completed {
    background: #22c55e;
    border-color: #22c55e;
    color: #000;
  }

  .step-line {
    width: 80px;
    height: 2px;
    background: #333;
    transition: background 0.3s ease;
  }

  .step-line.completed {
    background: #22c55e;
  }

  .step-labels {
    display: flex;
    justify-content: space-between;
    margin-top: 12px;
    padding: 0 8px;
  }

  .step-label {
    font-size: 12px;
    color: #555;
    transition: color 0.2s;
  }

  .step-label.active {
    color: #fff;
    font-weight: 500;
  }

  .wizard-content {
    padding: 24px 32px 32px;
    min-height: 400px;
  }

  .step-header {
    text-align: center;
    margin-bottom: 24px;
  }

  .step-header svg {
    width: 40px;
    height: 40px;
    margin-bottom: 12px;
    color: #22c55e;
  }

  .step-header h2 {
    font-size: 1.5rem;
    font-weight: 600;
    margin: 0 0 8px;
  }

  .step-header p {
    color: #888;
    margin: 0;
  }

  .github-picker-container {
    margin-top: 16px;
  }

  .project-badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 16px;
    background: #1a1a1a;
    border: 1px solid #333;
    border-radius: 8px;
    margin-bottom: 24px;
  }

  .project-badge svg {
    width: 16px;
    height: 16px;
  }

  .project-badge span {
    font-size: 14px;
    font-weight: 500;
  }

  .badge-imported {
    font-size: 11px !important;
    font-weight: 500 !important;
    color: #22c55e !important;
    background: rgba(34, 197, 94, 0.1);
    padding: 2px 8px;
    border-radius: 4px;
  }

  .integrations-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-bottom: 24px;
  }

  .integration-row {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 16px;
    background: #141414;
    border: 1px solid #262626;
    border-radius: 10px;
    transition: all 0.2s;
  }

  .integration-row:hover {
    border-color: #333;
  }

  .integration-row.connected {
    border-color: rgba(34, 197, 94, 0.3);
    background: linear-gradient(135deg, rgba(34, 197, 94, 0.05) 0%, transparent 50%);
  }

  .integration-icon {
    width: 36px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .integration-info {
    flex: 1;
  }

  .integration-info h4 {
    font-size: 14px;
    font-weight: 600;
    margin: 0 0 2px;
  }

  .integration-info p {
    font-size: 12px;
    color: #666;
    margin: 0;
  }

  .integration-btn {
    padding: 8px 16px;
    background: #333;
    border: none;
    border-radius: 6px;
    color: #fff;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 100px;
    justify-content: center;
  }

  .integration-btn:hover:not(:disabled) {
    background: #444;
  }

  .integration-btn.connected {
    background: rgba(34, 197, 94, 0.15);
    color: #22c55e;
    cursor: default;
  }

  .integration-btn .spinner {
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

  .step-actions {
    display: flex;
    justify-content: space-between;
    padding-top: 16px;
    border-top: 1px solid #222;
  }

  .btn-skip {
    padding: 10px 20px;
    background: transparent;
    border: 1px solid #333;
    border-radius: 8px;
    color: #888;
    font-size: 14px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-skip:hover {
    color: #fff;
    border-color: #444;
  }

  .btn-continue {
    padding: 10px 24px;
    background: #22c55e;
    border: none;
    border-radius: 8px;
    color: #000;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-continue:hover {
    background: #16a34a;
  }

  .step-complete {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 300px;
    text-align: center;
  }

  .success-animation {
    margin-bottom: 24px;
  }

  .success-circle {
    width: 80px;
    height: 80px;
    background: #22c55e;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    animation: scaleIn 0.4s ease-out;
  }

  .success-circle svg {
    width: 40px;
    height: 40px;
    color: #000;
  }

  @keyframes scaleIn {
    from { transform: scale(0); }
    to { transform: scale(1); }
  }

  .step-complete h2 {
    font-size: 1.5rem;
    margin: 0 0 8px;
  }

  .step-complete p {
    color: #888;
    margin: 0;
  }
`;

export default ProjectSetupWizard;
