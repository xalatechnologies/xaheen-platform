import { ipcMain, app } from 'electron';
import type { BrowserWindow } from 'electron';
import path from 'path';
import { existsSync, readFileSync } from 'fs';
import { spawn } from 'child_process';
import { IPC_CHANNELS, getSpecsDir, AUTO_BUILD_PATHS } from '../../../shared/constants';
import type {
  IPCResult,
  ProjectContextData,
  ProjectIndex,
  MemoryEpisode,
  BMADContextSummary
} from '../../../shared/types';
import { projectStore } from '../../project-store';
import { getMemoryService, isKuzuAvailable } from '../../memory-service';
import {
  getGraphitiDatabaseDetails
} from './utils';
import { getEffectiveSourcePath } from '../../updater/path-resolver';
import {
  loadGraphitiStateFromSpecs,
  buildMemoryStatus
} from './memory-status-handlers';
import { loadFileBasedMemories } from './memory-data-handlers';
import { findPythonCommand, parsePythonCommand } from '../../python-detector';
import { TRACK_ARTIFACTS } from '../../../shared/types/bmad';
import { stateSyncService } from '../../supabase/state-sync-service';
import { saveContextToKB } from '../../kb-document-writer';

/**
 * Load project index from file
 */
function loadProjectIndex(projectPath: string): ProjectIndex | null {
  const indexPath = path.join(projectPath, AUTO_BUILD_PATHS.PROJECT_INDEX);
  if (!existsSync(indexPath)) {
    return null;
  }

  try {
    const content = readFileSync(indexPath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return null;
  }
}

/**
 * Load BMAD context from project settings and artifacts
 */
function loadBMADContext(projectPath: string, projectSettings?: Record<string, unknown>): BMADContextSummary | null {
  try {
    const bmadTrack = projectSettings?.bmadTrack as 'quick' | 'bmad' | 'enterprise' | undefined;
    const bmadAgents = (projectSettings?.bmadAgents as string[]) || [];
    
    // Load artifacts from index file
    const artifactsDir = path.join(projectPath, '.xaheen', 'bmad', 'artifacts');
    const indexPath = path.join(artifactsDir, 'index.json');
    
    let artifacts: Array<{ id: string; type: string; title: string; status: string }> = [];
    
    if (existsSync(indexPath)) {
      try {
        const indexContent = readFileSync(indexPath, 'utf-8');
        const index = JSON.parse(indexContent);
        artifacts = (index.artifacts || []).map((a: Record<string, unknown>) => ({
          id: a.id as string,
          type: a.type as string,
          title: a.title as string,
          status: a.status as string
        }));
      } catch {
        // Ignore parsing errors
      }
    }
    
    // Calculate completion stats
    const track = bmadTrack || 'bmad';
    const requiredArtifacts = TRACK_ARTIFACTS[track] || [];
    const existingTypes = new Set(artifacts.map(a => a.type));
    const completedCount = requiredArtifacts.filter(t => existingTypes.has(t)).length;
    const approvedCount = artifacts.filter(a => a.status === 'approved').length;
    
    return {
      track: bmadTrack || null,
      agents: bmadAgents,
      artifacts,
      artifactCompletion: {
        total: requiredArtifacts.length,
        completed: completedCount,
        approved: approvedCount
      }
    };
  } catch {
    return null;
  }
}

/**
 * Load recent memories from LadybugDB with file-based fallback
 */
async function loadRecentMemories(
  projectPath: string,
  autoBuildPath: string | undefined,
  memoryStatusAvailable: boolean,
  dbPath?: string,
  database?: string
): Promise<MemoryEpisode[]> {
  let recentMemories: MemoryEpisode[] = [];

  // Try to load from LadybugDB first if Graphiti is available and Kuzu is installed
  if (memoryStatusAvailable && isKuzuAvailable() && dbPath && database) {
    try {
      const memoryService = getMemoryService({
        dbPath,
        database,
      });
      const graphMemories = await memoryService.getEpisodicMemories(20);
      if (graphMemories.length > 0) {
        recentMemories = graphMemories;
      }
    } catch (error) {
      console.warn('Failed to load memories from LadybugDB, falling back to file-based:', error);
    }
  }

  // Fall back to file-based memory if no graph memories found
  if (recentMemories.length === 0) {
    const specsBaseDir = getSpecsDir(autoBuildPath);
    const specsDir = path.join(projectPath, specsBaseDir);
    recentMemories = loadFileBasedMemories(specsDir, 20);
  }

  return recentMemories;
}

/**
 * Register project context handlers
 */
export function registerProjectContextHandlers(
  _getMainWindow: () => BrowserWindow | null
): void {
  // Get full project context
  ipcMain.handle(
    IPC_CHANNELS.CONTEXT_GET,
    async (_, projectId: string): Promise<IPCResult<ProjectContextData>> => {
      const project = projectStore.getProject(projectId);
      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      try {
        // Load project index (auto-generate if missing)
        let projectIndex = loadProjectIndex(project.path);
        
        // Auto-generate index if it doesn't exist (first-time setup)
        if (!projectIndex) {
          console.log('[project-context] Index not found, auto-generating for first-time setup...');
          
          const autoBuildSource = getEffectiveSourcePath();
          if (autoBuildSource) {
            try {
              const analyzerPath = path.join(autoBuildSource, 'analyzer.py');
              const indexOutputPath = path.join(project.path, AUTO_BUILD_PATHS.PROJECT_INDEX);

              // Get Python command
              let pythonCmd = findPythonCommand() || 'python3';
              try {
                const settingsPath = path.join(app.getPath('userData'), 'settings.json');
                if (existsSync(settingsPath)) {
                  const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
                  if (settings.pythonPath && existsSync(settings.pythonPath)) {
                    pythonCmd = settings.pythonPath;
                  }
                }
              } catch {}

              const [pythonCommand, pythonBaseArgs] = parsePythonCommand(pythonCmd);

              // Run analyzer (synchronously to ensure index is available)
              await new Promise<void>((resolve, reject) => {
                const proc = spawn(pythonCommand, [
                  ...pythonBaseArgs,
                  analyzerPath,
                  '--project-dir', project.path,
                  '--output', indexOutputPath
                ], {
                  cwd: project.path,
                  env: { ...process.env }
                });

                let stderr = '';
                proc.stderr?.on('data', (data) => {
                  stderr += data.toString();
                });

                proc.on('close', (code: number) => {
                  if (code === 0) {
                    console.log('[project-context] Auto-generated index successfully');
                    resolve();
                  } else {
                    console.warn('[project-context] Auto-generation failed, continuing without index');
                    resolve(); // Don't fail the whole context load
                  }
                });

                proc.on('error', () => {
                  console.warn('[project-context] Auto-generation error, continuing without index');
                  resolve(); // Don't fail the whole context load
                });
              });

              // Try to load the newly generated index
              projectIndex = loadProjectIndex(project.path);
            } catch (err) {
              console.warn('[project-context] Failed to auto-generate index:', err);
              // Continue without index
            }
          }
        }

        // Load graphiti state from most recent spec
        const memoryState = loadGraphitiStateFromSpecs(project.path, project.autoBuildPath);

        // Build memory status
        const memoryStatus = buildMemoryStatus(
          project.path,
          project.autoBuildPath,
          memoryState
        );

        // Load recent memories
        const recentMemories = await loadRecentMemories(
          project.path,
          project.autoBuildPath,
          memoryStatus.available,
          memoryStatus.dbPath,
          memoryStatus.database
        );

        // Load BMAD context
        const bmadContext = loadBMADContext(project.path, project.settings as unknown as Record<string, unknown>);

        return {
          success: true,
          data: {
            projectIndex,
            memoryStatus,
            memoryState,
            recentMemories,
            bmadContext,
            isLoading: false
          }
        };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to load project context'
        };
      }
    }
  );

  // Refresh project index
  ipcMain.handle(
    IPC_CHANNELS.CONTEXT_REFRESH_INDEX,
    async (_, projectId: string): Promise<IPCResult<ProjectIndex>> => {
      const project = projectStore.getProject(projectId);
      if (!project) {
        return { success: false, error: 'Project not found' };
      }

      try {
        // Run the analyzer script to regenerate project_index.json
        const autoBuildSource = getEffectiveSourcePath();

        if (!autoBuildSource) {
          return {
            success: false,
            error: 'Auto-build source path not configured'
          };
        }

        const analyzerPath = path.join(autoBuildSource, 'analyzer.py');
        const indexOutputPath = path.join(project.path, AUTO_BUILD_PATHS.PROJECT_INDEX);

        // Get Python command directly from settings file (not pythonEnvManager which creates NEW venv)
        let pythonCmd = findPythonCommand() || 'python3';
        try {
          const settingsPath = path.join(app.getPath('userData'), 'settings.json');
          if (existsSync(settingsPath)) {
            const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
            if (settings.pythonPath && existsSync(settings.pythonPath)) {
              pythonCmd = settings.pythonPath;
              console.log('[project-context] Using Python from settings:', pythonCmd);
            }
          }
        } catch (err) {
          console.warn('[project-context] Could not read Python from settings:', err);
        }

        const [pythonCommand, pythonBaseArgs] = parsePythonCommand(pythonCmd);

        // Run analyzer
        await new Promise<void>((resolve, reject) => {
          let stdout = '';
          let stderr = '';

          const proc = spawn(pythonCommand, [
            ...pythonBaseArgs,
            analyzerPath,
            '--project-dir', project.path,
            '--output', indexOutputPath
          ], {
            cwd: project.path,
            env: { ...process.env }
          });

          proc.stdout?.on('data', (data) => {
            stdout += data.toString();
          });

          proc.stderr?.on('data', (data) => {
            stderr += data.toString();
          });

          proc.on('close', (code: number) => {
            if (code === 0) {
              console.log('[project-context] Analyzer stdout:', stdout);
              resolve();
            } else {
              console.error('[project-context] Analyzer failed with code', code);
              console.error('[project-context] Analyzer stderr:', stderr);
              console.error('[project-context] Analyzer stdout:', stdout);
              reject(new Error(`Analyzer exited with code ${code}: ${stderr || stdout}`));
            }
          });

          proc.on('error', (err) => {
            console.error('[project-context] Analyzer spawn error:', err);
            reject(err);
          });
        });

        // Read the new index
        const projectIndex = loadProjectIndex(project.path);
        if (projectIndex) {
          // Sync to Supabase (non-blocking)
          stateSyncService.syncContext(projectIndex, projectId).catch((error) => {
            console.error('[Context Handler] Failed to sync context to Supabase:', error);
          });

          // Save to Knowledge Base as markdown (non-blocking)
          try {
            saveContextToKB(
              projectIndex as unknown as import('../../kb-document-writer').ProjectContext,
              project.path,
              project.name
            );
          } catch (error) {
            console.error('[Context Handler] Failed to save context to KB:', error);
          }

          // Auto-populate KB from project files (non-blocking)
          import('../../kb-auto-populator').then(({ autoPopulateKB }) => {
            autoPopulateKB(project.path, project.name, {
              markdown: true,
              codeComments: true,
              gitHistory: true,
              tests: true,
              config: true,
            }).catch((error) => {
              console.error('[Context Handler] Failed to auto-populate KB:', error);
            });
          }).catch((error) => {
            console.error('[Context Handler] Failed to load KB auto-populator:', error);
          });

          return { success: true, data: projectIndex };
        }

        return { success: false, error: 'Failed to generate project index' };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to refresh project index'
        };
      }
    }
  );
}
