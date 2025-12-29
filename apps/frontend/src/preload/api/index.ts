import { ProjectAPI, createProjectAPI } from './project-api';
import { TerminalAPI, createTerminalAPI } from './terminal-api';
import { TaskAPI, createTaskAPI } from './task-api';
import { SettingsAPI, createSettingsAPI } from './settings-api';
import { FileAPI, createFileAPI } from './file-api';
import { AgentAPI, createAgentAPI } from './agent-api';
import { IdeationAPI, createIdeationAPI } from './modules/ideation-api';
import { InsightsAPI, createInsightsAPI } from './modules/insights-api';
import { AppUpdateAPI, createAppUpdateAPI } from './app-update-api';
import { GitHubAPI, createGitHubAPI } from './modules/github-api';
import { ERDAPI, createERDAPI } from './modules/erd-api';
import { KBAPI, createKBAPI } from './modules/kb-api';
import { PerplexityAPI, createPerplexityAPI } from './modules/perplexity-api';
import { TestScannerAPI, createTestScannerAPI } from './modules/test-scanner-api';
import { BMADApi, bmadApi } from './bmad-api';
import { SupabaseAPI, createSupabaseAPI } from './modules/supabase-api';
import { SlackAPI, slackAPI } from './slack-api';

export interface ElectronAPI extends
  ProjectAPI,
  TerminalAPI,
  TaskAPI,
  SettingsAPI,
  FileAPI,
  AgentAPI,
  IdeationAPI,
  InsightsAPI,
  AppUpdateAPI {
  github: GitHubAPI;
  erd: ERDAPI;
  kb: KBAPI;
  perplexity: PerplexityAPI;
  testScanner: TestScannerAPI;
  bmad: BMADApi;
  supabase: SupabaseAPI;
  slack: SlackAPI;
}

export const createElectronAPI = (): ElectronAPI => ({
  ...createProjectAPI(),
  ...createTerminalAPI(),
  ...createTaskAPI(),
  ...createSettingsAPI(),
  ...createFileAPI(),
  ...createAgentAPI(),
  ...createIdeationAPI(),
  ...createInsightsAPI(),
  ...createAppUpdateAPI(),
  github: createGitHubAPI(),
  erd: createERDAPI(),
  kb: createKBAPI(),
  perplexity: createPerplexityAPI(),
  testScanner: createTestScannerAPI(),
  bmad: bmadApi,
  supabase: createSupabaseAPI(),
  slack: slackAPI,
});

// Export individual API creators for potential use in tests or specialized contexts
export {
  createProjectAPI,
  createTerminalAPI,
  createTaskAPI,
  createSettingsAPI,
  createFileAPI,
  createAgentAPI,
  createIdeationAPI,
  createInsightsAPI,
  createAppUpdateAPI,
  createGitHubAPI,
  createERDAPI
};

export type {
  ProjectAPI,
  TerminalAPI,
  TaskAPI,
  SettingsAPI,
  FileAPI,
  AgentAPI,
  IdeationAPI,
  InsightsAPI,
  AppUpdateAPI,
  GitHubAPI,
  ERDAPI
};
