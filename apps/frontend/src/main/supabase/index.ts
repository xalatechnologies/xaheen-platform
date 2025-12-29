/**
 * Supabase Integration Index
 * 
 * Exports all Supabase-related functionality
 */

export { SupabaseProvider, supabaseProvider } from './supabase-provider';
export { supabaseProvisioner } from './supabase-provisioner';
export { resourceSyncService } from './resource-sync-service';
export { agentContextService } from './agent-context-service';
export type { TaskDomain, TaskContext, AgentContext, ContextConfig } from './agent-context-service';
export { 
  ANTHROPIC_SKILLS, 
  getSkillsByCategory, 
  getSkillsByDomain, 
  getSkillsByLanguage,
  getSkillsByFramework,
  searchSkills 
} from './anthropic-skills';
export type { AnthropicSkill } from './anthropic-skills';
export { projectContextProvider } from './project-context-provider';
export type { ProjectContext, ContextLoadOptions } from './project-context-provider';
export { getSupabaseConfig, isSupabaseConfigured, DEFAULT_SUPABASE_CONFIG } from './config';
export type { SupabaseConfig } from './config';
