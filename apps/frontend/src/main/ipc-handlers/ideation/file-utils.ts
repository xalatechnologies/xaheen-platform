/**
 * File system utilities for ideation operations
 */

import { existsSync, readFileSync, writeFileSync } from 'fs';
import type { RawIdeationData } from './types';

/**
 * Read ideation data from file
 */
export function readIdeationFile(ideationPath: string): RawIdeationData | null {
  if (!existsSync(ideationPath)) {
    return null;
  }

  try {
    const content = readFileSync(ideationPath, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Failed to read ideation file'
    );
  }
}

/**
 * Write ideation data to file
 */
export function writeIdeationFile(ideationPath: string, data: RawIdeationData): void {
  try {
    writeFileSync(ideationPath, JSON.stringify(data, null, 2));
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Failed to write ideation file'
    );
  }
}

/**
 * Update timestamp for ideation data
 */
export function updateIdeationTimestamp(data: RawIdeationData): void {
  data.updated_at = new Date().toISOString();
}

/**
 * Raw agent ideation item from backend items.json
 */
export interface RawAgentIdeationItem {
  id: string;
  type: string;
  title: string;
  description: string;
  rationale?: string;
  category?: string;
  severity?: string;
  status: string;
  affected_files?: string[];
  affectedFiles?: string[];
  recommendation?: string;
  estimated_effort?: string;
  estimatedEffort?: string;
  source: string;
  discovered_in_task?: string;
  discoveredInTask?: string;
  discovered_by_agent?: string;
  discoveredByAgent?: string;
  discovered_at?: string;
  discoveredAt?: string;
  fixed_by?: {
    task_id?: string;
    taskId?: string;
    task_name?: string;
    taskName?: string;
    agent_type?: string;
    agentType?: string;
    commit?: string;
    fixed_at?: string;
    fixedAt?: string;
    notes?: string;
  };
  fixedBy?: {
    task_id?: string;
    taskId?: string;
    task_name?: string;
    taskName?: string;
    agent_type?: string;
    agentType?: string;
    commit?: string;
    fixed_at?: string;
    fixedAt?: string;
    notes?: string;
  };
  created_at?: string;
  createdAt?: string;
}

export interface RawAgentIdeationData {
  items: RawAgentIdeationItem[];
  updated_at?: string;
}

/**
 * Read agent ideation items from .xaheen/ideation/items.json
 * These are items discovered by agents during task execution
 */
export function readAgentIdeationItems(projectPath: string): RawAgentIdeationItem[] {
  const itemsPath = `${projectPath}/.xaheen/ideation/items.json`;

  if (!existsSync(itemsPath)) {
    return [];
  }

  try {
    const content = readFileSync(itemsPath, 'utf-8');
    const data: RawAgentIdeationData = JSON.parse(content);
    return data.items || [];
  } catch (error) {
    // Silently return empty array if file is malformed
    console.error('[Ideation] Failed to read agent ideation items:', error);
    return [];
  }
}
