/**
 * Resource Sync Service
 * 
 * Automatically syncs all project resources to Supabase:
 * - Knowledge Base documents and chunks
 * - Anthropic skills and capabilities
 * - LSP data (symbols, definitions, references)
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { ANTHROPIC_SKILLS } from './anthropic-skills';

interface SyncConfig {
  supabaseUrl: string;
  supabaseKey: string;
  projectId: string;
  projectPath: string;
}

interface Skill {
  type: 'anthropic' | 'tool' | 'mcp' | 'custom';
  name: string;
  description?: string;
  content: string;
  category?: string;
  domain?: string[];  // frontend, backend, database, devops, testing, etc.
  languages?: string[];  // typescript, python, sql, etc.
  frameworks?: string[];  // react, nextjs, nestjs, etc.
  source?: string;
  version?: string;
  metadata?: Record<string, unknown>;
}

interface LSPEntry {
  type: 'symbol' | 'definition' | 'reference' | 'diagnostic' | 'completion';
  language: string;
  filePath?: string;
  name: string;
  content: string;
  location?: { line: number; column: number; endLine?: number; endColumn?: number };
  metadata?: Record<string, unknown>;
}

interface SyncResult {
  success: boolean;
  synced: {
    documents: number;
    chunks: number;
    skills: number;
    lsp: number;
  };
  errors: string[];
}

class ResourceSyncService {
  private client: SupabaseClient | null = null;
  private config: SyncConfig | null = null;
  private supabaseProjectId: string | null = null;

  /**
   * Initialize the sync service
   */
  async initialize(config: SyncConfig): Promise<void> {
    this.config = config;
    this.client = createClient(config.supabaseUrl, config.supabaseKey);

    // Get or create Supabase project
    await this.ensureProject();
    console.log('[ResourceSync] Initialized for project:', config.projectId);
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
   * Sync all resources for the project
   */
  async syncAll(): Promise<SyncResult> {
    const result: SyncResult = {
      success: true,
      synced: { documents: 0, chunks: 0, skills: 0, lsp: 0 },
      errors: [],
    };

    try {
      // Sync Knowledge Base
      const kbResult = await this.syncKnowledgeBase();
      result.synced.documents = kbResult.documents;
      result.synced.chunks = kbResult.chunks;
      if (kbResult.error) result.errors.push(kbResult.error);

      // Sync official Anthropic skills (from GitHub repo)
      const anthropicResult = await this.syncAnthropicSkills();
      result.synced.skills = anthropicResult.count;
      if (anthropicResult.error) result.errors.push(anthropicResult.error);

      // Sync default project-specific skills
      const skillsResult = await this.syncDefaultSkills();
      result.synced.skills += skillsResult.count;
      if (skillsResult.error) result.errors.push(skillsResult.error);

      // Sync LSP data from project index
      const lspResult = await this.syncLSPData();
      result.synced.lsp = lspResult.count;
      if (lspResult.error) result.errors.push(lspResult.error);

    } catch (err) {
      result.success = false;
      result.errors.push(err instanceof Error ? err.message : 'Sync failed');
    }

    return result;
  }

  /**
   * Sync Knowledge Base documents and chunks
   */
  async syncKnowledgeBase(): Promise<{ documents: number; chunks: number; error?: string }> {
    if (!this.client || !this.config || !this.supabaseProjectId) {
      return { documents: 0, chunks: 0, error: 'Not initialized' };
    }

    const kbPath = path.join(this.config.projectPath, 'docs', 'knowledge_base');
    if (!fs.existsSync(kbPath)) {
      return { documents: 0, chunks: 0 };
    }

    let documentCount = 0;
    let chunkCount = 0;
    const categories = ['prd', 'requirements', 'data', 'ui-ux', 'decisions', 'tasks', 'bmad'];

    for (const category of categories) {
      const categoryPath = path.join(kbPath, category);
      if (!fs.existsSync(categoryPath)) continue;

      const files = fs.readdirSync(categoryPath).filter(f => f.endsWith('.md'));
      
      for (const file of files) {
        try {
          const filePath = path.join(categoryPath, file);
          const content = fs.readFileSync(filePath, 'utf-8');
          const hash = crypto.createHash('md5').update(content).digest('hex');

          // Check if document needs update
          const { data: existing } = await this.client
            .from('kb_documents')
            .select('id, file_hash')
            .eq('project_id', this.supabaseProjectId)
            .eq('file_path', filePath)
            .single();

          if (existing?.file_hash === hash) continue; // No changes

          // Upsert document
          const { data: doc, error: docError } = await this.client
            .from('kb_documents')
            .upsert({
              project_id: this.supabaseProjectId,
              external_id: `${category}/${file}`,
              category,
              title: file.replace('.md', ''),
              content,
              file_path: filePath,
              file_hash: hash,
              indexed_at: new Date().toISOString(),
            }, { onConflict: 'external_id' })
            .select('id')
            .single();

          if (docError || !doc) continue;
          documentCount++;

          // Create chunks
          const chunks = this.chunkContent(content, doc.id, category, file);
          
          // Delete old chunks
          await this.client
            .from('kb_chunks')
            .delete()
            .eq('document_id', doc.id);

          // Insert new chunks
          if (chunks.length > 0) {
            await this.client
              .from('kb_chunks')
              .insert(chunks.map(c => ({
                ...c,
                project_id: this.supabaseProjectId,
              })));
            chunkCount += chunks.length;
          }
        } catch (err) {
          console.error(`[ResourceSync] Error syncing ${file}:`, err);
        }
      }
    }

    return { documents: documentCount, chunks: chunkCount };
  }

  /**
   * Chunk content into smaller pieces for vector search
   */
  private chunkContent(
    content: string, 
    documentId: string, 
    category: string, 
    filename: string
  ): Array<{
    document_id: string;
    content: string;
    position: number;
    section?: string;
    metadata: Record<string, unknown>;
  }> {
    const chunks: Array<{
      document_id: string;
      content: string;
      position: number;
      section?: string;
      metadata: Record<string, unknown>;
    }> = [];
    
    // Split by headers or paragraphs
    const sections = content.split(/(?=^#{1,3}\s)/m);
    let position = 0;

    for (const section of sections) {
      if (!section.trim()) continue;

      // Extract section title from header
      const headerMatch = section.match(/^(#{1,3})\s+(.+)/m);
      const sectionTitle = headerMatch ? headerMatch[2].trim() : undefined;

      // Split large sections into smaller chunks (~500 chars)
      const maxChunkSize = 500;
      let remaining = section;
      
      while (remaining.length > 0) {
        let chunk = remaining.slice(0, maxChunkSize);
        
        // Try to break at sentence or paragraph boundary
        if (remaining.length > maxChunkSize) {
          const breakPoint = Math.max(
            chunk.lastIndexOf('\n\n'),
            chunk.lastIndexOf('. '),
            chunk.lastIndexOf('.\n')
          );
          if (breakPoint > maxChunkSize * 0.5) {
            chunk = remaining.slice(0, breakPoint + 1);
          }
        }

        chunks.push({
          document_id: documentId,
          content: chunk.trim(),
          position,
          section: sectionTitle,
          metadata: { category, filename },
        });

        remaining = remaining.slice(chunk.length);
        position++;
      }
    }

    return chunks;
  }

  /**
   * Sync official Anthropic skills from anthropic-skills.ts
   */
  async syncAnthropicSkills(): Promise<{ count: number; error?: string }> {
    if (!this.client || !this.supabaseProjectId) {
      return { count: 0, error: 'Not initialized' };
    }

    let count = 0;
    for (const skill of ANTHROPIC_SKILLS) {
      try {
        await this.client
          .from('skills')
          .upsert({
            project_id: this.supabaseProjectId,
            type: 'anthropic',
            name: skill.name,
            description: skill.description,
            content: skill.content,
            category: skill.category,
            domain: skill.domain,
            languages: skill.languages,
            frameworks: skill.frameworks,
            source: skill.source,
            version: skill.version,
            metadata: { official: true },
          }, { onConflict: 'project_id,name' });
        count++;
      } catch (err) {
        console.error(`[ResourceSync] Error syncing Anthropic skill ${skill.name}:`, err);
      }
    }

    console.log(`[ResourceSync] Synced ${count} Anthropic skills`);
    return { count };
  }

  /**
   * Sync default project-specific skills
   */
  async syncDefaultSkills(): Promise<{ count: number; error?: string }> {
    if (!this.client || !this.supabaseProjectId) {
      return { count: 0, error: 'Not initialized' };
    }

    const defaultSkills: Skill[] = [
      // Frontend Skills
      {
        type: 'anthropic',
        name: 'React Component Development',
        description: 'Build React components with hooks, state management, and best practices',
        content: `Capabilities:
- Create functional components with TypeScript
- Use React hooks (useState, useEffect, useMemo, useCallback)
- Implement custom hooks for reusable logic
- Handle component lifecycle and side effects
- Apply SOLID principles to component design
- Use TailwindCSS for styling with class-variance-authority
- Implement accessible components with proper ARIA attributes`,
        category: 'coding',
        domain: ['frontend'],
        languages: ['typescript', 'javascript'],
        frameworks: ['react', 'nextjs'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      {
        type: 'anthropic',
        name: 'Next.js Development',
        description: 'Build Next.js applications with App Router, SSR, and API routes',
        content: `Capabilities:
- Use App Router for file-based routing
- Implement Server Components and Client Components
- Create API routes and server actions
- Handle data fetching with proper caching
- Implement middleware for auth and redirects
- Optimize images and fonts
- Configure next.config.js properly`,
        category: 'coding',
        domain: ['frontend'],
        languages: ['typescript'],
        frameworks: ['nextjs', 'react'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      {
        type: 'anthropic',
        name: 'UI/UX Implementation',
        description: 'Implement beautiful, accessible user interfaces',
        content: `Capabilities:
- Use TailwindCSS utility classes effectively
- Implement responsive designs (mobile-first)
- Create animations with Framer Motion
- Use shadcn/ui component patterns
- Implement dark/light theme support
- Follow accessibility guidelines (WCAG)
- Use Lucide icons consistently`,
        category: 'coding',
        domain: ['frontend', 'design'],
        languages: ['typescript', 'css'],
        frameworks: ['tailwindcss', 'react'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      // Backend Skills
      {
        type: 'anthropic',
        name: 'NestJS Development',
        description: 'Build scalable backend services with NestJS',
        content: `Capabilities:
- Create modules, controllers, and services
- Implement dependency injection
- Use decorators for routing and validation
- Handle authentication with guards
- Implement interceptors and pipes
- Create custom exceptions and filters
- Use TypeORM or Prisma for database access`,
        category: 'coding',
        domain: ['backend'],
        languages: ['typescript'],
        frameworks: ['nestjs'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      {
        type: 'anthropic',
        name: 'API Design',
        description: 'Design and implement RESTful and GraphQL APIs',
        content: `Capabilities:
- Design RESTful endpoints with proper HTTP methods
- Implement request validation with DTOs
- Handle pagination, filtering, and sorting
- Create OpenAPI/Swagger documentation
- Implement rate limiting and throttling
- Handle errors with proper status codes
- Implement API versioning`,
        category: 'coding',
        domain: ['backend'],
        languages: ['typescript', 'python'],
        frameworks: ['nestjs', 'express', 'fastapi'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      // Database Skills
      {
        type: 'anthropic',
        name: 'Database Design',
        description: 'Design and implement database schemas',
        content: `Capabilities:
- Design normalized database schemas
- Create ERD diagrams
- Write efficient SQL queries
- Implement indexes for performance
- Handle migrations safely
- Use Prisma schema for type-safe access
- Implement soft deletes and audit trails`,
        category: 'coding',
        domain: ['database', 'backend'],
        languages: ['sql', 'typescript'],
        frameworks: ['prisma', 'supabase'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      {
        type: 'anthropic',
        name: 'Supabase Integration',
        description: 'Use Supabase for database, auth, and storage',
        content: `Capabilities:
- Create and query Supabase tables
- Use pgvector for embeddings
- Implement Row Level Security (RLS)
- Handle file uploads to Storage
- Use Supabase Auth for authentication
- Create database functions and triggers
- Implement real-time subscriptions`,
        category: 'coding',
        domain: ['database', 'backend'],
        languages: ['typescript', 'sql'],
        frameworks: ['supabase'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      // Testing Skills
      {
        type: 'anthropic',
        name: 'Unit Testing',
        description: 'Write comprehensive unit tests',
        content: `Capabilities:
- Write tests with Jest or Vitest
- Use describe/it blocks for organization
- Mock dependencies with vi.mock or jest.mock
- Test async functions properly
- Achieve high code coverage
- Test edge cases and error conditions
- Use snapshot testing when appropriate`,
        category: 'testing',
        domain: ['testing'],
        languages: ['typescript', 'javascript'],
        frameworks: ['jest', 'vitest'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      {
        type: 'anthropic',
        name: 'E2E Testing',
        description: 'Write end-to-end tests with Playwright',
        content: `Capabilities:
- Write Playwright test scenarios
- Use page objects for maintainability
- Handle authentication in tests
- Test across multiple browsers
- Capture screenshots on failure
- Test responsive designs
- Implement visual regression tests`,
        category: 'testing',
        domain: ['testing', 'frontend'],
        languages: ['typescript'],
        frameworks: ['playwright', 'cypress'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      // DevOps Skills
      {
        type: 'anthropic',
        name: 'CI/CD Pipeline',
        description: 'Create and maintain CI/CD pipelines',
        content: `Capabilities:
- Write GitHub Actions workflows
- Configure build and test jobs
- Implement deployment automation
- Handle environment secrets
- Create reusable workflow templates
- Implement caching for faster builds
- Set up branch protection rules`,
        category: 'devops',
        domain: ['devops'],
        languages: ['yaml', 'bash'],
        frameworks: ['github-actions'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      {
        type: 'anthropic',
        name: 'Docker & Containers',
        description: 'Containerize applications with Docker',
        content: `Capabilities:
- Write optimized Dockerfiles
- Use multi-stage builds
- Create docker-compose configurations
- Handle environment variables
- Implement health checks
- Optimize image size
- Set up container networking`,
        category: 'devops',
        domain: ['devops'],
        languages: ['dockerfile', 'yaml'],
        frameworks: ['docker', 'kubernetes'],
        source: 'anthropic-claude',
        version: '3.5',
      },
      // Analysis & Documentation
      {
        type: 'anthropic',
        name: 'Requirements Analysis',
        description: 'Analyze and document software requirements',
        content: `Capabilities:
- Extract functional requirements (FR-XXX)
- Identify non-functional requirements (NFR-XXX)
- Define acceptance criteria
- Map user stories to requirements
- Identify requirement dependencies`,
        category: 'analysis',
        domain: ['documentation', 'general'],
        languages: ['markdown'],
        frameworks: [],
        source: 'anthropic-claude',
        version: '3.5',
      },
      {
        type: 'anthropic',
        name: 'Architecture Analysis',
        description: 'Analyze system architecture and design decisions',
        content: `Capabilities:
- Evaluate architectural patterns
- Identify scalability concerns
- Assess security architecture
- Review integration points
- Document architectural decisions (ADRs)`,
        category: 'analysis',
        domain: ['documentation', 'general'],
        languages: ['markdown'],
        frameworks: [],
        source: 'anthropic-claude',
        version: '3.5',
      },
      // Tool Skills
      {
        type: 'tool',
        name: 'File Operations',
        description: 'Read, write, and manage files in the project',
        content: `Capabilities:
- Read file contents
- Write and create files
- Edit existing files with precision
- Search files by name or content
- Navigate directory structures`,
        category: 'tools',
        domain: ['general'],
        languages: [],
        frameworks: [],
        source: 'claude-agent-sdk',
        version: '1.0',
      },
      {
        type: 'tool',
        name: 'Terminal Commands',
        description: 'Execute shell commands and scripts',
        content: `Capabilities:
- Run shell commands
- Execute build scripts
- Run tests
- Manage git operations
- Install dependencies`,
        category: 'tools',
        domain: ['general'],
        languages: ['bash'],
        frameworks: [],
        source: 'claude-agent-sdk',
        version: '1.0',
      },
      {
        type: 'mcp',
        name: 'Web Search',
        description: 'Search the web for information using Perplexity',
        content: `Capabilities:
- Search for documentation
- Find code examples
- Research technologies
- Get current information
- Verify facts`,
        category: 'research',
        domain: ['general'],
        languages: [],
        frameworks: [],
        source: 'perplexity-mcp',
        version: '1.0',
      },
    ];

    let count = 0;
    for (const skill of defaultSkills) {
      try {
        await this.client
          .from('skills')
          .upsert({
            project_id: this.supabaseProjectId,
            type: skill.type,
            name: skill.name,
            description: skill.description,
            content: skill.content,
            category: skill.category,
            domain: skill.domain || [],
            languages: skill.languages || [],
            frameworks: skill.frameworks || [],
            source: skill.source,
            version: skill.version,
            metadata: skill.metadata || {},
          }, { onConflict: 'project_id,name' });
        count++;
      } catch (err) {
        console.error(`[ResourceSync] Error syncing skill ${skill.name}:`, err);
      }
    }

    return { count };
  }

  /**
   * Sync LSP data from project
   */
  async syncLSPData(): Promise<{ count: number; error?: string }> {
    if (!this.client || !this.config || !this.supabaseProjectId) {
      return { count: 0, error: 'Not initialized' };
    }

    // Read project index for LSP-like data
    const indexPath = path.join(this.config.projectPath, '.xaheen', 'project_index.json');
    if (!fs.existsSync(indexPath)) {
      return { count: 0 };
    }

    let count = 0;

    try {
      const indexContent = fs.readFileSync(indexPath, 'utf-8');
      const projectIndex = JSON.parse(indexContent);

      // Extract symbols from project index
      const lspEntries: LSPEntry[] = [];

      // Add tech stack as LSP entries
      if (projectIndex.techStack) {
        for (const tech of projectIndex.techStack) {
          lspEntries.push({
            type: 'symbol',
            language: 'project',
            name: tech,
            content: `Technology: ${tech} - Part of the project's tech stack`,
            metadata: { category: 'tech_stack' },
          });
        }
      }

      // Add file structure as symbols
      if (projectIndex.structure?.directories) {
        for (const dir of projectIndex.structure.directories.slice(0, 50)) {
          lspEntries.push({
            type: 'definition',
            language: 'filesystem',
            filePath: dir,
            name: path.basename(dir),
            content: `Directory: ${dir}`,
            metadata: { type: 'directory' },
          });
        }
      }

      // Add important files as references
      if (projectIndex.structure?.files) {
        for (const file of projectIndex.structure.files.slice(0, 100)) {
          const ext = path.extname(file).slice(1);
          const language = this.getLanguageFromExtension(ext);
          
          lspEntries.push({
            type: 'reference',
            language,
            filePath: file,
            name: path.basename(file),
            content: `File: ${file} (${language})`,
            metadata: { extension: ext },
          });
        }
      }

      // Sync LSP entries
      for (const entry of lspEntries) {
        try {
          await this.client
            .from('lsp_data')
            .upsert({
              project_id: this.supabaseProjectId,
              type: entry.type,
              language: entry.language,
              file_path: entry.filePath,
              name: entry.name,
              content: entry.content,
              location: entry.location,
              metadata: entry.metadata || {},
            }, { onConflict: 'project_id,type,name' });
          count++;
        } catch {
          // Ignore individual errors
        }
      }
    } catch (err) {
      return { count, error: err instanceof Error ? err.message : 'Failed to sync LSP data' };
    }

    return { count };
  }

  /**
   * Add a custom skill
   */
  async addSkill(skill: Skill): Promise<{ success: boolean; error?: string }> {
    if (!this.client || !this.supabaseProjectId) {
      return { success: false, error: 'Not initialized' };
    }

    try {
      await this.client
        .from('skills')
        .insert({
          project_id: this.supabaseProjectId,
          type: skill.type,
          name: skill.name,
          description: skill.description,
          content: skill.content,
          category: skill.category,
          source: skill.source,
          version: skill.version,
          metadata: skill.metadata || {},
        });

      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to add skill' };
    }
  }

  /**
   * Search all resources (KB + Skills + LSP)
   */
  async searchAll(
    queryEmbedding: number[],
    options?: {
      resourceTypes?: ('kb' | 'skills' | 'lsp')[];
      threshold?: number;
      limit?: number;
    }
  ): Promise<Array<{
    id: string;
    resourceType: string;
    content: string;
    name: string;
    category: string;
    similarity: number;
  }>> {
    if (!this.client || !this.supabaseProjectId) {
      return [];
    }

    const { data, error } = await this.client.rpc('search_all_resources', {
      query_embedding: queryEmbedding,
      match_project_id: this.supabaseProjectId,
      resource_types: options?.resourceTypes || ['kb', 'skills', 'lsp'],
      match_threshold: options?.threshold || 0.7,
      match_count: options?.limit || 20,
    });

    if (error || !data) {
      console.error('[ResourceSync] Search failed:', error);
      return [];
    }

    return data.map((r: Record<string, unknown>) => ({
      id: r.id as string,
      resourceType: r.resource_type as string,
      content: r.content as string,
      name: r.name as string,
      category: r.category as string,
      similarity: r.similarity as number,
    }));
  }

  private getLanguageFromExtension(ext: string): string {
    const languageMap: Record<string, string> = {
      ts: 'typescript',
      tsx: 'typescript',
      js: 'javascript',
      jsx: 'javascript',
      py: 'python',
      rb: 'ruby',
      go: 'go',
      rs: 'rust',
      java: 'java',
      kt: 'kotlin',
      swift: 'swift',
      cpp: 'cpp',
      c: 'c',
      cs: 'csharp',
      php: 'php',
      sql: 'sql',
      md: 'markdown',
      json: 'json',
      yaml: 'yaml',
      yml: 'yaml',
      html: 'html',
      css: 'css',
      scss: 'scss',
    };
    return languageMap[ext] || ext || 'unknown';
  }
}

// Export singleton
export const resourceSyncService = new ResourceSyncService();
