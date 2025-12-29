/**
 * Ideation Sync Service
 *
 * Syncs ideation items and task retrospectives to Supabase for:
 * - Cross-project learning and context
 * - Historical analysis and insights
 * - Agent knowledge base enrichment
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import type { Idea, IdeationFixedBy, AgentDiscoveryMeta } from '../../shared/types';
import { getEmbeddingService } from '../embedding-service';

interface IdeationSyncConfig {
  supabaseUrl: string;
  supabaseKey: string;
  projectId: string;
  projectPath: string;
}

interface RetrospectiveData {
  taskId: string;
  taskName?: string;
  duration?: string;
  qaIterations?: number;
  filesModified?: number;
  whatWasDone?: string[];
  designDecisions?: Array<{ decision: string; rationale: string }>;
  infrastructureDecisions?: Array<{ decision: string; rationale: string }>;
  criticalDecisions?: Array<{ decision: string; rationale: string }>;
  standardsFollowed?: string[];
  rulesBroken?: Array<{ rule: string; reason: string }>;
  constraintsEncountered?: string[];
  issuesEncountered?: string[];
  whatCouldBeBetter?: string[];
  acceptanceCriteria?: Array<{ criterion: string; status: string; evidence?: string }>;
  vulnerabilitiesFixed?: string[];
  futureSuggestions?: string[];
  nextSteps?: string[];
  codebaseInsights?: string[];
}

interface SyncResult {
  success: boolean;
  synced: {
    ideationItems: number;
    retrospectives: number;
  };
  errors: string[];
}

class IdeationSyncService {
  private client: SupabaseClient | null = null;
  private config: IdeationSyncConfig | null = null;
  private supabaseProjectId: string | null = null;

  /**
   * Initialize the sync service
   */
  async initialize(config: IdeationSyncConfig): Promise<void> {
    this.config = config;
    this.client = createClient(config.supabaseUrl, config.supabaseKey);

    // Get or create Supabase project
    await this.ensureProject();
    console.log('[IdeationSync] Initialized for project:', config.projectId);
  }

  /**
   * Ensure project exists in Supabase
   */
  private async ensureProject(): Promise<void> {
    if (!this.client || !this.config) return;

    const { data, error } = await this.client
      .from('projects')
      .select('id')
      .eq('external_id', this.config.projectId)
      .single();

    if (error || !data) {
      const { data: newProject } = await this.client
        .from('projects')
        .insert({
          external_id: this.config.projectId,
          name: path.basename(this.config.projectPath)
        })
        .select('id')
        .single();

      this.supabaseProjectId = newProject?.id;
    } else {
      this.supabaseProjectId = data.id;
    }
  }

  /**
   * Sync all ideation data (items + retrospectives)
   */
  async syncAll(): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      synced: { ideationItems: 0, retrospectives: 0 },
      errors: []
    };

    try {
      // Sync ideation items
      const itemsResult = await this.syncIdeationItems();
      result.synced.ideationItems = itemsResult.count;
      result.errors.push(...itemsResult.errors);

      // Sync retrospectives
      const retroResult = await this.syncRetrospectives();
      result.synced.retrospectives = retroResult.count;
      result.errors.push(...retroResult.errors);

      result.success = result.errors.length === 0;
    } catch (error) {
      result.success = false;
      result.errors.push(error instanceof Error ? error.message : 'Unknown sync error');
    }

    return result;
  }

  /**
   * Sync ideation items to Supabase
   */
  async syncIdeationItems(): Promise<{ count: number; errors: string[] }> {
    if (!this.client || !this.config || !this.supabaseProjectId) {
      return { count: 0, errors: ['Service not initialized'] };
    }

    const errors: string[] = [];
    let count = 0;

    try {
      // Read ideation items from both files
      const aiIdeationPath = path.join(
        this.config.projectPath,
        '.xaheen/ideation/ideation.json'
      );
      const agentItemsPath = path.join(
        this.config.projectPath,
        '.xaheen/ideation/items.json'
      );

      const items: Idea[] = [];

      // Load AI-generated ideation
      if (fs.existsSync(aiIdeationPath)) {
        try {
          const data = JSON.parse(fs.readFileSync(aiIdeationPath, 'utf-8'));
          if (data.ideas) {
            items.push(...data.ideas.map((idea: Idea) => ({
              ...idea,
              source: idea.source || 'ai_generated'
            })));
          }
        } catch (e) {
          errors.push(`Failed to read AI ideation: ${e}`);
        }
      }

      // Load agent-discovered items
      if (fs.existsSync(agentItemsPath)) {
        try {
          const data = JSON.parse(fs.readFileSync(agentItemsPath, 'utf-8'));
          if (data.items) {
            items.push(...data.items);
          }
        } catch (e) {
          errors.push(`Failed to read agent items: ${e}`);
        }
      }

      // Sync each item
      for (const item of items) {
        try {
          await this.upsertIdeationItem(item);
          count++;
        } catch (e) {
          errors.push(`Failed to sync item ${item.id}: ${e}`);
        }
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Failed to sync ideation items');
    }

    return { count, errors };
  }

  /**
   * Upsert a single ideation item to Supabase
   */
  private async upsertIdeationItem(idea: Idea): Promise<void> {
    if (!this.client || !this.supabaseProjectId) return;

    // Generate embedding for semantic search
    let embedding: number[] | null = null;
    try {
      const embeddingService = getEmbeddingService();
      if (embeddingService) {
        const text = `${idea.title}\n${idea.description}\n${idea.rationale || ''}`;
        embedding = await embeddingService.generateEmbedding(text);
      }
    } catch (e) {
      console.warn('[IdeationSync] Failed to generate embedding:', e);
    }

    // Extract affected files based on idea type
    const affectedFiles = this.extractAffectedFiles(idea);

    const record = {
      project_id: this.supabaseProjectId,
      external_id: idea.id,
      type: idea.type,
      source: idea.source || 'ai_generated',
      title: idea.title,
      description: idea.description,
      rationale: idea.rationale,
      category: this.extractCategory(idea),
      severity: this.extractSeverity(idea),
      status: idea.status,
      affected_files: affectedFiles,
      recommendation: this.extractRecommendation(idea),
      estimated_effort: this.extractEffort(idea),
      discovered_in_task: idea.agentDiscovery?.discoveredInTask,
      discovered_by_agent: idea.agentDiscovery?.discoveredByAgent,
      fixed_by: idea.fixedBy ? {
        task_id: idea.fixedBy.taskId,
        task_name: idea.fixedBy.taskName,
        agent_type: idea.fixedBy.agentType,
        commit: idea.fixedBy.commit,
        fixed_at: idea.fixedBy.fixedAt,
        notes: idea.fixedBy.notes
      } : null,
      embedding,
      metadata: {},
      updated_at: new Date().toISOString()
    };

    await this.client
      .from('ideation_items')
      .upsert(record, { onConflict: 'external_id' });
  }

  /**
   * Extract affected files from different idea types
   */
  private extractAffectedFiles(idea: Idea): string[] {
    if ('affectedFiles' in idea) return idea.affectedFiles || [];
    if ('affectedComponents' in idea) return idea.affectedComponents || [];
    if ('affectedAreas' in idea) return idea.affectedAreas || [];
    return [];
  }

  /**
   * Extract category from idea
   */
  private extractCategory(idea: Idea): string | null {
    if ('category' in idea) return idea.category as string;
    return idea.type;
  }

  /**
   * Extract severity from idea
   */
  private extractSeverity(idea: Idea): string | null {
    if ('severity' in idea) return idea.severity as string;
    if ('priority' in idea) return idea.priority as string;
    if ('impact' in idea) return idea.impact as string;
    return null;
  }

  /**
   * Extract recommendation from idea
   */
  private extractRecommendation(idea: Idea): string | null {
    if ('remediation' in idea) return idea.remediation;
    if ('proposedChange' in idea) return idea.proposedChange;
    if ('implementation' in idea) return idea.implementation;
    if ('implementationApproach' in idea) return idea.implementationApproach;
    return null;
  }

  /**
   * Extract effort from idea
   */
  private extractEffort(idea: Idea): string | null {
    if ('estimatedEffort' in idea) return idea.estimatedEffort as string;
    return null;
  }

  /**
   * Sync retrospectives to Supabase
   */
  async syncRetrospectives(): Promise<{ count: number; errors: string[] }> {
    if (!this.client || !this.config || !this.supabaseProjectId) {
      return { count: 0, errors: ['Service not initialized'] };
    }

    const errors: string[] = [];
    let count = 0;

    try {
      // Find all retrospective files in specs
      const specsDir = path.join(this.config.projectPath, '.xaheen/specs');
      if (!fs.existsSync(specsDir)) {
        return { count: 0, errors: [] };
      }

      const specDirs = fs.readdirSync(specsDir, { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => d.name);

      for (const specDir of specDirs) {
        const retroPath = path.join(specsDir, specDir, 'TASK_RETROSPECTIVE.json');
        if (fs.existsSync(retroPath)) {
          try {
            const data = JSON.parse(fs.readFileSync(retroPath, 'utf-8'));
            await this.upsertRetrospective(specDir, data);
            count++;
          } catch (e) {
            errors.push(`Failed to sync retrospective ${specDir}: ${e}`);
          }
        }
      }
    } catch (error) {
      errors.push(error instanceof Error ? error.message : 'Failed to sync retrospectives');
    }

    return { count, errors };
  }

  /**
   * Upsert a single retrospective to Supabase
   */
  private async upsertRetrospective(taskId: string, data: RetrospectiveData): Promise<void> {
    if (!this.client || !this.supabaseProjectId) return;

    // Generate embedding for semantic search across retrospectives
    let embedding: number[] | null = null;
    try {
      const embeddingService = getEmbeddingService();
      if (embeddingService) {
        const summaryText = [
          data.taskName || taskId,
          ...(data.whatWasDone || []),
          ...(data.codebaseInsights || []),
          ...(data.futureSuggestions || [])
        ].join('\n');
        embedding = await embeddingService.generateEmbedding(summaryText);
      }
    } catch (e) {
      console.warn('[IdeationSync] Failed to generate retrospective embedding:', e);
    }

    const record = {
      project_id: this.supabaseProjectId,
      task_id: taskId,
      task_name: data.taskName,
      duration: data.duration,
      qa_iterations: data.qaIterations,
      files_modified: data.filesModified,
      what_was_done: data.whatWasDone,
      design_decisions: data.designDecisions,
      infrastructure_decisions: data.infrastructureDecisions,
      critical_decisions: data.criticalDecisions,
      standards_followed: data.standardsFollowed,
      rules_broken: data.rulesBroken,
      constraints_encountered: data.constraintsEncountered,
      issues_encountered: data.issuesEncountered,
      what_could_be_better: data.whatCouldBeBetter,
      acceptance_criteria: data.acceptanceCriteria,
      vulnerabilities_fixed: data.vulnerabilitiesFixed,
      future_suggestions: data.futureSuggestions,
      next_steps: data.nextSteps,
      codebase_insights: data.codebaseInsights,
      embedding,
      updated_at: new Date().toISOString()
    };

    await this.client
      .from('task_retrospectives')
      .upsert(record, { onConflict: 'task_id' });
  }

  /**
   * Sync a single ideation item (called when agent adds/updates item)
   */
  async syncSingleItem(idea: Idea): Promise<void> {
    if (!this.client || !this.supabaseProjectId) {
      console.warn('[IdeationSync] Cannot sync: service not initialized');
      return;
    }

    try {
      await this.upsertIdeationItem(idea);
      console.log('[IdeationSync] Synced item:', idea.id);
    } catch (error) {
      console.error('[IdeationSync] Failed to sync item:', error);
    }
  }

  /**
   * Search ideation items by semantic similarity
   */
  async searchIdeation(query: string, options?: {
    types?: string[];
    sources?: string[];
    statuses?: string[];
    limit?: number;
  }): Promise<Idea[]> {
    if (!this.client || !this.supabaseProjectId) {
      return [];
    }

    try {
      const embeddingService = getEmbeddingService();
      if (!embeddingService) {
        return [];
      }

      const queryEmbedding = await embeddingService.generateEmbedding(query);

      const { data, error } = await this.client.rpc('search_ideation_items', {
        query_embedding: queryEmbedding,
        match_project_id: this.supabaseProjectId,
        match_types: options?.types || null,
        match_sources: options?.sources || null,
        match_statuses: options?.statuses || null,
        match_threshold: 0.7,
        match_count: options?.limit || 20
      });

      if (error) {
        console.error('[IdeationSync] Search error:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('[IdeationSync] Search failed:', error);
      return [];
    }
  }

  /**
   * Check if service is initialized
   */
  isInitialized(): boolean {
    return this.client !== null && this.supabaseProjectId !== null;
  }
}

// Singleton instance
let ideationSyncService: IdeationSyncService | null = null;

export function getIdeationSyncService(): IdeationSyncService {
  if (!ideationSyncService) {
    ideationSyncService = new IdeationSyncService();
  }
  return ideationSyncService;
}

export { IdeationSyncService, IdeationSyncConfig, SyncResult };
