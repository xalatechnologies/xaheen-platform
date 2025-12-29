/**
 * BMAD API for renderer process
 * 
 * Exposes BMAD integration functionality to the frontend.
 */

import { ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc';
import type { 
  BMADTrack, 
  AgentRole, 
  BMADConfig, 
  ProgressSummary,
  AvailableTracksResponse,
  AvailableAgentsResponse,
  ArtifactListItem,
  BMADArtifact,
  ArtifactType,
  ArtifactStatus
} from '../../shared/types/bmad';

export interface ArtifactCreateData {
  projectId: string;
  type: ArtifactType;
  title: string;
  content: string;
  generatedBy: string;
  phase?: string;
  summary?: string;
  linkedTasks?: string[];
}

export interface ArtifactUpdateData {
  content?: string;
  title?: string;
  status?: ArtifactStatus;
  summary?: string;
  linkedTasks?: string[];
}

export interface ClarificationQA {
  question: string;
  answer: string;
  category: 'requirements' | 'technical' | 'scope' | 'timeline' | 'users';
}

export interface GenerateArtifactResult {
  success: boolean;
  content?: string;
  title?: string;
  error?: string;
  needsClarification?: boolean;
  clarificationQuestions?: string[];
  warning?: string;
}

export interface InteractiveResponse {
  success: boolean;
  response?: string;
  agentRole?: string;
  error?: string;
}

export interface BMADApi {
  getTracks: () => Promise<AvailableTracksResponse>;
  getAgents: () => Promise<AvailableAgentsResponse>;
  getConfig: (projectPath: string) => Promise<BMADConfig>;
  setConfig: (projectPath: string, config: BMADConfig) => Promise<{ success: boolean }>;
  determineTrack: (taskCount: number) => Promise<BMADTrack>;
  getProgress: (specDir: string) => Promise<ProgressSummary>;
  syncStatus: (specDir: string) => Promise<Record<string, string>>;
  // Artifact methods
  listArtifacts: (projectPath: string, projectId?: string) => Promise<{ artifacts: ArtifactListItem[] }>;
  getArtifact: (projectPath: string, artifactId: string) => Promise<{ success: boolean; artifact?: BMADArtifact; error?: string }>;
  createArtifact: (projectPath: string, data: ArtifactCreateData) => Promise<{ success: boolean; artifact?: BMADArtifact; error?: string }>;
  updateArtifact: (projectPath: string, artifactId: string, updates: ArtifactUpdateData) => Promise<{ success: boolean; artifact?: BMADArtifact; error?: string }>;
  deleteArtifact: (projectPath: string, artifactId: string) => Promise<{ success: boolean; error?: string }>;
  getArtifactCompletion: (projectPath: string, projectId: string, track: string) => Promise<{ required: string[]; completed: string[]; approved: string[]; missing: string[]; progress: number }>;
  generateArtifact: (projectPath: string, artifactType: string, projectId: string, clarifications?: ClarificationQA[]) => Promise<GenerateArtifactResult>;
  getClarificationQuestions: (projectPath: string, artifactType: string) => Promise<{ success: boolean; questions?: string[]; error?: string }>;
  generateInteractive: (projectPath: string, artifactType: string, projectId: string, userInput: string) => Promise<InteractiveResponse>;
}

export const bmadApi: BMADApi = {
  getTracks: () => ipcRenderer.invoke(IPC_CHANNELS.BMAD_GET_TRACKS),
  
  getAgents: () => ipcRenderer.invoke(IPC_CHANNELS.BMAD_GET_AGENTS),
  
  getConfig: (projectPath: string) => 
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_GET_CONFIG, projectPath),
  
  setConfig: (projectPath: string, config: BMADConfig) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_SET_CONFIG, projectPath, config),
  
  determineTrack: (taskCount: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_DETERMINE_TRACK, taskCount),
  
  getProgress: (specDir: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_GET_PROGRESS, specDir),
  
  syncStatus: (specDir: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_SYNC_STATUS, specDir),
  
  // Artifact methods
  listArtifacts: (projectPath: string, projectId?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_ARTIFACT_LIST, projectPath, projectId),
  
  getArtifact: (projectPath: string, artifactId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_ARTIFACT_GET, projectPath, artifactId),
  
  createArtifact: (projectPath: string, data: ArtifactCreateData) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_ARTIFACT_CREATE, projectPath, data),
  
  updateArtifact: (projectPath: string, artifactId: string, updates: ArtifactUpdateData) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_ARTIFACT_UPDATE, projectPath, artifactId, updates),
  
  deleteArtifact: (projectPath: string, artifactId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_ARTIFACT_DELETE, projectPath, artifactId),
  
  getArtifactCompletion: (projectPath: string, projectId: string, track: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_ARTIFACT_COMPLETION, projectPath, projectId, track),
  
  generateArtifact: (projectPath: string, artifactType: string, projectId: string, clarifications?: ClarificationQA[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_ARTIFACT_GENERATE, projectPath, artifactType, projectId, clarifications),
  
  getClarificationQuestions: (projectPath: string, artifactType: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_GET_CLARIFICATIONS, projectPath, artifactType),
  
  generateInteractive: (projectPath: string, artifactType: string, projectId: string, userInput: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.BMAD_GENERATE_INTERACTIVE, projectPath, artifactType, projectId, userInput),
};
