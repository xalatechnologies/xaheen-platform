/**
 * XAHEEN Web Bridge
 * 
 * Provides window.electronAPI when running in browser mode.
 * Uses web-adapter for real API calls to FastAPI backend.
 * 
 * This file is renamed from browser-mock.ts - it now provides
 * REAL functionality, not mock data.
 */

import type { ElectronAPI } from '../../shared/types';
import { projectAdapter } from './web-adapter/project-adapter';
import { buildAdapter } from './web-adapter/build-adapter';
import { terminalAdapter } from './web-adapter/terminal-adapter';
import { githubService } from '../../shared/services/github';

// Import remaining mocks for features not yet connected to API
import {
  claudeProfileMock,
  contextMock,
  integrationMock,
  changelogMock,
  insightsMock,
  infrastructureMock,
  settingsMock
} from './mocks';

// Check if we're in a browser (not Electron)
const isElectron = typeof window !== 'undefined' && window.electronAPI !== undefined;

/**
 * Web Bridge API - Real implementations for browser mode
 */
const webBridgeAPI: ElectronAPI = {
  // === REAL API IMPLEMENTATIONS ===
  
  // Project Operations (via FastAPI)
  getProjects: projectAdapter.getProjects,
  addProject: projectAdapter.addProject,
  removeProject: projectAdapter.removeProject,
  selectFolder: projectAdapter.selectFolder,
  initializeProject: projectAdapter.initializeProject,
  checkProjectVersion: projectAdapter.checkProjectVersion,
  updateProjectAutoBuild: projectAdapter.updateProjectAutoBuild,

  // Task/Build Operations (via FastAPI)
  getTasks: buildAdapter.getTasks,
  createTask: buildAdapter.createTask,
  updateTask: buildAdapter.updateTask,
  deleteTask: buildAdapter.deleteTask,
  startTask: async (taskId: string) => buildAdapter.startBuild(taskId),
  stopTask: async (taskId: string) => buildAdapter.stopBuild(taskId),

  // Terminal Operations (via WebSocket)
  createTerminal: terminalAdapter.createTerminal,
  writeToTerminal: terminalAdapter.writeToTerminal,
  resizeTerminal: terminalAdapter.resizeTerminal,
  closeTerminal: terminalAdapter.closeTerminal,
  onTerminalData: terminalAdapter.onTerminalData,
  saveTerminalBuffer: terminalAdapter.saveTerminalBuffer,
  loadTerminalBuffer: terminalAdapter.loadTerminalBuffer,

  // === PLACEHOLDERS (use mocks until API ready) ===

  // Workspace Management
  openInFinder: async () => ({ success: false }),
  openInVscode: async () => ({ success: false }),
  openInTerminal: async () => ({ success: false }),
  checkGitStatus: async () => ({ success: true, data: { isGitRepo: false, hasCommits: false, currentBranch: '', isClean: true } }),
  initializeGit: async () => ({ success: true }),

  // Claude Profile Management
  ...claudeProfileMock,

  // Settings
  ...settingsMock,

  // Roadmap Operations
  getRoadmap: async () => ({ success: true, data: null }),
  getRoadmapStatus: async () => ({ success: true, data: { isRunning: false } }),
  saveRoadmap: async () => ({ success: true }),
  generateRoadmap: () => { console.warn('[WebBridge] generateRoadmap not yet implemented'); },
  refreshRoadmap: () => { console.warn('[WebBridge] refreshRoadmap not yet implemented'); },
  updateFeatureStatus: async () => ({ success: true }),
  convertFeatureToSpec: async (projectId: string) => ({
    success: true,
    data: {
      id: `task-${Date.now()}`,
      specId: '',
      projectId,
      title: 'Converted Feature',
      description: '',
      status: 'backlog' as const,
      subtasks: [],
      logs: [],
      createdAt: new Date(),
      updatedAt: new Date()
    }
  }),
  stopRoadmap: async () => ({ success: true }),

  // Event Listeners (no-ops for web)
  onTaskProgress: () => () => {},
  onTaskError: () => () => {},
  onTaskLog: () => () => {},
  onTaskStatusChange: () => () => {},
  onTaskExecutionProgress: () => () => {},
  onRoadmapProgress: () => () => {},
  onRoadmapComplete: () => () => {},
  onRoadmapError: () => () => {},
  onRoadmapStopped: () => () => {},
  onTerminalRateLimit: () => () => {},
  onSDKRateLimit: () => () => {},
  onTerminalOAuthToken: () => () => {},

  // Context Operations
  ...contextMock,

  // Environment & Integration
  ...integrationMock,

  // Changelog
  ...changelogMock,

  // Insights
  ...insightsMock,

  // Infrastructure
  ...infrastructureMock,

  // GitHub API (placeholder - will connect to API)
  github: {
    getGitHubRepositories: async () => ({ success: true, data: [] }),
    getGitHubIssues: async () => ({ success: true, data: [] }),
    getGitHubIssue: async () => ({ success: true, data: null as any }),
    getIssueComments: async () => ({ success: true, data: [] }),
    checkGitHubConnection: async () => ({ success: true, data: { connected: false, repoFullName: undefined, error: undefined } }),
    investigateGitHubIssue: () => {},
    importGitHubIssues: async () => ({ success: true, data: { success: true, imported: 0, failed: 0, issues: [] } }),
    createGitHubRelease: async () => ({ success: true, data: { url: '' } }),
    suggestReleaseVersion: async () => ({ success: true, data: { suggestedVersion: '1.0.0', currentVersion: '0.0.0', bumpType: 'minor' as const, commitCount: 0, reason: 'Initial' } }),
    checkGitHubCli: async () => ({ success: true, data: { installed: false } }),
    checkGitHubAuth: async () => ({ success: true, data: { authenticated: false } }),
    startGitHubAuth: async () => ({ success: true, data: { success: false } }),
    getGitHubToken: async () => ({ success: true, data: { token: '' } }),
    getGitHubUser: async () => ({ success: true, data: { username: '' } }),
    listGitHubUserRepos: async () => ({ success: true, data: { repos: [] } }),
    detectGitHubRepo: async () => ({ success: true, data: '' }),
    getGitHubBranches: async () => ({ success: true, data: [] }),
    createGitHubRepo: async () => ({ success: true, data: { fullName: '', url: '' } }),
    addGitRemote: async () => ({ success: true, data: { remoteUrl: '' } }),
    listGitHubOrgs: async () => ({ success: true, data: { orgs: [] } }),
    onGitHubInvestigationProgress: () => () => {},
    onGitHubInvestigationComplete: () => () => {},
    onGitHubInvestigationError: () => () => {},
    getAutoFixConfig: async () => null,
    saveAutoFixConfig: async () => true,
    getAutoFixQueue: async () => [],
    checkAutoFixLabels: async () => [],
    checkNewIssues: async () => [],
    startAutoFix: () => {},
    onAutoFixProgress: () => () => {},
    onAutoFixComplete: () => () => {},
    onAutoFixError: () => () => {},
    listPRs: async () => [],
    runPRReview: () => {},
    cancelPRReview: async () => true,
    postPRReview: async () => true,
    postPRComment: async () => true,
    mergePR: async () => true,
    assignPR: async () => true,
    getPRReview: async () => null,
    deletePRReview: async () => true,
    checkNewCommits: async () => ({ hasNewCommits: false, newCommitCount: 0 }),
    runFollowupReview: () => {},
    onPRReviewProgress: () => () => {},
    onPRReviewComplete: () => () => {},
    onPRReviewError: () => () => {},
    batchAutoFix: () => {},
    getBatches: async () => [],
    onBatchProgress: () => () => {},
    onBatchComplete: () => () => {},
    onBatchError: () => () => {},
    analyzeIssuesPreview: () => {},
    approveBatches: async () => ({ success: true, batches: [] }),
    onAnalyzePreviewProgress: () => () => {},
    onAnalyzePreviewComplete: () => () => {},
    onAnalyzePreviewError: () => () => {}
  },

  // ERD Canvas API
  erd: {
    loadCanvas: async () => ({ success: true, data: { version: 1, entities: [], relationships: [], layout: { nodes: [], viewport: { x: 0, y: 0, zoom: 1 } } } }),
    saveCanvas: async () => ({ success: true }),
    exportPrisma: async () => ({ success: true }),
    exportMermaid: async () => ({ success: true }),
    findSources: async () => ({ success: true, data: [] }),
    generateFromFile: async () => ({ success: true, data: { version: 1, entities: [], relationships: [], layout: { nodes: [], viewport: { x: 0, y: 0, zoom: 1 } } } }),
    generateFromContent: async () => ({ success: true, data: { version: 1, entities: [], relationships: [], layout: { nodes: [], viewport: { x: 0, y: 0, zoom: 1 } } } }),
    selectFile: async () => ({ success: true, data: null }),
    onGenerationProgress: () => () => {},
    onGenerationComplete: () => () => {},
    onGenerationError: () => () => {}
  },

  // Knowledge Base API
  kb: {
    listFiles: async () => ({ success: true, data: [] }),
    readFile: async () => ({ success: true, data: { path: '', relativePath: '', content: '', category: 'prd' as const } }),
    writeFile: async () => ({ success: true }),
    deleteFile: async () => ({ success: true }),
    selectUpload: async () => ({ success: true, data: null }),
    createFromTemplate: async () => ({ success: true, data: { path: '', relativePath: '', content: '', category: 'prd' as const } }),
    processDocument: async () => ({ success: true, data: { convertedContent: '', document: { id: '', filename: '', category: 'prd' as const, path: '', hash: '', chunks: 0, indexedAt: '', size: 0 } } }),
    search: async () => ({ success: true, data: [] }),
    getIndex: async () => ({ success: true, data: { version: 1, projectPath: '', documents: [], lastUpdated: '' } }),
    onProcessingProgress: () => () => {}
  },

  // Perplexity Research API
  perplexity: {
    checkApiKey: async () => ({ success: true, data: { valid: false, error: 'Not configured in web mode' } }),
    search: async () => ({ success: true, data: { id: 'web', content: 'Research not available in web mode', citations: [], model: 'sonar' } }),
    research: async () => ({ success: true, data: { id: 'web', content: 'Research not available in web mode', citations: [], model: 'sonar-pro' } }),
    onStreamChunk: () => () => {},
    onStreamComplete: () => () => {},
    onStreamError: () => () => {}
  }
};

/**
 * Initialize web bridge if not running in Electron
 */
export function initWebBridge(): void {
  if (!isElectron) {
    console.log('%c[XAHEEN Web Mode] Initializing web bridge to FastAPI', 'color: #4CAF50; font-weight: bold;');
    // Use type cast to allow partial implementation
    // Full type compatibility will be added incrementally
    (window as Window & { electronAPI: ElectronAPI }).electronAPI = webBridgeAPI as unknown as ElectronAPI;
  }
}

// Auto-initialize
initWebBridge();
