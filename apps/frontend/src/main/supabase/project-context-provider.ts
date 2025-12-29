/**
 * Project Context Provider
 * 
 * CRITICAL: This service ensures the agent ALWAYS has access to project context
 * before starting any task. It automatically loads:
 * - Knowledge Base documents (PRD, requirements, architecture, etc.)
 * - Project tech stack and structure
 * - BMAD artifacts and decisions
 * - Relevant skills for the task domain
 * 
 * The agent should NEVER work without this context.
 */

import * as fs from 'fs';
import * as path from 'path';
import { agentContextService, TaskDomain, type AgentContext } from './agent-context-service';
import { ANTHROPIC_SKILLS, getSkillsByDomain } from './anthropic-skills';
import { isSupabaseConfigured, getSupabaseConfig } from './config';

export interface ProjectContext {
  projectId: string;
  projectPath: string;
  projectName: string;
  
  // Knowledge Base - ALWAYS loaded
  knowledgeBase: {
    prd: string | null;
    requirements: string | null;
    architecture: string | null;
    dataModels: string | null;
    uiux: string | null;
    decisions: string[];
    bmadArtifacts: string[];
  };
  
  // Project Structure
  techStack: string[];
  structure: {
    mainDirectories: string[];
    keyFiles: string[];
  };
  
  // Task-specific context
  taskContext?: {
    domain: TaskDomain;
    relevantSkills: string[];
    relevantFiles: string[];
  };

  // Supabase-sourced context (when available)
  supabaseContext?: AgentContext;
}

export interface ContextLoadOptions {
  taskId?: string;
  taskTitle?: string;
  taskDescription?: string;
  filePaths?: string[];
  forceRefresh?: boolean;
}

class ProjectContextProvider {
  private contextCache: Map<string, { context: ProjectContext; timestamp: number }> = new Map();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  /**
   * Load complete project context - MUST be called before agent starts working
   */
  async loadProjectContext(
    projectId: string,
    projectPath: string,
    options: ContextLoadOptions = {}
  ): Promise<ProjectContext> {
    // Check cache first (unless force refresh)
    if (!options.forceRefresh) {
      const cached = this.contextCache.get(projectId);
      if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
        console.log('[ProjectContext] Using cached context for:', projectId);
        
        // If task-specific, add task context to cached base
        if (options.taskTitle) {
          return await this.addTaskContext(cached.context, options);
        }
        return cached.context;
      }
    }

    console.log('[ProjectContext] Loading fresh context for:', projectId);

    const context: ProjectContext = {
      projectId,
      projectPath,
      projectName: path.basename(projectPath),
      knowledgeBase: {
        prd: null,
        requirements: null,
        architecture: null,
        dataModels: null,
        uiux: null,
        decisions: [],
        bmadArtifacts: [],
      },
      techStack: [],
      structure: {
        mainDirectories: [],
        keyFiles: [],
      },
    };

    // Load Knowledge Base - CRITICAL
    await this.loadKnowledgeBase(context);

    // Load Project Index
    await this.loadProjectIndex(context);

    // Load BMAD Artifacts
    await this.loadBMADArtifacts(context);

    // Cache the context
    this.contextCache.set(projectId, {
      context,
      timestamp: Date.now(),
    });

    // Add task-specific context if provided
    if (options.taskTitle) {
      return await this.addTaskContext(context, options);
    }

    return context;
  }

  /**
   * Load Knowledge Base documents
   */
  private async loadKnowledgeBase(context: ProjectContext): Promise<void> {
    const kbPath = path.join(context.projectPath, 'docs', 'knowledge_base');
    
    if (!fs.existsSync(kbPath)) {
      console.log('[ProjectContext] No knowledge_base directory found');
      return;
    }

    // Load PRD
    const prdPath = path.join(kbPath, 'prd');
    if (fs.existsSync(prdPath)) {
      const prdFiles = fs.readdirSync(prdPath).filter(f => f.endsWith('.md'));
      if (prdFiles.length > 0) {
        context.knowledgeBase.prd = fs.readFileSync(
          path.join(prdPath, prdFiles[0]), 
          'utf-8'
        );
      }
    }

    // Load Requirements
    const reqPath = path.join(kbPath, 'requirements');
    if (fs.existsSync(reqPath)) {
      const reqFiles = fs.readdirSync(reqPath).filter(f => f.endsWith('.md'));
      if (reqFiles.length > 0) {
        context.knowledgeBase.requirements = fs.readFileSync(
          path.join(reqPath, reqFiles[0]), 
          'utf-8'
        );
      }
    }

    // Load Architecture/Decisions
    const decisionsPath = path.join(kbPath, 'decisions');
    if (fs.existsSync(decisionsPath)) {
      const decisionFiles = fs.readdirSync(decisionsPath).filter(f => f.endsWith('.md'));
      context.knowledgeBase.decisions = decisionFiles.map(f => 
        fs.readFileSync(path.join(decisionsPath, f), 'utf-8')
      );
      
      // First decision file is usually the architecture doc
      if (context.knowledgeBase.decisions.length > 0) {
        context.knowledgeBase.architecture = context.knowledgeBase.decisions[0];
      }
    }

    // Load Data Models
    const dataPath = path.join(kbPath, 'data');
    if (fs.existsSync(dataPath)) {
      const dataFiles = fs.readdirSync(dataPath).filter(f => f.endsWith('.md'));
      if (dataFiles.length > 0) {
        context.knowledgeBase.dataModels = fs.readFileSync(
          path.join(dataPath, dataFiles[0]), 
          'utf-8'
        );
      }
    }

    // Load UI/UX
    const uiPath = path.join(kbPath, 'ui-ux');
    if (fs.existsSync(uiPath)) {
      const uiFiles = fs.readdirSync(uiPath).filter(f => f.endsWith('.md'));
      if (uiFiles.length > 0) {
        context.knowledgeBase.uiux = fs.readFileSync(
          path.join(uiPath, uiFiles[0]), 
          'utf-8'
        );
      }
    }

    console.log('[ProjectContext] Loaded KB:', {
      hasPRD: !!context.knowledgeBase.prd,
      hasRequirements: !!context.knowledgeBase.requirements,
      hasArchitecture: !!context.knowledgeBase.architecture,
      hasDataModels: !!context.knowledgeBase.dataModels,
      hasUIUX: !!context.knowledgeBase.uiux,
      decisionsCount: context.knowledgeBase.decisions.length,
    });
  }

  /**
   * Load Project Index (tech stack, structure)
   */
  private async loadProjectIndex(context: ProjectContext): Promise<void> {
    const indexPath = path.join(context.projectPath, '.xaheen', 'project_index.json');
    
    if (!fs.existsSync(indexPath)) {
      console.log('[ProjectContext] No project_index.json found');
      return;
    }

    try {
      const indexContent = fs.readFileSync(indexPath, 'utf-8');
      const index = JSON.parse(indexContent);

      context.techStack = index.techStack || [];
      
      if (index.structure) {
        context.structure.mainDirectories = (index.structure.directories || []).slice(0, 20);
        context.structure.keyFiles = (index.structure.files || [])
          .filter((f: string) => 
            f.endsWith('package.json') || 
            f.endsWith('tsconfig.json') ||
            f.includes('config') ||
            f.endsWith('.env.example')
          )
          .slice(0, 20);
      }

      console.log('[ProjectContext] Loaded project index:', {
        techStackCount: context.techStack.length,
        directoriesCount: context.structure.mainDirectories.length,
      });
    } catch (err) {
      console.error('[ProjectContext] Error loading project index:', err);
    }
  }

  /**
   * Load BMAD Artifacts
   */
  private async loadBMADArtifacts(context: ProjectContext): Promise<void> {
    const bmadPath = path.join(context.projectPath, '.xaheen', 'bmad', 'artifacts');
    
    if (!fs.existsSync(bmadPath)) {
      return;
    }

    try {
      const indexPath = path.join(bmadPath, 'index.json');
      if (!fs.existsSync(indexPath)) return;

      const indexContent = fs.readFileSync(indexPath, 'utf-8');
      const index = JSON.parse(indexContent);

      for (const artifact of index.artifacts || []) {
        if (artifact.status === 'completed' || artifact.status === 'approved') {
          const artifactPath = path.join(bmadPath, `${artifact.id}.json`);
          if (fs.existsSync(artifactPath)) {
            const artifactContent = fs.readFileSync(artifactPath, 'utf-8');
            const artifactData = JSON.parse(artifactContent);
            if (artifactData.content) {
              context.knowledgeBase.bmadArtifacts.push(
                `## ${artifact.type}: ${artifact.title}\n\n${artifactData.content}`
              );
            }
          }
        }
      }

      console.log('[ProjectContext] Loaded BMAD artifacts:', context.knowledgeBase.bmadArtifacts.length);
    } catch (err) {
      console.error('[ProjectContext] Error loading BMAD artifacts:', err);
    }
  }

  /**
   * Add task-specific context with Supabase integration
   *
   * Tries to fetch context from Supabase first (skills, LSP, KB docs),
   * falls back to local skills if Supabase isn't configured.
   */
  private async addTaskContext(
    baseContext: ProjectContext,
    options: ContextLoadOptions
  ): Promise<ProjectContext> {
    const context = { ...baseContext };

    // Detect domain
    const taskText = `${options.taskTitle || ''} ${options.taskDescription || ''}`.toLowerCase();
    const domain = this.detectDomain(taskText, options.filePaths);

    // Get local skills as fallback
    const domainSkills = getSkillsByDomain(domain);

    context.taskContext = {
      domain,
      relevantSkills: domainSkills.map(s => s.name),
      relevantFiles: options.filePaths || [],
    };

    // Try to fetch enhanced context from Supabase
    if (isSupabaseConfigured()) {
      try {
        const config = getSupabaseConfig();
        if (config) {
          // Initialize agentContextService if not already done
          await agentContextService.initialize({
            supabaseUrl: config.url,
            supabaseKey: config.anonKey,
            projectId: baseContext.projectId,
          });

          // Build context for the task
          const supabaseContext = await agentContextService.buildContextForTask({
            taskId: options.taskId || 'unknown',
            title: options.taskTitle || '',
            description: options.taskDescription,
            domain,
            filePaths: options.filePaths,
          });

          // Only use Supabase context if it has meaningful data
          if (supabaseContext.skills.length > 0 ||
              supabaseContext.lspData.length > 0 ||
              supabaseContext.kbDocuments.length > 0) {
            context.supabaseContext = supabaseContext;
            console.log('[ProjectContext] Supabase context loaded:', {
              skills: supabaseContext.skills.length,
              lsp: supabaseContext.lspData.length,
              kb: supabaseContext.kbDocuments.length,
            });
          }
        }
      } catch (err) {
        // Supabase context is optional - log and continue with local context
        console.warn('[ProjectContext] Failed to load Supabase context:', err);
      }
    }

    return context;
  }

  /**
   * Detect task domain from text and files
   */
  private detectDomain(text: string, files?: string[]): TaskDomain {
    const filePaths = files || [];
    
    // Check file paths
    const hasReactFiles = filePaths.some(f => f.includes('/components/') || f.endsWith('.tsx'));
    const hasApiFiles = filePaths.some(f => f.includes('/api/') || f.includes('/routes/'));
    const hasDbFiles = filePaths.some(f => f.includes('prisma') || f.includes('schema'));
    const hasTestFiles = filePaths.some(f => f.includes('.test.') || f.includes('.spec.'));

    if (text.includes('frontend') || text.includes('ui') || text.includes('component') || hasReactFiles) {
      return 'frontend';
    }
    if (text.includes('backend') || text.includes('api') || text.includes('server') || hasApiFiles) {
      return 'backend';
    }
    if (text.includes('database') || text.includes('schema') || hasDbFiles) {
      return 'database';
    }
    if (text.includes('test') || hasTestFiles) {
      return 'testing';
    }
    if (text.includes('deploy') || text.includes('ci/cd') || text.includes('docker')) {
      return 'devops';
    }

    return 'general';
  }

  /**
   * Format context as system prompt for agent
   * This is the CRITICAL output that gets injected into agent prompts
   */
  formatAsSystemPrompt(context: ProjectContext): string {
    const sections: string[] = [];

    // Project Overview
    sections.push(`# Project Context: ${context.projectName}

You are working on "${context.projectName}". Before making any changes, you MUST understand the project context below.

**IMPORTANT**: Always refer to this context when making decisions. Do not make assumptions that contradict this documentation.`);

    // Tech Stack
    if (context.techStack.length > 0) {
      sections.push(`## Tech Stack
${context.techStack.join(', ')}`);
    }

    // PRD (Product Requirements)
    if (context.knowledgeBase.prd) {
      const truncatedPrd = context.knowledgeBase.prd.slice(0, 3000);
      sections.push(`## Product Requirements Document

${truncatedPrd}${context.knowledgeBase.prd.length > 3000 ? '\n\n[Truncated for context window]' : ''}`);
    }

    // Requirements
    if (context.knowledgeBase.requirements) {
      const truncatedReq = context.knowledgeBase.requirements.slice(0, 2000);
      sections.push(`## Requirements Specification

${truncatedReq}${context.knowledgeBase.requirements.length > 2000 ? '\n\n[Truncated for context window]' : ''}`);
    }

    // Architecture
    if (context.knowledgeBase.architecture) {
      const truncatedArch = context.knowledgeBase.architecture.slice(0, 2000);
      sections.push(`## Architecture

${truncatedArch}${context.knowledgeBase.architecture.length > 2000 ? '\n\n[Truncated for context window]' : ''}`);
    }

    // Data Models
    if (context.knowledgeBase.dataModels) {
      const truncatedData = context.knowledgeBase.dataModels.slice(0, 1500);
      sections.push(`## Data Models

${truncatedData}${context.knowledgeBase.dataModels.length > 1500 ? '\n\n[Truncated for context window]' : ''}`);
    }

    // UI/UX Guidelines
    if (context.knowledgeBase.uiux) {
      const truncatedUI = context.knowledgeBase.uiux.slice(0, 1500);
      sections.push(`## UI/UX Guidelines

${truncatedUI}${context.knowledgeBase.uiux.length > 1500 ? '\n\n[Truncated for context window]' : ''}`);
    }

    // BMAD Artifacts
    if (context.knowledgeBase.bmadArtifacts.length > 0) {
      const bmadContent = context.knowledgeBase.bmadArtifacts
        .map(a => a.slice(0, 1000))
        .join('\n\n---\n\n');
      sections.push(`## BMAD Artifacts

${bmadContent}`);
    }

    // Architecture Decisions
    if (context.knowledgeBase.decisions.length > 1) {
      const decisionsContent = context.knowledgeBase.decisions
        .slice(1) // Skip first (already shown as architecture)
        .map(d => d.slice(0, 800))
        .join('\n\n---\n\n');
      sections.push(`## Architecture Decision Records

${decisionsContent}`);
    }

    // Task-specific context: prefer Supabase, fall back to local
    if (context.supabaseContext) {
      // Use Supabase-sourced context (skills with relevance, LSP, KB)
      const supabase = context.supabaseContext;

      // Skills from Supabase (ranked by relevance)
      if (supabase.skills.length > 0) {
        const skillsContent = supabase.skills
          .filter(s => s.relevance >= 0.7)
          .slice(0, 5)
          .map(s => `### ${s.name} (${Math.round(s.relevance * 100)}% relevant)\n${s.content.slice(0, 400)}`)
          .join('\n\n');
        if (skillsContent) {
          sections.push(`## Applicable Skills (from Supabase)

${skillsContent}`);
        }
      }

      // LSP data (code symbols, definitions)
      if (supabase.lspData.length > 0) {
        const lspContent = supabase.lspData
          .slice(0, 15)
          .map(l => `- ${l.type}: \`${l.name}\` (${l.language})${l.filePath ? ` in ${l.filePath}` : ''}`)
          .join('\n');
        sections.push(`## Relevant Code Symbols

${lspContent}`);
      }

      // KB documents from Supabase
      if (supabase.kbDocuments.length > 0) {
        const kbContent = supabase.kbDocuments
          .slice(0, 3)
          .map(d => `### ${d.title} (${d.category})\n${d.content.slice(0, 400)}${d.content.length > 400 ? '...' : ''}`)
          .join('\n\n');
        sections.push(`## Related Knowledge Base Entries

${kbContent}`);
      }
    } else if (context.taskContext) {
      // Fall back to local skills
      const skills = getSkillsByDomain(context.taskContext.domain);
      if (skills.length > 0) {
        const skillsContent = skills
          .slice(0, 3)
          .map(s => `### ${s.name}\n${s.description}\n\nKey capabilities:\n${s.content.slice(0, 500)}`)
          .join('\n\n');
        sections.push(`## Applicable Skills for ${context.taskContext.domain}

${skillsContent}`);
      }
    }

    // Project Structure
    if (context.structure.mainDirectories.length > 0) {
      sections.push(`## Project Structure

Main directories:
${context.structure.mainDirectories.slice(0, 10).map(d => `- ${d}`).join('\n')}`);
    }

    return sections.join('\n\n---\n\n');
  }

  /**
   * Get context summary (shorter version for quick reference)
   */
  getContextSummary(context: ProjectContext): string {
    const supabaseStatus = context.supabaseContext
      ? `Skills: ${context.supabaseContext.skills.length}, LSP: ${context.supabaseContext.lspData.length}, KB: ${context.supabaseContext.kbDocuments.length}`
      : 'Not configured';

    return `Project: ${context.projectName}
Tech Stack: ${context.techStack.slice(0, 5).join(', ')}
Has PRD: ${!!context.knowledgeBase.prd}
Has Requirements: ${!!context.knowledgeBase.requirements}
Has Architecture: ${!!context.knowledgeBase.architecture}
BMAD Artifacts: ${context.knowledgeBase.bmadArtifacts.length}
Task Domain: ${context.taskContext?.domain || 'general'}
Supabase Context: ${supabaseStatus}`;
  }

  /**
   * Clear cache for a project
   */
  clearCache(projectId?: string): void {
    if (projectId) {
      this.contextCache.delete(projectId);
    } else {
      this.contextCache.clear();
    }
  }
}

// Export singleton
export const projectContextProvider = new ProjectContextProvider();
