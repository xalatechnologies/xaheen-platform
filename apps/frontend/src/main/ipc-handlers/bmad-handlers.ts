/**
 * BMAD Integration IPC Handlers
 * 
 * Handles communication between frontend and BMAD backend service.
 */

import { ipcMain } from 'electron';
import { spawn } from 'child_process';
import * as path from 'path';
import * as fs from 'fs';
import { fileURLToPath } from 'url';
import { IPC_CHANNELS } from '../../shared/constants/ipc';
import {
  artifactGenerator,
  loadKnowledgeBase,
  buildGenerationPrompt,
  generateClarificationQuestions,
  type ArtifactGenerationContext,
  type ClarificationQA
} from '../bmad/artifact-generator';
import { getBMADIntegration } from '../event-bus/integrations/bmad-integration';
import type { BMADArtifact } from '../../shared/types/bmad';

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface BMADTrack {
  id: string;
  name: string;
  description: string;
  minStories: number;
  maxStories: number | null;
  requiredArtifacts: string[];
  recommendedAgents: string[];
}

interface BMADAgent {
  id: string;
  name: string;
  description: string;
  capabilities: string[];
  promptFile: string;
}

interface BMADConfig {
  track: string | null;
  selectedAgents: string[];
  projectDir: string;
}

const TRACKS: BMADTrack[] = [
  {
    id: 'quick',
    name: 'Quick',
    description: 'Lightweight track for small features (1-15 tasks)',
    minStories: 1,
    maxStories: 15,
    requiredArtifacts: ['tech_spec'],
    recommendedAgents: ['developer'],
  },
  {
    id: 'bmad',
    name: 'BMAD',
    description: 'Standard track for medium features (10-50 tasks)',
    minStories: 10,
    maxStories: 50,
    requiredArtifacts: ['prd', 'architecture', 'spec'],
    recommendedAgents: ['pm', 'architect', 'developer', 'qa'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Comprehensive track for large features (30+ tasks)',
    minStories: 30,
    maxStories: null,
    requiredArtifacts: ['prd', 'architecture', 'security_spec', 'test_strategy', 'devops_spec'],
    recommendedAgents: ['pm', 'architect', 'developer', 'ux_designer', 'qa', 'bmad_master'],
  },
];

const AGENTS: BMADAgent[] = [
  {
    id: 'pm',
    name: 'Product Manager',
    description: 'Defines vision, requirements, and priorities',
    capabilities: ['Requirements gathering', 'Stakeholder analysis', 'Roadmap planning'],
    promptFile: 'pm_agent.md',
  },
  {
    id: 'architect',
    name: 'Architect',
    description: 'Designs system architecture and technical approach',
    capabilities: ['Architecture design', 'Tech stack selection', 'API design'],
    promptFile: 'architect_agent.md',
  },
  {
    id: 'developer',
    name: 'Developer',
    description: 'Implements features and fixes bugs',
    capabilities: ['Code implementation', 'Debugging', 'Refactoring'],
    promptFile: 'coder.md',
  },
  {
    id: 'ux_designer',
    name: 'UX Designer',
    description: 'Designs user interfaces and experiences',
    capabilities: ['UI design', 'User flows', 'Accessibility'],
    promptFile: 'ux_agent.md',
  },
  {
    id: 'qa',
    name: 'QA Engineer',
    description: 'Reviews code and ensures quality',
    capabilities: ['Code review', 'Testing', 'Quality assurance'],
    promptFile: 'qa_reviewer.md',
  },
  {
    id: 'bmad_master',
    name: 'BMAD Master',
    description: 'Orchestrates workflow and routes to specialists',
    capabilities: ['Workflow orchestration', 'Task routing', 'Progress tracking'],
    promptFile: 'bmad_master.md',
  },
];

const projectConfigs: Map<string, BMADConfig> = new Map();

export function registerBMADHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.BMAD_GET_TRACKS, async () => {
    return { tracks: TRACKS };
  });

  ipcMain.handle(IPC_CHANNELS.BMAD_GET_AGENTS, async () => {
    return { agents: AGENTS };
  });

  ipcMain.handle(
    IPC_CHANNELS.BMAD_GET_CONFIG,
    async (_event, projectPath: string) => {
      const config = projectConfigs.get(projectPath);
      if (config) {
        return config;
      }
      
      const configPath = path.join(projectPath, '.xaheen', 'bmad-config.json');
      if (fs.existsSync(configPath)) {
        try {
          const data = fs.readFileSync(configPath, 'utf-8');
          const savedConfig = JSON.parse(data) as BMADConfig;
          projectConfigs.set(projectPath, savedConfig);
          return savedConfig;
        } catch {
          // ignore parse errors
        }
      }
      
      return {
        track: null,
        selectedAgents: ['developer'],
        projectDir: projectPath,
      };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_SET_CONFIG,
    async (_event, projectPath: string, config: BMADConfig) => {
      projectConfigs.set(projectPath, config);
      
      const autoClaudeDir = path.join(projectPath, '.xaheen');
      if (!fs.existsSync(autoClaudeDir)) {
        fs.mkdirSync(autoClaudeDir, { recursive: true });
      }
      
      const configPath = path.join(autoClaudeDir, 'bmad-config.json');
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
      
      return { success: true };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_DETERMINE_TRACK,
    async (_event, taskCount: number) => {
      if (taskCount <= 15) return 'quick';
      if (taskCount <= 50) return 'bmad';
      return 'enterprise';
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_GET_PROGRESS,
    async (_event, specDir: string) => {
      const planPath = path.join(specDir, 'implementation_plan.json');
      
      if (!fs.existsSync(planPath)) {
        return {
          total: 0,
          completed: 0,
          inProgress: 0,
          pending: 0,
          failed: 0,
          progressPercent: 0,
        };
      }
      
      try {
        const planData = JSON.parse(fs.readFileSync(planPath, 'utf-8'));
        const phases = planData.phases || [];
        
        let total = 0;
        let completed = 0;
        let inProgress = 0;
        let failed = 0;
        
        for (const phase of phases) {
          for (const subtask of phase.subtasks || []) {
            total++;
            const status = subtask.status?.toLowerCase() || 'pending';
            if (status === 'completed' || status === 'done') {
              completed++;
            } else if (status === 'in_progress' || status === 'coding') {
              inProgress++;
            } else if (status === 'failed') {
              failed++;
            }
          }
        }
        
        const pending = total - completed - inProgress - failed;
        
        return {
          total,
          completed,
          inProgress,
          pending,
          failed,
          progressPercent: total > 0 ? (completed / total) * 100 : 0,
        };
      } catch {
        return {
          total: 0,
          completed: 0,
          inProgress: 0,
          pending: 0,
          failed: 0,
          progressPercent: 0,
        };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_SYNC_STATUS,
    async (_event, specDir: string) => {
      const planPath = path.join(specDir, 'implementation_plan.json');
      
      if (!fs.existsSync(planPath)) {
        return {};
      }
      
      try {
        const planData = JSON.parse(fs.readFileSync(planPath, 'utf-8'));
        const statuses: Record<string, string> = {};
        
        for (const phase of planData.phases || []) {
          for (const subtask of phase.subtasks || []) {
            if (subtask.id) {
              statuses[subtask.id] = subtask.status || 'pending';
            }
          }
        }
        
        return statuses;
      } catch {
        return {};
      }
    }
  );

  // Artifact handlers
  ipcMain.handle(
    IPC_CHANNELS.BMAD_ARTIFACT_LIST,
    async (_event, projectPath: string, projectId?: string) => {
      const artifactsDir = path.join(projectPath, '.xaheen', 'bmad', 'artifacts');
      const indexPath = path.join(artifactsDir, 'index.json');
      
      if (!fs.existsSync(indexPath)) {
        return { artifacts: [] };
      }
      
      try {
        const index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
        let artifacts = index.artifacts || [];
        
        if (projectId) {
          artifacts = artifacts.filter((a: { projectId: string }) => a.projectId === projectId);
        }
        
        return { artifacts };
      } catch {
        return { artifacts: [] };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_ARTIFACT_GET,
    async (_event, projectPath: string, artifactId: string) => {
      const artifactPath = path.join(projectPath, '.xaheen', 'bmad', 'artifacts', `${artifactId}.json`);
      
      if (!fs.existsSync(artifactPath)) {
        return { success: false, error: 'Artifact not found' };
      }
      
      try {
        const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
        return { success: true, artifact };
      } catch (err) {
        return { success: false, error: 'Failed to read artifact' };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_ARTIFACT_CREATE,
    async (_event, projectPath: string, artifactData: {
      projectId: string;
      type: string;
      title: string;
      content: string;
      generatedBy: string;
      phase?: string;
      summary?: string;
      linkedTasks?: string[];
    }) => {
      const bmadIntegration = getBMADIntegration();

      const now = new Date().toISOString();
      const artifactId = `art_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      const artifact: BMADArtifact = {
        id: artifactId,
        projectId: artifactData.projectId,
        type: artifactData.type as BMADArtifact['type'],
        title: artifactData.title,
        content: artifactData.content,
        summary: artifactData.summary,
        generatedBy: artifactData.generatedBy as BMADArtifact['generatedBy'],
        phase: (artifactData.phase || 'solutioning') as BMADArtifact['phase'],
        status: 'draft',
        linkedTasks: artifactData.linkedTasks || [],
        version: 1,
        createdAt: now,
        updatedAt: now,
      };

      // Use BMAD integration wrapper (emits events + saves)
      await bmadIntegration.createArtifact(artifact, async (art) => {
        const artifactsDir = path.join(projectPath, '.xaheen', 'bmad', 'artifacts');
        const indexPath = path.join(artifactsDir, 'index.json');

        // Ensure directory exists
        if (!fs.existsSync(artifactsDir)) {
          fs.mkdirSync(artifactsDir, { recursive: true });
        }

        // Save artifact file
        const artifactPath = path.join(artifactsDir, `${art.id}.json`);
        fs.writeFileSync(artifactPath, JSON.stringify(art, null, 2));

        // Update index
        let index = { artifacts: [] as object[] };
        if (fs.existsSync(indexPath)) {
          try {
            index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
          } catch {
            // use default
          }
        }

        index.artifacts.push({
          id: art.id,
          projectId: art.projectId,
          type: art.type,
          title: art.title,
          generatedBy: art.generatedBy,
          phase: art.phase,
          status: 'draft',
          version: 1,
          createdAt: art.createdAt,
          updatedAt: art.updatedAt,
        });

        fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));
      });

      return { success: true, artifact };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_ARTIFACT_UPDATE,
    async (_event, projectPath: string, artifactId: string, updates: {
      content?: string;
      title?: string;
      status?: string;
      summary?: string;
      linkedTasks?: string[];
    }) => {
      const artifactPath = path.join(projectPath, '.xaheen', 'bmad', 'artifacts', `${artifactId}.json`);
      const indexPath = path.join(projectPath, '.xaheen', 'bmad', 'artifacts', 'index.json');

      if (!fs.existsSync(artifactPath)) {
        return { success: false, error: 'Artifact not found' };
      }

      try {
        // Load current artifact to get previous status
        const currentArtifact: BMADArtifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
        const previousStatus = currentArtifact.status;

        const bmadIntegration = getBMADIntegration();

        // Use BMAD integration wrapper (emits events + updates)
        const updatedArtifact = await bmadIntegration.updateArtifact(
          currentArtifact.projectId,
          artifactId,
          updates as Partial<BMADArtifact>,
          previousStatus,
          async (id, updates) => {
            // Original update logic
            const artifact: BMADArtifact = JSON.parse(fs.readFileSync(artifactPath, 'utf-8'));
            const now = new Date().toISOString();

            if (updates.content !== undefined) {
              artifact.content = updates.content;
              artifact.version = (artifact.version || 1) + 1;
            }
            if (updates.title !== undefined) artifact.title = updates.title;
            if (updates.status !== undefined) {
              artifact.status = updates.status;
              if (updates.status === 'approved') {
                artifact.approvedAt = now;
              }
            }
            if (updates.summary !== undefined) artifact.summary = updates.summary;
            if (updates.linkedTasks !== undefined) artifact.linkedTasks = updates.linkedTasks;

            artifact.updatedAt = now;

            fs.writeFileSync(artifactPath, JSON.stringify(artifact, null, 2));

            // Update index
            if (fs.existsSync(indexPath)) {
              const index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
              const idx = index.artifacts.findIndex((a: { id: string }) => a.id === artifactId);
              if (idx >= 0) {
                index.artifacts[idx].title = artifact.title;
                index.artifacts[idx].status = artifact.status;
                index.artifacts[idx].version = artifact.version;
                index.artifacts[idx].updatedAt = now;
              }
              fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));
            }

            return artifact;
          }
        );

        return { success: true, artifact: updatedArtifact };
      } catch (err) {
        return { success: false, error: 'Failed to update artifact' };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_ARTIFACT_DELETE,
    async (_event, projectPath: string, artifactId: string) => {
      const artifactPath = path.join(projectPath, '.xaheen', 'bmad', 'artifacts', `${artifactId}.json`);
      const indexPath = path.join(projectPath, '.xaheen', 'bmad', 'artifacts', 'index.json');
      
      if (!fs.existsSync(artifactPath)) {
        return { success: false, error: 'Artifact not found' };
      }
      
      try {
        fs.unlinkSync(artifactPath);
        
        // Update index
        if (fs.existsSync(indexPath)) {
          const index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
          index.artifacts = index.artifacts.filter((a: { id: string }) => a.id !== artifactId);
          fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));
        }
        
        return { success: true };
      } catch (err) {
        return { success: false, error: 'Failed to delete artifact' };
      }
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.BMAD_ARTIFACT_COMPLETION,
    async (_event, projectPath: string, projectId: string, track: string) => {
      const indexPath = path.join(projectPath, '.xaheen', 'bmad', 'artifacts', 'index.json');
      
      const trackArtifacts: Record<string, string[]> = {
        quick: ['tech_spec'],
        bmad: ['prd', 'architecture', 'tech_spec'],
        enterprise: ['prd', 'architecture', 'security', 'testing', 'devops', 'tech_spec', 'ux_spec'],
      };
      
      const required = trackArtifacts[track] || ['tech_spec'];
      
      if (!fs.existsSync(indexPath)) {
        return {
          required,
          completed: [],
          approved: [],
          missing: required,
          progress: 0,
        };
      }
      
      try {
        const index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
        const projectArtifacts = index.artifacts.filter(
          (a: { projectId: string }) => a.projectId === projectId
        );
        
        const existingTypes = new Set(projectArtifacts.map((a: { type: string }) => a.type));
        const completed = required.filter(t => existingTypes.has(t));
        const approved = projectArtifacts
          .filter((a: { type: string; status: string }) => 
            required.includes(a.type) && a.status === 'approved'
          )
          .map((a: { type: string }) => a.type);
        const missing = required.filter(t => !existingTypes.has(t));
        
        return {
          required,
          completed,
          approved,
          missing,
          progress: required.length > 0 ? completed.length / required.length : 1,
        };
      } catch {
        return {
          required,
          completed: [],
          approved: [],
          missing: required,
          progress: 0,
        };
      }
    }
  );

  // Generate artifact content using AI - Enhanced with KB integration
  ipcMain.handle(
    IPC_CHANNELS.BMAD_ARTIFACT_GENERATE,
    async (_event, projectPath: string, artifactType: string, projectId: string, clarifications?: ClarificationQA[]) => {
      try {
        // Load knowledge base content
        const kb = loadKnowledgeBase(projectPath);
        
        // Build generation context
        const context: ArtifactGenerationContext = {
          projectPath,
          projectId,
          artifactType,
          clarifications
        };
        
        // Get agent config for title
        const agentConfig = artifactGenerator.getAgentConfig(artifactType);
        const title = agentConfig 
          ? `${agentConfig.role} - ${artifactType.replace('_', ' ').toUpperCase()}`
          : `${artifactType.replace('_', ' ').toUpperCase()} Document`;
        
        // Build the full prompt for AI generation
        const fullPrompt = buildGenerationPrompt(context, kb);
        
        // Check if we have enough context or need clarifications
        const hasMinimalContext = kb.readme || kb.prd.length > 0 || kb.requirements.length > 0 || kb.projectIndex;
        
        if (!hasMinimalContext && (!clarifications || clarifications.length === 0)) {
          // Return clarification questions if context is insufficient
          const questions = generateClarificationQuestions(artifactType, kb);
          return {
            success: true,
            needsClarification: true,
            clarificationQuestions: questions,
            title,
            content: null
          };
        }
        
        // Generate content using Claude CLI
        const generatedContent = await generateWithClaude(fullPrompt, projectPath, artifactType);
        
        if (generatedContent) {
          return {
            success: true,
            content: generatedContent,
            title,
            needsClarification: false
          };
        }
        
        // Fallback to template-based generation if Claude fails
        const fallbackContent = generateFallbackContent(artifactType, projectId, kb);
        return {
          success: true,
          content: fallbackContent,
          title,
          warning: 'Generated using template - Claude AI was unavailable'
        };
        
      } catch (error) {
        console.error('[BMAD] Artifact generation error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error generating artifact'
        };
      }
    }
  );

  // Get clarification questions for an artifact type
  ipcMain.handle(
    IPC_CHANNELS.BMAD_GET_CLARIFICATIONS,
    async (_event, projectPath: string, artifactType: string) => {
      try {
        const kb = loadKnowledgeBase(projectPath);
        const questions = generateClarificationQuestions(artifactType, kb);
        return { success: true, questions };
      } catch (error) {
        return { 
          success: false, 
          error: error instanceof Error ? error.message : 'Failed to generate questions' 
        };
      }
    }
  );

  // Interactive artifact generation with streaming
  ipcMain.handle(
    IPC_CHANNELS.BMAD_GENERATE_INTERACTIVE,
    async (_event, projectPath: string, artifactType: string, projectId: string, userInput: string) => {
      try {
        const kb = loadKnowledgeBase(projectPath);
        const agentConfig = artifactGenerator.getAgentConfig(artifactType);
        
        if (!agentConfig) {
          return { success: false, error: 'Unknown artifact type' };
        }
        
        // Build a conversational prompt for the agent
        const prompt = `${agentConfig.systemPrompt}

# Project Context
${artifactGenerator.buildContextPrompt(kb)}

# User Input
${userInput}

# Task
Respond as a ${agentConfig.role} agent. If the user is asking questions, answer them. If they're providing information, acknowledge it and ask follow-up questions to gather more details. Be conversational but focused on gathering information needed for the ${artifactType} document.`;

        const response = await generateWithClaude(prompt, projectPath, artifactType);
        
        return {
          success: true,
          response: response || 'I apologize, but I was unable to generate a response. Please try again.',
          agentRole: agentConfig.role
        };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to process input'
        };
      }
    }
  );
}

/**
 * Generate content using Claude CLI
 */
async function generateWithClaude(prompt: string, projectPath: string, artifactType: string): Promise<string | null> {
  return new Promise((resolve) => {
    // Find Claude CLI
    const claudePath = findClaudePath();
    if (!claudePath) {
      console.warn('[BMAD] Claude CLI not found, using fallback generation');
      resolve(null);
      return;
    }

    // Write prompt to temp file
    const tempDir = path.join(projectPath, '.xaheen', 'temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    const promptFile = path.join(tempDir, `bmad_prompt_${Date.now()}.md`);
    fs.writeFileSync(promptFile, prompt);

    let output = '';
    let errorOutput = '';

    const proc = spawn(claudePath, [
      '--print',
      '-p', prompt.slice(0, 50000) // Limit prompt size
    ], {
      cwd: projectPath,
      env: { ...process.env },
      timeout: 120000 // 2 minute timeout
    });

    proc.stdout.on('data', (data: Buffer) => {
      output += data.toString();
    });

    proc.stderr.on('data', (data: Buffer) => {
      errorOutput += data.toString();
    });

    proc.on('close', (code: number | null) => {
      // Clean up temp file
      try {
        if (fs.existsSync(promptFile)) {
          fs.unlinkSync(promptFile);
        }
      } catch {
        // Ignore cleanup errors
      }

      if (code === 0 && output.trim()) {
        resolve(output.trim());
      } else {
        console.warn('[BMAD] Claude generation failed:', errorOutput || `Exit code ${code}`);
        resolve(null);
      }
    });

    proc.on('error', (err: Error) => {
      console.error('[BMAD] Claude spawn error:', err);
      resolve(null);
    });
  });
}

/**
 * Find Claude CLI path
 */
function findClaudePath(): string | null {
  const possiblePaths = process.platform === 'win32'
    ? [
        path.join(process.env.HOME || '', 'AppData', 'Local', 'Programs', 'claude', 'claude.exe'),
        'claude'
      ]
    : [
        '/usr/local/bin/claude',
        '/opt/homebrew/bin/claude',
        path.join(process.env.HOME || '', '.local/bin/claude'),
        'claude'
      ];

  for (const p of possiblePaths) {
    if (p === 'claude' || fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

/**
 * Generate fallback content when Claude is unavailable
 */
function generateFallbackContent(artifactType: string, projectId: string, kb: ReturnType<typeof loadKnowledgeBase>): string {
  const agentConfig = artifactGenerator.getAgentConfig(artifactType);
  const title = agentConfig?.role || artifactType.replace('_', ' ').toUpperCase();
  const template = agentConfig?.artifactTemplate || '';
  
  let content = `# ${title}

> Generated by BMAD ${artifactType.toUpperCase()} Agent
> Project: ${projectId}
> Generated: ${new Date().toISOString()}
> Note: Generated using template - please review and fill in details

---

`;

  if (template) {
    // Process template with available context
    content += template
      .replace(/\[Write.*?\]/g, (match: string) => {
        if (kb.prd.length > 0) {
          return `*Based on PRD: ${kb.prd[0].slice(0, 200)}...*`;
        }
        return match;
      })
      .replace(/\[Describe.*?\]/g, (match: string) => {
        if (kb.readme) {
          return `*From README: ${kb.readme.slice(0, 200)}...*`;
        }
        return match;
      })
      .replace(/\[List.*?\]/g, '*[Requires manual input]*')
      .replace(/\[Document.*?\]/g, '*[Requires manual input]*');
  }

  // Add project context summary
  content += `\n\n---\n\n## Available Project Context\n\n`;
  
  if (kb.projectIndex) {
    content += `### Project Index\n`;
    content += `- **Name**: ${kb.projectIndex.name || 'Unknown'}\n`;
    content += `- **Tech Stack**: ${kb.projectIndex.techStack?.join(', ') || 'Not specified'}\n\n`;
  }

  if (kb.prd.length > 0) {
    content += `### PRD Documents: ${kb.prd.length} found\n\n`;
  }

  if (kb.requirements.length > 0) {
    content += `### Requirements: ${kb.requirements.length} found\n\n`;
  }

  if (kb.uiux.length > 0) {
    content += `### UI/UX Docs: ${kb.uiux.length} found\n\n`;
  }

  content += `\n*Run AI generation again with Claude CLI authenticated for full content.*`;

  return content;
}
