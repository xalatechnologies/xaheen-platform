/**
 * Agent Context Service
 * 
 * Provides task-aware context retrieval for agents:
 * - Fetches relevant skills based on task domain (frontend, backend, etc.)
 * - Retrieves LSP data for the task's language/framework
 * - Builds comprehensive context for agent execution
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Task domain types
export type TaskDomain = 
  | 'frontend' 
  | 'backend' 
  | 'database' 
  | 'devops' 
  | 'testing' 
  | 'documentation'
  | 'design'
  | 'security'
  | 'general';

// Language/framework mapping
export const DOMAIN_LANGUAGES: Record<TaskDomain, string[]> = {
  frontend: ['typescript', 'javascript', 'html', 'css', 'scss'],
  backend: ['typescript', 'javascript', 'python', 'go', 'rust', 'java'],
  database: ['sql', 'prisma', 'graphql'],
  devops: ['yaml', 'dockerfile', 'bash', 'terraform'],
  testing: ['typescript', 'javascript', 'python'],
  documentation: ['markdown', 'mdx'],
  design: ['css', 'scss', 'svg'],
  security: ['typescript', 'python'],
  general: [],
};

export const DOMAIN_FRAMEWORKS: Record<TaskDomain, string[]> = {
  frontend: ['react', 'nextjs', 'vue', 'angular', 'svelte', 'tailwindcss'],
  backend: ['nestjs', 'express', 'fastapi', 'django', 'gin'],
  database: ['prisma', 'typeorm', 'drizzle', 'supabase'],
  devops: ['docker', 'kubernetes', 'terraform', 'github-actions'],
  testing: ['jest', 'vitest', 'playwright', 'cypress', 'pytest'],
  documentation: ['docusaurus', 'nextra', 'storybook'],
  design: ['figma', 'storybook'],
  security: ['oauth', 'jwt'],
  general: [],
};

interface TaskContext {
  taskId: string;
  title: string;
  description?: string;
  domain?: TaskDomain;
  languages?: string[];
  frameworks?: string[];
  filePaths?: string[];
}

interface AgentContext {
  skills: Array<{
    name: string;
    description: string;
    content: string;
    category: string;
    relevance: number;
  }>;
  lspData: Array<{
    type: string;
    name: string;
    content: string;
    filePath?: string;
    language: string;
  }>;
  kbDocuments: Array<{
    title: string;
    category: string;
    content: string;
    relevance: number;
  }>;
  projectContext: {
    techStack: string[];
    structure: string[];
  };
}

interface ContextConfig {
  supabaseUrl: string;
  supabaseKey: string;
  projectId: string;
}

class AgentContextService {
  private client: SupabaseClient | null = null;
  private config: ContextConfig | null = null;
  private supabaseProjectId: string | null = null;

  /**
   * Initialize the service
   */
  async initialize(config: ContextConfig): Promise<void> {
    this.config = config;
    this.client = createClient(config.supabaseUrl, config.supabaseKey);
    
    // Get Supabase project ID
    const { data } = await this.client
      .from('projects')
      .select('id')
      .eq('external_id', config.projectId)
      .single();
    
    this.supabaseProjectId = data?.id;
  }

  /**
   * Detect task domain from task details
   */
  detectTaskDomain(task: TaskContext): TaskDomain {
    const text = `${task.title} ${task.description || ''}`.toLowerCase();
    const files = task.filePaths || [];

    // Check file paths for domain hints
    const hasReactFiles = files.some(f => f.includes('/components/') || f.includes('.tsx'));
    const hasApiFiles = files.some(f => f.includes('/api/') || f.includes('/routes/'));
    const hasDbFiles = files.some(f => f.includes('prisma') || f.includes('schema'));
    const hasTestFiles = files.some(f => f.includes('.test.') || f.includes('.spec.'));
    const hasDocFiles = files.some(f => f.endsWith('.md') || f.includes('/docs/'));

    // Check text content
    if (text.includes('frontend') || text.includes('ui') || text.includes('component') || 
        text.includes('react') || text.includes('css') || hasReactFiles) {
      return 'frontend';
    }
    if (text.includes('backend') || text.includes('api') || text.includes('server') ||
        text.includes('endpoint') || hasApiFiles) {
      return 'backend';
    }
    if (text.includes('database') || text.includes('schema') || text.includes('migration') ||
        text.includes('prisma') || text.includes('sql') || hasDbFiles) {
      return 'database';
    }
    if (text.includes('test') || text.includes('spec') || hasTestFiles) {
      return 'testing';
    }
    if (text.includes('deploy') || text.includes('ci/cd') || text.includes('docker') ||
        text.includes('kubernetes')) {
      return 'devops';
    }
    if (text.includes('document') || text.includes('readme') || hasDocFiles) {
      return 'documentation';
    }
    if (text.includes('security') || text.includes('auth') || text.includes('permission')) {
      return 'security';
    }
    if (text.includes('design') || text.includes('ux') || text.includes('ui design')) {
      return 'design';
    }

    return 'general';
  }

  /**
   * Get relevant skills for a task
   */
  async getSkillsForTask(task: TaskContext): Promise<AgentContext['skills']> {
    if (!this.client || !this.supabaseProjectId) return [];

    const domain = task.domain || this.detectTaskDomain(task);
    const languages = task.languages || DOMAIN_LANGUAGES[domain];
    const frameworks = task.frameworks || DOMAIN_FRAMEWORKS[domain];

    // Query skills that match the domain, languages, or frameworks
    const { data, error } = await this.client
      .from('skills')
      .select('*')
      .eq('project_id', this.supabaseProjectId)
      .or(`domain.cs.{${domain}},languages.ov.{${languages.join(',')}},frameworks.ov.{${frameworks.join(',')}}`);

    if (error || !data) {
      console.error('[AgentContext] Failed to fetch skills:', error);
      return [];
    }

    // Calculate relevance score
    return data.map((skill: Record<string, unknown>) => {
      let relevance = 0.5; // Base relevance
      
      const skillDomains = (skill.domain as string[]) || [];
      const skillLanguages = (skill.languages as string[]) || [];
      const skillFrameworks = (skill.frameworks as string[]) || [];

      if (skillDomains.includes(domain)) relevance += 0.3;
      if (languages.some(l => skillLanguages.includes(l))) relevance += 0.1;
      if (frameworks.some(f => skillFrameworks.includes(f))) relevance += 0.1;

      return {
        name: skill.name as string,
        description: skill.description as string || '',
        content: skill.content as string,
        category: skill.category as string || 'general',
        relevance: Math.min(relevance, 1.0),
      };
    }).sort((a, b) => b.relevance - a.relevance);
  }

  /**
   * Get relevant LSP data for a task
   */
  async getLSPForTask(task: TaskContext): Promise<AgentContext['lspData']> {
    if (!this.client || !this.supabaseProjectId) return [];

    const domain = task.domain || this.detectTaskDomain(task);
    const languages = task.languages || DOMAIN_LANGUAGES[domain];
    const filePaths = task.filePaths || [];

    // Build query
    let query = this.client
      .from('lsp_data')
      .select('*')
      .eq('project_id', this.supabaseProjectId);

    // Filter by language
    if (languages.length > 0) {
      query = query.in('language', languages);
    }

    // Filter by file paths if provided
    if (filePaths.length > 0) {
      // Get LSP data for files that match the paths
      const pathPatterns = filePaths.map(p => `%${p.split('/').pop()}%`);
      query = query.or(pathPatterns.map(p => `file_path.ilike.${p}`).join(','));
    }

    const { data, error } = await query.limit(50);

    if (error || !data) {
      console.error('[AgentContext] Failed to fetch LSP data:', error);
      return [];
    }

    return data.map((lsp: Record<string, unknown>) => ({
      type: lsp.type as string,
      name: lsp.name as string,
      content: lsp.content as string,
      filePath: lsp.file_path as string | undefined,
      language: lsp.language as string,
    }));
  }

  /**
   * Get relevant KB documents for a task
   */
  async getKBForTask(task: TaskContext): Promise<AgentContext['kbDocuments']> {
    if (!this.client || !this.supabaseProjectId) return [];

    const domain = task.domain || this.detectTaskDomain(task);
    
    // Map domain to KB categories
    const categoryMap: Record<TaskDomain, string[]> = {
      frontend: ['ui-ux', 'prd'],
      backend: ['requirements', 'data'],
      database: ['data', 'requirements'],
      devops: ['decisions'],
      testing: ['requirements'],
      documentation: ['prd', 'decisions'],
      design: ['ui-ux'],
      security: ['decisions', 'requirements'],
      general: ['prd', 'requirements'],
    };

    const categories = categoryMap[domain] || ['prd'];

    const { data, error } = await this.client
      .from('kb_documents')
      .select('id, title, category, content')
      .eq('project_id', this.supabaseProjectId)
      .in('category', categories)
      .limit(10);

    if (error || !data) {
      console.error('[AgentContext] Failed to fetch KB documents:', error);
      return [];
    }

    return data.map((doc: Record<string, unknown>) => ({
      title: doc.title as string,
      category: doc.category as string,
      content: ((doc.content as string) || '').slice(0, 2000), // Truncate for context
      relevance: categories.indexOf(doc.category as string) === 0 ? 1.0 : 0.8,
    }));
  }

  /**
   * Build complete agent context for a task
   */
  async buildContextForTask(task: TaskContext): Promise<AgentContext> {
    // Detect domain if not provided
    const domain = task.domain || this.detectTaskDomain(task);
    const taskWithDomain = { ...task, domain };

    // Fetch all context in parallel
    const [skills, lspData, kbDocuments] = await Promise.all([
      this.getSkillsForTask(taskWithDomain),
      this.getLSPForTask(taskWithDomain),
      this.getKBForTask(taskWithDomain),
    ]);

    // Get project tech stack from project index
    const { data: project } = await this.client
      ?.from('projects')
      .select('settings')
      .eq('id', this.supabaseProjectId)
      .single() || { data: null };

    const projectSettings = (project?.settings as Record<string, unknown>) || {};

    return {
      skills,
      lspData,
      kbDocuments,
      projectContext: {
        techStack: (projectSettings.techStack as string[]) || [],
        structure: (projectSettings.structure as string[]) || [],
      },
    };
  }

  /**
   * Format context as a prompt section for the agent
   */
  formatContextForPrompt(context: AgentContext, domain: TaskDomain): string {
    const sections: string[] = [];

    // Skills section
    if (context.skills.length > 0) {
      const skillsSection = context.skills
        .filter(s => s.relevance >= 0.7)
        .slice(0, 5)
        .map(s => `### ${s.name}\n${s.content}`)
        .join('\n\n');
      
      if (skillsSection) {
        sections.push(`## Available Skills for ${domain}\n\n${skillsSection}`);
      }
    }

    // LSP section (symbols, definitions)
    if (context.lspData.length > 0) {
      const lspSection = context.lspData
        .slice(0, 20)
        .map(l => `- ${l.type}: ${l.name} (${l.language})${l.filePath ? ` in ${l.filePath}` : ''}`)
        .join('\n');
      
      sections.push(`## Codebase Context\n\n${lspSection}`);
    }

    // KB section
    if (context.kbDocuments.length > 0) {
      const kbSection = context.kbDocuments
        .slice(0, 3)
        .map(d => `### ${d.title} (${d.category})\n${d.content.slice(0, 500)}...`)
        .join('\n\n');
      
      sections.push(`## Project Documentation\n\n${kbSection}`);
    }

    // Tech stack
    if (context.projectContext.techStack.length > 0) {
      sections.push(`## Tech Stack\n\n${context.projectContext.techStack.join(', ')}`);
    }

    return sections.join('\n\n---\n\n');
  }
}

// Export singleton
export const agentContextService = new AgentContextService();

// Export types
export type { TaskContext, AgentContext, ContextConfig };
