/**
 * Project Scanner
 * 
 * Automatically scans a project directory when added and populates
 * Supabase with discovered content:
 * - Documents (README, docs/*.md)
 * - Specs (PRD, SRSD, requirements)
 * - Existing tasks from .xaheen/specs/
 * - Roadmap from .xaheen/roadmap/
 * - Ideation from .xaheen/ideation/
 * - Project metadata (package.json, tsconfig.json)
 */

import * as fs from 'fs';
import * as path from 'path';
import { documentService } from './document-service';
import { specService } from './spec-service';
import { taskService } from './task-service';
import { roadmapService } from './roadmap-service';
import { projectService } from './project-service';

// Scan result interface
export interface ScanResult {
  documents: number;
  specs: number;
  tasks: number;
  roadmapItems: number;
  ideations: number;
  description: string | null;
  techStack: string[];
  errors: string[];
}

// Document patterns to scan
const DOCUMENT_PATTERNS = [
  'README.md',
  'README.MD',
  'CONTRIBUTING.md',
  'CHANGELOG.md',
  'docs/**/*.md',
  'documentation/**/*.md',
  'wiki/**/*.md',
];

// Spec/PRD patterns
const SPEC_PATTERNS = [
  '**/PRD.md',
  '**/prd.md',
  '**/*.prd.md',
  '**/SRSD.md',
  '**/srsd.md',
  '**/*.srsd.md',
  '**/requirements.md',
  '**/REQUIREMENTS.md',
  'docs/specs/**/*.md',
  'docs/requirements/**/*.md',
];

// Architecture patterns (for BMAD)
const ARCHITECTURE_PATTERNS = [
  '**/ARCHITECTURE.md',
  '**/architecture.md',
  '**/DESIGN.md',
  '**/design.md',
  '**/ADR*.md',
  'docs/architecture/**/*.md',
];

/**
 * Scan a project directory and populate Supabase
 */
export async function scanProject(
  projectId: string,
  projectPath: string
): Promise<ScanResult> {
  console.log(`[ProjectScanner] Starting scan for project ${projectId} at ${projectPath}`);

  const result: ScanResult = {
    documents: 0,
    specs: 0,
    tasks: 0,
    roadmapItems: 0,
    ideations: 0,
    description: null,
    techStack: [],
    errors: [],
  };

  try {
    // 1. Extract project description from README
    result.description = await extractDescription(projectPath);
    if (result.description) {
      await updateProjectDescription(projectId, result.description);
    }

    // 2. Extract tech stack from package.json etc
    result.techStack = await extractTechStack(projectPath);
    if (result.techStack.length > 0) {
      await updateProjectMetadata(projectId, { techStack: result.techStack });
    }

    // 3. Scan for documents
    const docs = await scanDocuments(projectPath);
    for (const doc of docs) {
      try {
        await documentService.upsertDocument({
          projectId,
          path: doc.path,
          title: doc.title,
          content: doc.content,
          contentType: 'markdown',
        });
        result.documents++;
      } catch (e) {
        result.errors.push(`Document ${doc.path}: ${e}`);
      }
    }

    // 4. Scan for specs/PRDs
    const specs = await scanSpecs(projectPath);
    for (const spec of specs) {
      try {
        await specService.createSpec({
          projectId,
          title: spec.title,
          content: spec.content,
          specType: spec.type,
        });
        result.specs++;
      } catch (e) {
        result.errors.push(`Spec ${spec.title}: ${e}`);
      }
    }

    // 5. Scan existing .xaheen folder
    const xaheenData = await scanExistingXaheen(projectPath);
    
    // Import tasks
    for (const task of xaheenData.tasks) {
      try {
        const priority = (['low', 'medium', 'high', 'critical'].includes(task.priority || '') 
          ? task.priority : 'medium') as 'low' | 'medium' | 'high' | 'critical';
        await taskService.createTask({
          projectId,
          title: task.title,
          description: task.description,
          priority,
        });
        result.tasks++;
      } catch (e) {
        result.errors.push(`Task ${task.title}: ${e}`);
      }
    }

    // Import roadmap items
    for (const item of xaheenData.roadmapItems) {
      try {
        const itemType = (['phase', 'feature', 'milestone'].includes(item.type || '') 
          ? item.type : 'phase') as 'phase' | 'feature' | 'milestone';
        await roadmapService.createRoadmapItem({
          projectId,
          title: item.title,
          description: item.description,
          itemType,
          priority: item.priority || 0,
        });
        result.roadmapItems++;
      } catch (e) {
        result.errors.push(`Roadmap ${item.title}: ${e}`);
      }
    }

    result.ideations = xaheenData.ideations.length;

    console.log(`[ProjectScanner] Scan complete:`, result);
    return result;

  } catch (error) {
    console.error('[ProjectScanner] Scan failed:', error);
    result.errors.push(`Scan error: ${error}`);
    return result;
  }
}

/**
 * Extract project description from README
 */
async function extractDescription(projectPath: string): Promise<string | null> {
  const readmePaths = [
    path.join(projectPath, 'README.md'),
    path.join(projectPath, 'README.MD'),
    path.join(projectPath, 'Readme.md'),
  ];

  for (const readmePath of readmePaths) {
    if (fs.existsSync(readmePath)) {
      try {
        const content = fs.readFileSync(readmePath, 'utf-8');
        
        // Extract first paragraph after title
        const lines = content.split('\n');
        let description = '';
        let foundTitle = false;
        
        for (const line of lines) {
          if (line.startsWith('#')) {
            foundTitle = true;
            continue;
          }
          if (foundTitle && line.trim() && !line.startsWith('#')) {
            description += line.trim() + ' ';
            if (description.length > 500) break;
          }
        }
        
        return description.trim().slice(0, 500) || null;
      } catch {
        continue;
      }
    }
  }
  
  return null;
}

/**
 * Extract tech stack from project files
 */
async function extractTechStack(projectPath: string): Promise<string[]> {
  const techStack: Set<string> = new Set();

  // Check package.json
  const packageJsonPath = path.join(projectPath, 'package.json');
  if (fs.existsSync(packageJsonPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      
      // Detect frameworks
      if (deps.react) techStack.add('React');
      if (deps.vue) techStack.add('Vue');
      if (deps.angular) techStack.add('Angular');
      if (deps.next) techStack.add('Next.js');
      if (deps.express) techStack.add('Express');
      if (deps.fastify) techStack.add('Fastify');
      if (deps.typescript) techStack.add('TypeScript');
      if (deps.electron) techStack.add('Electron');
      if (deps.tailwindcss) techStack.add('Tailwind');
      if (deps['@supabase/supabase-js']) techStack.add('Supabase');
      
      techStack.add('Node.js');
    } catch {
      // Invalid package.json
    }
  }

  // Check for Python
  const requirementsPath = path.join(projectPath, 'requirements.txt');
  const pyprojectPath = path.join(projectPath, 'pyproject.toml');
  if (fs.existsSync(requirementsPath) || fs.existsSync(pyprojectPath)) {
    techStack.add('Python');
  }

  // Check for Rust
  const cargoPath = path.join(projectPath, 'Cargo.toml');
  if (fs.existsSync(cargoPath)) {
    techStack.add('Rust');
  }

  // Check for Go
  const goModPath = path.join(projectPath, 'go.mod');
  if (fs.existsSync(goModPath)) {
    techStack.add('Go');
  }

  return Array.from(techStack);
}

/**
 * Scan for document files using native fs
 */
async function scanDocuments(projectPath: string): Promise<Array<{
  path: string;
  title: string;
  content: string;
}>> {
  const documents: Array<{ path: string; title: string; content: string }> = [];

  // Scan specific files first
  const rootFiles = ['README.md', 'README.MD', 'CONTRIBUTING.md', 'CHANGELOG.md'];
  for (const file of rootFiles) {
    const filePath = path.join(projectPath, file);
    if (fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        const title = extractTitleFromMarkdown(content) || path.basename(file, '.md');
        documents.push({ path: '/' + file, title, content });
      } catch {
        // Skip unreadable
      }
    }
  }

  // Scan docs folder
  const docsFolders = ['docs', 'documentation', 'wiki'];
  for (const folder of docsFolders) {
    const folderPath = path.join(projectPath, folder);
    if (fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory()) {
      scanFolderForMarkdown(folderPath, folder, documents);
    }
  }

  return documents;
}

/**
 * Recursively scan folder for markdown files
 */
function scanFolderForMarkdown(
  folderPath: string,
  relativePath: string,
  documents: Array<{ path: string; title: string; content: string }>
): void {
  try {
    const entries = fs.readdirSync(folderPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(folderPath, entry.name);
      const relPath = relativePath + '/' + entry.name;
      
      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        scanFolderForMarkdown(fullPath, relPath, documents);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        try {
          const content = fs.readFileSync(fullPath, 'utf-8');
          const title = extractTitleFromMarkdown(content) || path.basename(entry.name, '.md');
          documents.push({ path: '/' + relPath, title, content });
        } catch {
          // Skip
        }
      }
    }
  } catch {
    // Folder unreadable
  }
}

/**
 * Scan for spec/PRD files
 */
async function scanSpecs(projectPath: string): Promise<Array<{
  title: string;
  content: string;
  type: 'prd' | 'srsd' | 'requirements';
}>> {
  const specs: Array<{ title: string; content: string; type: 'prd' | 'srsd' | 'requirements' }> = [];

  // Scan for PRD/SRSD files in common locations
  const specLocations = [
    { folder: '.', patterns: ['PRD.md', 'prd.md', 'SRSD.md', 'srsd.md', 'requirements.md'] },
    { folder: 'docs', patterns: ['PRD.md', 'prd.md', 'SRSD.md', 'srsd.md', 'requirements.md'] },
    { folder: 'docs/specs', patterns: ['*.md'] },
    { folder: 'docs/requirements', patterns: ['*.md'] },
  ];

  for (const loc of specLocations) {
    const folderPath = path.join(projectPath, loc.folder);
    if (!fs.existsSync(folderPath)) continue;

    try {
      const entries = fs.readdirSync(folderPath);
      for (const entry of entries) {
        const entryLower = entry.toLowerCase();
        const matchesPattern = loc.patterns.some(p => {
          if (p === '*.md') return entry.endsWith('.md');
          return entryLower === p.toLowerCase();
        });

        if (!matchesPattern) continue;

        const filePath = path.join(folderPath, entry);
        if (!fs.statSync(filePath).isFile()) continue;

        try {
          const content = fs.readFileSync(filePath, 'utf-8');
          const title = extractTitleFromMarkdown(content) || path.basename(entry, '.md');
          
          let type: 'prd' | 'srsd' | 'requirements' = 'requirements';
          if (entryLower.includes('prd')) type = 'prd';
          else if (entryLower.includes('srsd')) type = 'srsd';

          specs.push({ title, content, type });
        } catch {
          // Skip unreadable
        }
      }
    } catch {
      // Folder unreadable
    }
  }

  return specs;
}

/**
 * Scan existing .xaheen folder for tasks, roadmap, ideation
 */
async function scanExistingXaheen(projectPath: string): Promise<{
  tasks: Array<{ title: string; description: string; status?: string; priority?: string }>;
  roadmapItems: Array<{ title: string; description: string; type?: string; priority?: number }>;
  ideations: Array<{ title: string; description: string }>;
}> {
  const result = {
    tasks: [] as Array<{ title: string; description: string; status?: string; priority?: string }>,
    roadmapItems: [] as Array<{ title: string; description: string; type?: string; priority?: number }>,
    ideations: [] as Array<{ title: string; description: string }>,
  };

  const xaheenPath = path.join(projectPath, '.xaheen');
  if (!fs.existsSync(xaheenPath)) {
    return result;
  }

  // Scan specs folder for tasks
  const specsPath = path.join(xaheenPath, 'specs');
  if (fs.existsSync(specsPath)) {
    const specFiles = fs.readdirSync(specsPath).filter(f => f.endsWith('.json'));
    for (const file of specFiles) {
      try {
        const content = JSON.parse(fs.readFileSync(path.join(specsPath, file), 'utf-8'));
        if (content.tasks && Array.isArray(content.tasks)) {
          for (const task of content.tasks) {
            result.tasks.push({
              title: task.title || task.name || 'Untitled',
              description: task.description || '',
              status: task.status,
              priority: task.priority,
            });
          }
        }
      } catch {
        // Invalid JSON
      }
    }
  }

  // Scan roadmap folder
  const roadmapPath = path.join(xaheenPath, 'roadmap');
  if (fs.existsSync(roadmapPath)) {
    const roadmapFiles = fs.readdirSync(roadmapPath).filter(f => f.endsWith('.json'));
    for (const file of roadmapFiles) {
      try {
        const content = JSON.parse(fs.readFileSync(path.join(roadmapPath, file), 'utf-8'));
        if (content.phases && Array.isArray(content.phases)) {
          for (const phase of content.phases) {
            result.roadmapItems.push({
              title: phase.name || phase.title || 'Untitled Phase',
              description: phase.description || '',
              type: 'phase',
              priority: phase.order || 0,
            });
            
            // Also extract features within phases
            if (phase.features && Array.isArray(phase.features)) {
              for (const feature of phase.features) {
                result.roadmapItems.push({
                  title: feature.name || feature.title || 'Untitled Feature',
                  description: feature.description || '',
                  type: 'feature',
                });
              }
            }
          }
        }
      } catch {
        // Invalid JSON
      }
    }
  }

  // Scan ideation folder
  const ideationPath = path.join(xaheenPath, 'ideation');
  if (fs.existsSync(ideationPath)) {
    const ideationFiles = fs.readdirSync(ideationPath).filter(f => f.endsWith('.json'));
    for (const file of ideationFiles) {
      try {
        const content = JSON.parse(fs.readFileSync(path.join(ideationPath, file), 'utf-8'));
        if (content.ideas && Array.isArray(content.ideas)) {
          for (const idea of content.ideas) {
            result.ideations.push({
              title: idea.title || 'Untitled',
              description: idea.description || '',
            });
          }
        }
      } catch {
        // Invalid JSON
      }
    }
  }

  return result;
}

/**
 * Extract title from markdown content
 */
function extractTitleFromMarkdown(content: string): string | null {
  const lines = content.split('\n');
  for (const line of lines) {
    const match = line.match(/^#\s+(.+)$/);
    if (match) {
      return match[1].trim();
    }
  }
  return null;
}

/**
 * Update project description in Supabase
 * Note: Stores in project name for now as description field requires schema update
 */
async function updateProjectDescription(
  projectId: string, 
  description: string
): Promise<void> {
  console.log(`[ProjectScanner] Project ${projectId} description (${description.length} chars):`, 
    description.slice(0, 100) + '...');
  // TODO: Add description column to projects table in Supabase schema
}

/**
 * Update project metadata in Supabase
 * Note: Logs for now - requires extending ProjectSettings type
 */
async function updateProjectMetadata(
  projectId: string, 
  metadata: { techStack?: string[] }
): Promise<void> {
  console.log(`[ProjectScanner] Project ${projectId} tech stack:`, metadata.techStack);
  // TODO: Add techStack to ProjectSettings type and Supabase schema
}

