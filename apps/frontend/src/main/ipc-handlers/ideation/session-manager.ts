/**
 * Ideation session CRUD operations
 */

import path from 'path';
import type { IpcMainInvokeEvent } from 'electron';
import { AUTO_BUILD_PATHS } from '../../../shared/constants';
import type { IPCResult, IdeationSession, Idea } from '../../../shared/types';
import { projectStore } from '../../project-store';
import { transformIdeaFromSnakeCase } from './transformers';
import { readIdeationFile, readAgentIdeationItems, type RawAgentIdeationItem } from './file-utils';
import type { RawIdea } from './types';

/**
 * Convert agent ideation item to RawIdea format for transformation
 */
function agentItemToRawIdea(item: RawAgentIdeationItem): RawIdea {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    description: item.description,
    rationale: item.rationale || item.description,
    status: item.status,
    category: item.category,
    severity: item.severity,
    affected_files: item.affected_files || item.affectedFiles,
    affectedFiles: item.affectedFiles || item.affected_files,
    estimated_effort: item.estimated_effort || item.estimatedEffort,
    estimatedEffort: item.estimatedEffort || item.estimated_effort,
    source: item.source,
    discovered_in_task: item.discovered_in_task || item.discoveredInTask,
    discoveredInTask: item.discoveredInTask || item.discovered_in_task,
    discovered_by_agent: item.discovered_by_agent || item.discoveredByAgent,
    discoveredByAgent: item.discoveredByAgent || item.discovered_by_agent,
    discovered_at: item.discovered_at || item.discoveredAt,
    discoveredAt: item.discoveredAt || item.discovered_at,
    fixed_by: item.fixed_by || item.fixedBy,
    fixedBy: item.fixedBy || item.fixed_by,
    created_at: item.created_at || item.createdAt
  };
}

/**
 * Merge AI-generated ideas with agent-discovered items
 * Agent items are added to the end, avoiding duplicates by ID
 */
function mergeIdeas(aiIdeas: Idea[], agentItems: RawAgentIdeationItem[]): Idea[] {
  const existingIds = new Set(aiIdeas.map(idea => idea.id));
  const agentIdeas: Idea[] = [];

  for (const item of agentItems) {
    if (!existingIds.has(item.id)) {
      const rawIdea = agentItemToRawIdea(item);
      agentIdeas.push(transformIdeaFromSnakeCase(rawIdea));
    }
  }

  return [...aiIdeas, ...agentIdeas];
}

/**
 * Get ideation session for a project
 * Merges AI-generated ideation with agent-discovered items
 */
export async function getIdeationSession(
  _event: IpcMainInvokeEvent,
  projectId: string
): Promise<IPCResult<IdeationSession | null>> {
  const project = projectStore.getProject(projectId);
  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  const ideationPath = path.join(
    project.path,
    AUTO_BUILD_PATHS.IDEATION_DIR,
    AUTO_BUILD_PATHS.IDEATION_FILE
  );

  const rawIdeation = readIdeationFile(ideationPath);

  // Read agent-discovered ideation items
  const agentItems = readAgentIdeationItems(project.path);

  // If no AI-generated ideation and no agent items, return null
  if (!rawIdeation && agentItems.length === 0) {
    return { success: true, data: null };
  }

  try {
    // Transform snake_case to camelCase for frontend
    const enabledTypes = rawIdeation
      ? (rawIdeation.config?.enabled_types || rawIdeation.config?.enabledTypes || []) as unknown[]
      : [];

    // Transform AI-generated ideas
    const aiIdeas = rawIdeation
      ? (rawIdeation.ideas || []).map(idea => transformIdeaFromSnakeCase(idea))
      : [];

    // Merge with agent-discovered items
    const mergedIdeas = mergeIdeas(aiIdeas, agentItems);

    const session: IdeationSession = {
      id: rawIdeation?.id || `ideation-${Date.now()}`,
      projectId,
      config: {
        enabledTypes: enabledTypes as IdeationSession['config']['enabledTypes'],
        includeRoadmapContext: rawIdeation?.config?.include_roadmap_context ?? rawIdeation?.config?.includeRoadmapContext ?? true,
        includeKanbanContext: rawIdeation?.config?.include_kanban_context ?? rawIdeation?.config?.includeKanbanContext ?? true,
        maxIdeasPerType: rawIdeation?.config?.max_ideas_per_type || rawIdeation?.config?.maxIdeasPerType || 5
      },
      ideas: mergedIdeas,
      projectContext: {
        existingFeatures: rawIdeation?.project_context?.existing_features || rawIdeation?.projectContext?.existingFeatures || [],
        techStack: rawIdeation?.project_context?.tech_stack || rawIdeation?.projectContext?.techStack || [],
        targetAudience: rawIdeation?.project_context?.target_audience || rawIdeation?.projectContext?.targetAudience,
        plannedFeatures: rawIdeation?.project_context?.planned_features || rawIdeation?.projectContext?.plannedFeatures || []
      },
      generatedAt: rawIdeation?.generated_at ? new Date(rawIdeation.generated_at) : new Date(),
      updatedAt: rawIdeation?.updated_at ? new Date(rawIdeation.updated_at) : new Date()
    };

    return { success: true, data: session };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to read ideation'
    };
  }
}
