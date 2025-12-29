/**
 * Migration Handlers
 * 
 * IPC handlers for migrating local data to Supabase.
 * Used to seed existing Desktop projects, tasks, and specs to the cloud database.
 */

import { ipcMain } from 'electron';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseConfig } from '../supabase/config';
import { projectStore } from '../project-store';
import { IPC_CHANNELS } from '../../shared/constants';
import type { IPCResult } from '../../shared/types';

interface MigrationStats {
  projectsTotal: number;
  projectsMigrated: number;
  projectsSkipped: number;
  projectsFailed: number;
  errors: string[];
}

/**
 * Register migration IPC handlers
 */
export function registerMigrationHandlers(): void {
  /**
   * Migrate all local projects to Supabase
   * Uses service role key to bypass RLS
   */
  ipcMain.handle(
    IPC_CHANNELS.MIGRATION_SEED_PROJECTS || 'MIGRATION:SEED_PROJECTS',
    async (): Promise<IPCResult<MigrationStats>> => {
      const stats: MigrationStats = {
        projectsTotal: 0,
        projectsMigrated: 0,
        projectsSkipped: 0,
        projectsFailed: 0,
        errors: [],
      };

      const config = getSupabaseConfig();
      if (!config) {
        return {
          success: false,
          error: 'Supabase not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
        };
      }

      if (!config.serviceRoleKey) {
        return {
          success: false,
          error: 'SUPABASE_SERVICE_ROLE_KEY is required for migration (bypasses RLS)',
        };
      }

      // Create admin client with service role key
      const adminClient = createClient(config.url, config.serviceRoleKey);

      // Get all local projects
      const localProjects = projectStore.getProjects();
      stats.projectsTotal = localProjects.length;

      console.log(`[Migration] Starting migration of ${localProjects.length} local projects`);

      for (const project of localProjects) {
        try {
          // Check if project already exists (by local_path)
          const { data: existing } = await adminClient
            .from('projects')
            .select('id')
            .eq('local_path', project.path)
            .maybeSingle();

          if (existing) {
            console.log(`[Migration] Skipping existing project: ${project.name}`);
            stats.projectsSkipped++;
            continue;
          }

          // Insert project
          const projectData = {
            // Use a system user ID for Desktop-migrated projects
            // This should be replaced with actual user_id after auth implementation
            user_id: '00000000-0000-0000-0000-000000000001', // Placeholder system user
            name: project.name,
            source: project.source || 'local',
            local_path: project.path,
            github_repo: project.githubRepo || null,
            github_url: project.githubUrl || null,
            github_branch: project.githubBranch || 'main',
            status: 'active',
            created_at: project.createdAt?.toISOString() || new Date().toISOString(),
            updated_at: project.updatedAt?.toISOString() || new Date().toISOString(),
          };

          const { error } = await adminClient
            .from('projects')
            .insert(projectData);

          if (error) {
            console.error(`[Migration] Failed to migrate project ${project.name}:`, error.message);
            stats.projectsFailed++;
            stats.errors.push(`${project.name}: ${error.message}`);
          } else {
            console.log(`[Migration] Migrated project: ${project.name}`);
            stats.projectsMigrated++;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown error';
          console.error(`[Migration] Exception migrating project ${project.name}:`, message);
          stats.projectsFailed++;
          stats.errors.push(`${project.name}: ${message}`);
        }
      }

      console.log(`[Migration] Complete: ${stats.projectsMigrated} migrated, ${stats.projectsSkipped} skipped, ${stats.projectsFailed} failed`);

      return {
        success: stats.projectsFailed === 0,
        data: stats,
      };
    }
  );

  /**
   * Check Supabase connection and return current project counts
   */
  ipcMain.handle(
    IPC_CHANNELS.MIGRATION_STATUS || 'MIGRATION:STATUS',
    async (): Promise<IPCResult<{
      configured: boolean;
      hasServiceKey: boolean;
      localProjects: number;
      cloudProjects: number;
      needsMigration: boolean;
    }>> => {
      const config = getSupabaseConfig();
      
      if (!config) {
        return {
          success: true,
          data: {
            configured: false,
            hasServiceKey: false,
            localProjects: projectStore.getProjects().length,
            cloudProjects: 0,
            needsMigration: false,
          },
        };
      }

      let cloudProjects = 0;
      if (config.serviceRoleKey) {
        try {
          const adminClient = createClient(config.url, config.serviceRoleKey);
          const { count } = await adminClient
            .from('projects')
            .select('*', { count: 'exact', head: true });
          cloudProjects = count || 0;
        } catch (error) {
          console.error('[Migration] Failed to count cloud projects:', error);
        }
      }

      const localProjects = projectStore.getProjects().length;

      return {
        success: true,
        data: {
          configured: true,
          hasServiceKey: !!config.serviceRoleKey,
          localProjects,
          cloudProjects,
          needsMigration: localProjects > 0 && cloudProjects === 0,
        },
      };
    }
  );
}
