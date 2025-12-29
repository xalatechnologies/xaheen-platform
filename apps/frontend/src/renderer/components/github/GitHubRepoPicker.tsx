/**
 * GitHub Repository Picker
 *
 * Allows users to:
 * 1. Connect via Personal Access Token (opens GitHub in new tab)
 * 2. Browse and select from their repositories
 * 3. Create new repositories
 * 4. Import selected repo to XAHEEN
 */

import React, { useState, useEffect } from 'react';
import { githubService, type GitHubRepo } from '../../../shared/services/github';

// SVG Icons
const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="gh-icon">
    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/>
  </svg>
);

const LockIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="lock-icon">
    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
  </svg>
);

const BranchIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="branch-icon">
    <path d="M6 3a3 3 0 100 6 3 3 0 000-6zM3 6a3 3 0 106 0 3 3 0 00-6 0zm3 9a3 3 0 100 6 3 3 0 000-6zm-3 3a3 3 0 106 0 3 3 0 00-6 0zm12-9a3 3 0 100 6 3 3 0 000-6zm-3 3a3 3 0 106 0 3 3 0 00-6 0zM6 9v6m9-3H9"/>
  </svg>
);

const ExternalLinkIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="ext-icon">
    <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3"/>
  </svg>
);

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="search-icon">
    <circle cx="11" cy="11" r="8"/>
    <path d="M21 21l-4.35-4.35"/>
  </svg>
);

const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="check-icon">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const SpinnerIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="spinner-icon">
    <circle cx="12" cy="12" r="10" strokeOpacity="0.25"/>
    <path d="M12 2a10 10 0 0110 10" strokeLinecap="round"/>
  </svg>
);

interface GitHubRepoPickerProps {
  onImport: (result: { project_path: string; repo_name: string }) => void;
  onCancel?: () => void;
}

export function GitHubRepoPicker({ onImport, onCancel }: GitHubRepoPickerProps) {
  const [isConnected, setIsConnected] = useState(githubService.isConnected);
  const [tokenInput, setTokenInput] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedRepo, setSelectedRepo] = useState<GitHubRepo | null>(null);
  const [importing, setImporting] = useState(false);
  const [mode, setMode] = useState<'select' | 'create'>('select');
  const [showTokenInput, setShowTokenInput] = useState(false);
  
  // Create new repo form
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoDesc, setNewRepoDesc] = useState('');
  const [newRepoPrivate, setNewRepoPrivate] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (isConnected) {
      loadRepos();
    }
  }, [isConnected]);

  const handleOpenGitHubTokenPage = () => {
    window.open('https://github.com/settings/tokens/new?scopes=repo&description=XAHEEN%20Integration', '_blank');
    setShowTokenInput(true);
  };

  const handleConnectWithToken = async () => {
    if (!tokenInput.trim()) {
      setError('Please enter your token');
      return;
    }
    
    setIsConnecting(true);
    setError(null);
    try {
      const result = await githubService.connectWithToken(tokenInput.trim());
      if (result.success) {
        setIsConnected(true);
        setTokenInput('');
        setShowTokenInput(false);
      } else {
        setError(result.error || 'Invalid token');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setIsConnecting(false);
    }
  };

  const loadRepos = async () => {
    setLoading(true);
    setError(null);
    try {
      const repoList = await githubService.listRepos();
      setRepos(repoList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load repositories');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!selectedRepo) return;
    
    setImporting(true);
    setError(null);
    try {
      const result = await githubService.importRepo(selectedRepo.full_name);
      onImport({
        project_path: result.project_path,
        repo_name: result.repo_name,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleCreateRepo = async () => {
    if (!newRepoName.trim()) return;
    
    setCreating(true);
    setError(null);
    try {
      const result = await githubService.createRepo(newRepoName.trim(), {
        description: newRepoDesc || undefined,
        private: newRepoPrivate,
      });
      
      if (result.project_path) {
        onImport({
          project_path: result.project_path,
          repo_name: result.repo_full_name.split('/')[1],
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create repository');
    } finally {
      setCreating(false);
    }
  };

  const handleDisconnect = () => {
    githubService.disconnect();
    setIsConnected(false);
    setRepos([]);
  };

  const filteredRepos = repos.filter(repo =>
    repo.name.toLowerCase().includes(search.toLowerCase()) ||
    repo.description?.toLowerCase().includes(search.toLowerCase())
  );

  // Not connected - show connect screen
  if (!isConnected) {
    return (
      <div className="github-connect">
        <div className="connect-header">
          <div className="connect-icon-wrap">
            <GitHubIcon />
          </div>
          <h3>Connect to GitHub</h3>
          <p>Link your GitHub account to import or create repositories</p>
        </div>
        
        {error && <div className="error-message">{error}</div>}

        {!showTokenInput ? (
          <div className="connect-actions">
            <button
              className="btn-github"
              onClick={handleOpenGitHubTokenPage}
            >
              <GitHubIcon />
              Connect with GitHub
              <ExternalLinkIcon />
            </button>
            <p className="connect-hint">
              Opens GitHub to create an access token
            </p>
          </div>
        ) : (
          <div className="token-input-section">
            <p className="token-instructions">
              <CheckIcon /> Token page opened in new tab
              <br />
              <span className="muted">Create a token with <code>repo</code> scope, then paste it below:</span>
            </p>
            <div className="token-input-row">
              <input
                type="password"
                placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleConnectWithToken()}
                autoFocus
              />
              <button
                className="btn-connect"
                onClick={handleConnectWithToken}
                disabled={isConnecting || !tokenInput.trim()}
              >
                {isConnecting ? <SpinnerIcon /> : 'Connect'}
              </button>
            </div>
            <button
              className="btn-link"
              onClick={() => setShowTokenInput(false)}
            >
              ← Back
            </button>
          </div>
        )}

        {onCancel && (
          <button className="btn-cancel" onClick={onCancel}>
            Cancel
          </button>
        )}

        <style>{connectStyles}</style>
      </div>
    );
  }

  // Connected - show repo picker
  return (
    <div className="github-repo-picker">
      {/* Header with tabs */}
      <div className="picker-header">
        <div className="picker-tabs">
          <button
            className={`tab ${mode === 'select' ? 'active' : ''}`}
            onClick={() => setMode('select')}
          >
            Import Existing
          </button>
          <button
            className={`tab ${mode === 'create' ? 'active' : ''}`}
            onClick={() => setMode('create')}
          >
            Create New
          </button>
        </div>
        <div className="user-info">
          <GitHubIcon />
          <span className="username">@{githubService.currentUser?.login}</span>
          <button className="btn-ghost" onClick={handleDisconnect}>
            Disconnect
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {mode === 'select' ? (
        <>
          {/* Search */}
          <div className="search-box">
            <SearchIcon />
            <input
              type="text"
              placeholder="Search repositories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Repo list */}
          <div className="repo-list">
            {loading ? (
              <div className="loading">
                <SpinnerIcon />
                Loading repositories...
              </div>
            ) : filteredRepos.length === 0 ? (
              <div className="empty">No repositories found</div>
            ) : (
              filteredRepos.slice(0, 10).map((repo) => (
                <div
                  key={repo.id}
                  className={`repo-item ${selectedRepo?.id === repo.id ? 'selected' : ''}`}
                  onClick={() => setSelectedRepo(repo)}
                >
                  <div className="repo-info">
                    <div className="repo-name">
                      {repo.private && <LockIcon />}
                      {repo.name}
                    </div>
                    <div className="repo-full-name">{repo.full_name}</div>
                    {repo.description && (
                      <div className="repo-description">{repo.description}</div>
                    )}
                  </div>
                  <div className="repo-meta">
                    <span className="branch">
                      <BranchIcon />
                      {repo.default_branch}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Actions */}
          <div className="picker-actions">
            {onCancel && (
              <button className="btn-secondary" onClick={onCancel}>
                Cancel
              </button>
            )}
            <button
              className="btn-primary"
              onClick={handleImport}
              disabled={!selectedRepo || importing}
            >
              {importing ? (
                <>
                  <SpinnerIcon />
                  Importing...
                </>
              ) : (
                'Import Repository'
              )}
            </button>
          </div>
        </>
      ) : (
        /* Create new repo form */
        <div className="create-repo-form">
          <div className="form-group">
            <label>Repository name</label>
            <input
              type="text"
              placeholder="my-new-project"
              value={newRepoName}
              onChange={(e) => setNewRepoName(e.target.value)}
            />
          </div>
          
          <div className="form-group">
            <label>Description (optional)</label>
            <input
              type="text"
              placeholder="A brief description"
              value={newRepoDesc}
              onChange={(e) => setNewRepoDesc(e.target.value)}
            />
          </div>
          
          <div className="form-group checkbox">
            <label>
              <input
                type="checkbox"
                checked={newRepoPrivate}
                onChange={(e) => setNewRepoPrivate(e.target.checked)}
              />
              <LockIcon />
              Private repository
            </label>
          </div>

          {/* Actions */}
          <div className="picker-actions">
            {onCancel && (
              <button className="btn-secondary" onClick={onCancel}>
                Cancel
              </button>
            )}
            <button
              className="btn-primary"
              onClick={handleCreateRepo}
              disabled={!newRepoName.trim() || creating}
            >
              {creating ? (
                <>
                  <SpinnerIcon />
                  Creating...
                </>
              ) : (
                'Create & Import'
              )}
            </button>
          </div>
        </div>
      )}

      <style>{pickerStyles}</style>
    </div>
  );
}

const connectStyles = `
  .github-connect {
    padding: 48px 32px;
    text-align: center;
  }
  
  .connect-header {
    margin-bottom: 32px;
  }
  
  .connect-icon-wrap {
    width: 64px;
    height: 64px;
    margin: 0 auto 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #2d333b 0%, #1a1a1a 100%);
    border-radius: 16px;
  }
  
  .connect-icon-wrap .gh-icon {
    width: 32px;
    height: 32px;
  }
  
  .connect-header h3 {
    margin: 0 0 8px;
    font-size: 1.5rem;
    font-weight: 600;
  }
  
  .connect-header p {
    color: hsl(var(--muted-foreground));
    margin: 0;
    font-size: 15px;
  }
  
  .connect-actions {
    margin-bottom: 24px;
  }
  
  .btn-github {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    padding: 14px 28px;
    background: #238636;
    color: hsl(var(--foreground));
    border: none;
    border-radius: 8px;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }
  
  .btn-github svg {
    width: 20px;
    height: 20px;
  }
  
  .btn-github .ext-icon {
    width: 16px;
    height: 16px;
    opacity: 0.7;
  }
  
  .btn-github:hover {
    background: #2ea043;
    transform: translateY(-1px);
  }
  
  .connect-hint {
    color: hsl(var(--muted-foreground));
    font-size: 13px;
    margin-top: 12px;
  }
  
  .token-input-section {
    max-width: 400px;
    margin: 0 auto;
    text-align: left;
  }
  
  .token-instructions {
    font-size: 14px;
    color: hsl(var(--foreground));
    margin-bottom: 16px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  
  .token-instructions .check-icon {
    width: 16px;
    height: 16px;
    color: #22c55e;
    display: inline;
    vertical-align: middle;
    margin-right: 6px;
  }
  
  .token-instructions .muted {
    color: hsl(var(--muted-foreground));
    margin-left: 22px;
  }
  
  .token-instructions code {
    background: hsl(var(--border));
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 13px;
  }
  
  .token-input-row {
    display: flex;
    gap: 8px;
    margin-bottom: 12px;
  }
  
  .token-input-row input {
    flex: 1;
    padding: 12px 14px;
    background: hsl(var(--muted));
    border: 1px solid hsl(var(--border));
    border-radius: 8px;
    color: hsl(var(--foreground));
    font-size: 14px;
    font-family: 'JetBrains Mono', monospace;
  }
  
  .token-input-row input:focus {
    outline: none;
    border-color: #555;
  }
  
  .btn-connect {
    padding: 12px 24px;
    background: #238636;
    color: hsl(var(--foreground));
    border: none;
    border-radius: 8px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  
  .btn-connect:hover:not(:disabled) {
    background: #2ea043;
  }
  
  .btn-connect:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  
  .btn-connect .spinner-icon {
    width: 18px;
    height: 18px;
    animation: spin 1s linear infinite;
  }
  
  .btn-link {
    background: none;
    border: none;
    color: hsl(var(--muted-foreground));
    font-size: 14px;
    cursor: pointer;
    padding: 0;
  }
  
  .btn-link:hover {
    color: hsl(var(--foreground));
  }
  
  .btn-cancel {
    margin-top: 24px;
    background: none;
    border: 1px solid hsl(var(--border));
    color: hsl(var(--muted-foreground));
    padding: 10px 20px;
    border-radius: 6px;
    cursor: pointer;
    transition: all 0.2s;
  }
  
  .btn-cancel:hover {
    color: hsl(var(--foreground));
    border-color: #555;
  }
  
  .error-message {
    padding: 12px 16px;
    background: #3f1d1d;
    color: #ef4444;
    border-radius: 8px;
    margin-bottom: 16px;
    font-size: 14px;
    text-align: left;
  }
  
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
`;

const pickerStyles = `
  .github-repo-picker {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 400px;
  }
  
  .picker-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid hsl(var(--border));
  }
  
  .picker-tabs {
    display: flex;
    gap: 8px;
  }
  
  .tab {
    padding: 8px 16px;
    background: transparent;
    border: 1px solid hsl(var(--border));
    border-radius: 6px;
    color: hsl(var(--muted-foreground));
    cursor: pointer;
    transition: all 0.2s;
  }
  
  .tab:hover {
    color: hsl(var(--foreground));
    border-color: hsl(var(--muted-foreground));
  }
  
  .tab.active {
    background: hsl(var(--border));
    color: hsl(var(--foreground));
    border-color: #555;
  }
  
  .user-info {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  
  .user-info .gh-icon {
    width: 18px;
    height: 18px;
    color: hsl(var(--muted-foreground));
  }
  
  .username {
    font-size: 13px;
    color: hsl(var(--muted-foreground));
  }
  
  .search-box {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 16px;
    border-bottom: 1px solid hsl(var(--border));
  }
  
  .search-box .search-icon {
    width: 18px;
    height: 18px;
    color: hsl(var(--muted-foreground));
  }
  
  .search-box input {
    flex: 1;
    padding: 10px 0;
    background: transparent;
    border: none;
    color: hsl(var(--foreground));
    font-size: 14px;
  }
  
  .search-box input:focus {
    outline: none;
  }
  
  .repo-list {
    max-height: 280px;
    overflow-y: auto;
    padding: 8px;
  }
  
  .repo-item {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 12px 16px;
    border: 1px solid transparent;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.2s;
  }
  
  .repo-item:hover {
    background: hsl(var(--muted));
  }
  
  .repo-item.selected {
    background: #1e3a5f;
    border-color: #3b82f6;
  }
  
  .repo-name {
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  
  .repo-name .lock-icon {
    width: 14px;
    height: 14px;
    color: hsl(var(--muted-foreground));
  }
  
  .repo-full-name {
    font-size: 12px;
    color: hsl(var(--muted-foreground));
  }
  
  .repo-description {
    font-size: 13px;
    color: hsl(var(--muted-foreground));
    margin-top: 4px;
  }
  
  .repo-meta {
    font-size: 12px;
    color: hsl(var(--muted-foreground));
  }
  
  .branch {
    display: flex;
    align-items: center;
    gap: 4px;
    background: hsl(var(--accent));
    padding: 4px 8px;
    border-radius: 4px;
  }
  
  .branch .branch-icon {
    width: 12px;
    height: 12px;
  }
  
  .create-repo-form {
    padding: 24px;
  }
  
  .form-group {
    margin-bottom: 16px;
  }
  
  .form-group label {
    display: block;
    margin-bottom: 6px;
    font-size: 14px;
    color: #aaa;
  }
  
  .form-group input[type="text"] {
    width: 100%;
    padding: 10px 12px;
    background: hsl(var(--muted));
    border: 1px solid hsl(var(--border));
    border-radius: 6px;
    color: hsl(var(--foreground));
    font-size: 14px;
  }
  
  .form-group input[type="text"]:focus {
    outline: none;
    border-color: #555;
  }
  
  .form-group.checkbox label {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
  
  .form-group.checkbox .lock-icon {
    width: 16px;
    height: 16px;
    color: hsl(var(--muted-foreground));
  }
  
  .picker-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    padding: 16px;
    border-top: 1px solid hsl(var(--border));
  }
  
  .btn-primary {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 20px;
    background: #238636;
    color: hsl(var(--foreground));
    border: none;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
  }
  
  .btn-primary:hover:not(:disabled) {
    background: #2ea043;
  }
  
  .btn-primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  
  .btn-primary .spinner-icon {
    width: 16px;
    height: 16px;
    animation: spin 1s linear infinite;
  }
  
  .btn-secondary {
    padding: 10px 20px;
    background: transparent;
    color: hsl(var(--foreground));
    border: 1px solid hsl(var(--border));
    border-radius: 6px;
    cursor: pointer;
  }
  
  .btn-secondary:hover {
    border-color: hsl(var(--muted-foreground));
  }
  
  .btn-ghost {
    padding: 6px 12px;
    background: transparent;
    color: hsl(var(--muted-foreground));
    border: none;
    cursor: pointer;
    font-size: 13px;
  }
  
  .btn-ghost:hover {
    color: hsl(var(--foreground));
  }
  
  .error-message {
    padding: 12px 16px;
    background: #3f1d1d;
    color: #ef4444;
    border-radius: 6px;
    margin: 12px 16px;
    font-size: 14px;
  }
  
  .loading, .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    text-align: center;
    padding: 48px;
    color: hsl(var(--muted-foreground));
  }
  
  .loading .spinner-icon {
    width: 24px;
    height: 24px;
    animation: spin 1s linear infinite;
  }
  
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
`;

export default GitHubRepoPicker;
