/**
 * Knowledge Base Document Writer
 *
 * Converts structured data (roadmap, context) into formatted markdown documents
 * and saves them to the knowledge base for vector search and Supabase sync.
 */

import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'fs';
import path from 'path';
import { EmbeddingService, EmbeddingStorageService, getEmbeddingConfig } from './embedding-service';

export interface RoadmapData {
  id: string;
  version: string;
  vision: string;
  targetAudience?: {
    primary?: string;
    secondary?: string;
    personas?: Array<{ name: string; description: string }>;
  };
  phases?: Array<{
    id: string;
    name: string;
    description: string;
    duration?: string;
    objectives?: string[];
  }>;
  features?: Array<{
    id: string;
    title: string;
    description: string;
    rationale?: string;
    phase?: string;
    priority?: string;
    user_stories?: string[];
    acceptance_criteria?: string[];
    technical_notes?: string[];
  }>;
  status: string;
  competitorAnalysis?: {
    competitors?: Array<{
      name: string;
      strengths?: string[];
      weaknesses?: string[];
      opportunities?: string[];
    }>;
    insights?: string[];
  };
  metadata?: {
    created_at?: string;
    updated_at?: string;
  };
}

export interface ProjectContext {
  techStack?: string[];
  structure?: Record<string, unknown>;
  dependencies?: Record<string, unknown>;
  configuration?: Record<string, unknown>;
  git?: Record<string, unknown>;
}

/**
 * Convert roadmap data to formatted markdown for knowledge base
 */
export function roadmapToMarkdown(roadmap: RoadmapData): string {
  const lines: string[] = [];

  // Header
  lines.push('# Product Roadmap');
  lines.push('');
  lines.push(`**Version:** ${roadmap.version}`);
  lines.push(`**Status:** ${roadmap.status}`);
  if (roadmap.metadata?.updated_at) {
    lines.push(`**Last Updated:** ${new Date(roadmap.metadata.updated_at).toLocaleDateString()}`);
  }
  lines.push('');

  // Vision
  lines.push('## Vision');
  lines.push('');
  lines.push(roadmap.vision);
  lines.push('');

  // Target Audience
  if (roadmap.targetAudience) {
    lines.push('## Target Audience');
    lines.push('');

    if (roadmap.targetAudience.primary) {
      lines.push('### Primary Audience');
      lines.push('');
      lines.push(roadmap.targetAudience.primary);
      lines.push('');
    }

    if (roadmap.targetAudience.secondary) {
      lines.push('### Secondary Audience');
      lines.push('');
      lines.push(roadmap.targetAudience.secondary);
      lines.push('');
    }

    if (roadmap.targetAudience.personas && roadmap.targetAudience.personas.length > 0) {
      lines.push('### User Personas');
      lines.push('');
      lines.push(...roadmap.targetAudience.personas.flatMap(persona => [
        `#### ${persona.name}`,
        '',
        persona.description,
        ''
      ]));
    }
  }

  // Phases
  if (roadmap.phases && roadmap.phases.length > 0) {
    lines.push('## Development Phases');
    lines.push('');

    roadmap.phases.forEach(phase => {
      lines.push(`### ${phase.name}`);
      lines.push('');
      lines.push(phase.description);
      lines.push('');

      if (phase.duration) {
        lines.push(`**Duration:** ${phase.duration}`);
        lines.push('');
      }

      if (phase.objectives && phase.objectives.length > 0) {
        lines.push('**Objectives:**');
        lines.push('');
        phase.objectives.forEach(obj => {
          lines.push(`- ${obj}`);
        });
        lines.push('');
      }
    });
  }

  // Features
  if (roadmap.features && roadmap.features.length > 0) {
    lines.push('## Features');
    lines.push('');

    // Group by phase if available
    const featuresByPhase = roadmap.features.reduce((acc, feature) => {
      const phase = feature.phase || 'Unassigned';
      if (!acc[phase]) acc[phase] = [];
      acc[phase].push(feature);
      return acc;
    }, {} as Record<string, typeof roadmap.features>);

    Object.entries(featuresByPhase).forEach(([phase, features]) => {
      if (phase !== 'Unassigned') {
        lines.push(`### Phase: ${phase}`);
        lines.push('');
      }

      features.forEach(feature => {
        lines.push(`#### ${feature.title}`);
        lines.push('');

        if (feature.priority) {
          lines.push(`**Priority:** ${feature.priority}`);
          lines.push('');
        }

        lines.push(feature.description);
        lines.push('');

        if (feature.rationale) {
          lines.push('**Rationale:**');
          lines.push('');
          lines.push(feature.rationale);
          lines.push('');
        }

        if (feature.user_stories && feature.user_stories.length > 0) {
          lines.push('**User Stories:**');
          lines.push('');
          feature.user_stories.forEach(story => {
            lines.push(`- ${story}`);
          });
          lines.push('');
        }

        if (feature.acceptance_criteria && feature.acceptance_criteria.length > 0) {
          lines.push('**Acceptance Criteria:**');
          lines.push('');
          feature.acceptance_criteria.forEach(criteria => {
            lines.push(`- [ ] ${criteria}`);
          });
          lines.push('');
        }

        if (feature.technical_notes && feature.technical_notes.length > 0) {
          lines.push('**Technical Notes:**');
          lines.push('');
          feature.technical_notes.forEach(note => {
            lines.push(`- ${note}`);
          });
          lines.push('');
        }
      });
    });
  }

  // Competitor Analysis
  if (roadmap.competitorAnalysis) {
    lines.push('## Competitor Analysis');
    lines.push('');

    if (roadmap.competitorAnalysis.competitors && roadmap.competitorAnalysis.competitors.length > 0) {
      roadmap.competitorAnalysis.competitors.forEach(competitor => {
        lines.push(`### ${competitor.name}`);
        lines.push('');

        if (competitor.strengths && competitor.strengths.length > 0) {
          lines.push('**Strengths:**');
          lines.push('');
          competitor.strengths.forEach(s => lines.push(`- ${s}`));
          lines.push('');
        }

        if (competitor.weaknesses && competitor.weaknesses.length > 0) {
          lines.push('**Weaknesses:**');
          lines.push('');
          competitor.weaknesses.forEach(w => lines.push(`- ${w}`));
          lines.push('');
        }

        if (competitor.opportunities && competitor.opportunities.length > 0) {
          lines.push('**Opportunities:**');
          lines.push('');
          competitor.opportunities.forEach(o => lines.push(`- ${o}`));
          lines.push('');
        }
      });
    }

    if (roadmap.competitorAnalysis.insights && roadmap.competitorAnalysis.insights.length > 0) {
      lines.push('### Key Insights');
      lines.push('');
      roadmap.competitorAnalysis.insights.forEach(insight => {
        lines.push(`- ${insight}`);
      });
      lines.push('');
    }
  }

  return lines.join('\n');
}

/**
 * Convert project context to formatted markdown for knowledge base
 */
export function contextToMarkdown(context: ProjectContext, projectName: string): string {
  const lines: string[] = [];

  // Header
  lines.push(`# Project Context: ${projectName}`);
  lines.push('');
  lines.push(`**Generated:** ${new Date().toLocaleDateString()}`);
  lines.push('');

  // Tech Stack
  if (context.techStack && context.techStack.length > 0) {
    lines.push('## Technology Stack');
    lines.push('');
    context.techStack.forEach(tech => {
      lines.push(`- ${tech}`);
    });
    lines.push('');
  }

  // Dependencies
  if (context.dependencies && Object.keys(context.dependencies).length > 0) {
    lines.push('## Dependencies');
    lines.push('');

    try {
      const deps = context.dependencies as Record<string, unknown>;
      Object.entries(deps).forEach(([name, version]) => {
        lines.push(`- **${name}**: ${version}`);
      });
      lines.push('');
    } catch {
      lines.push('Dependencies information available in project_index.json');
      lines.push('');
    }
  }

  // Project Structure
  if (context.structure && Object.keys(context.structure).length > 0) {
    lines.push('## Project Structure');
    lines.push('');
    lines.push('```');

    try {
      const structure = context.structure as Record<string, unknown>;
      lines.push(JSON.stringify(structure, null, 2));
    } catch {
      lines.push('Structure information available in project_index.json');
    }

    lines.push('```');
    lines.push('');
  }

  // Configuration
  if (context.configuration && Object.keys(context.configuration).length > 0) {
    lines.push('## Configuration');
    lines.push('');

    try {
      const config = context.configuration as Record<string, unknown>;
      Object.entries(config).forEach(([key, value]) => {
        lines.push(`### ${key}`);
        lines.push('');
        if (typeof value === 'string') {
          lines.push(value);
        } else {
          lines.push('```json');
          lines.push(JSON.stringify(value, null, 2));
          lines.push('```');
        }
        lines.push('');
      });
    } catch {
      lines.push('Configuration information available in project_index.json');
      lines.push('');
    }
  }

  // Git Information
  if (context.git && Object.keys(context.git).length > 0) {
    lines.push('## Git Information');
    lines.push('');

    try {
      const git = context.git as Record<string, unknown>;
      if (git.branch) {
        lines.push(`**Current Branch:** ${git.branch}`);
      }
      if (git.remote) {
        lines.push(`**Remote:** ${git.remote}`);
      }
      if (git.lastCommit) {
        lines.push(`**Last Commit:** ${git.lastCommit}`);
      }
      lines.push('');
    } catch {
      lines.push('Git information available in project_index.json');
      lines.push('');
    }
  }

  return lines.join('\n');
}

/**
 * Save roadmap as markdown document to knowledge base
 */
export function saveRoadmapToKB(roadmap: RoadmapData, projectPath: string): void {
  const kbPath = path.join(projectPath, 'docs', 'knowledge_base', 'prd');

  // Ensure directory exists
  if (!existsSync(kbPath)) {
    mkdirSync(kbPath, { recursive: true });
  }

  const markdown = roadmapToMarkdown(roadmap);
  const filePath = path.join(kbPath, 'ROADMAP.md');

  writeFileSync(filePath, markdown, 'utf-8');
}

/**
 * Save project context as markdown document to knowledge base
 */
export function saveContextToKB(context: ProjectContext, projectPath: string, projectName: string): void {
  const kbPath = path.join(projectPath, 'docs', 'knowledge_base', 'requirements');

  // Ensure directory exists
  if (!existsSync(kbPath)) {
    mkdirSync(kbPath, { recursive: true });
  }

  const markdown = contextToMarkdown(context, projectName);
  const filePath = path.join(kbPath, 'PROJECT_CONTEXT.md');

  writeFileSync(filePath, markdown, 'utf-8');
}

/**
 * Generate and store embeddings for a KB document
 */
export async function generateAndStoreEmbeddings(
  category: string,
  title: string,
  filePath: string,
  projectId: string,
  supabaseUrl?: string,
  supabaseKey?: string
): Promise<{ success: boolean; chunkCount?: number; error?: string }> {
  try {
    // Get embedding configuration
    const embeddingConfig = getEmbeddingConfig();
    if (!embeddingConfig) {
      return { success: false, error: 'No embedding provider configured (OPENAI_API_KEY or ANTHROPIC_API_KEY required)' };
    }

    // Read markdown content
    if (!existsSync(filePath)) {
      return { success: false, error: 'File not found' };
    }

    const content = readFileSync(filePath, 'utf-8');

    // Generate embeddings
    const embeddingService = new EmbeddingService(embeddingConfig);
    const embeddedChunks = await embeddingService.processDocument(content);

    // Store in Supabase (if configured)
    if (supabaseUrl && supabaseKey) {
      const storageService = new EmbeddingStorageService(supabaseUrl, supabaseKey, projectId);
      const result = await storageService.storeDocument(
        category,
        title,
        content,
        filePath,
        embeddedChunks
      );

      return {
        success: true,
        chunkCount: result.chunkCount
      };
    }

    return {
      success: true,
      chunkCount: embeddedChunks.length
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Save roadmap to KB and generate embeddings
 */
export async function saveRoadmapToKBWithEmbeddings(
  roadmap: RoadmapData,
  projectPath: string,
  projectId: string,
  supabaseUrl?: string,
  supabaseKey?: string
): Promise<void> {
  // Save markdown first
  saveRoadmapToKB(roadmap, projectPath);

  // Generate and store embeddings (non-blocking)
  const filePath = path.join(projectPath, 'docs', 'knowledge_base', 'prd', 'ROADMAP.md');
  generateAndStoreEmbeddings('prd', 'ROADMAP', filePath, projectId, supabaseUrl, supabaseKey)
    .catch(error => {
      console.error('[KB Writer] Failed to generate embeddings for roadmap:', error);
    });
}

/**
 * Save context to KB and generate embeddings
 */
export async function saveContextToKBWithEmbeddings(
  context: ProjectContext,
  projectPath: string,
  projectName: string,
  projectId: string,
  supabaseUrl?: string,
  supabaseKey?: string
): Promise<void> {
  // Save markdown first
  saveContextToKB(context, projectPath, projectName);

  // Generate and store embeddings (non-blocking)
  const filePath = path.join(projectPath, 'docs', 'knowledge_base', 'requirements', 'PROJECT_CONTEXT.md');
  generateAndStoreEmbeddings('requirements', 'PROJECT_CONTEXT', filePath, projectId, supabaseUrl, supabaseKey)
    .catch(error => {
      console.error('[KB Writer] Failed to generate embeddings for context:', error);
    });
}
