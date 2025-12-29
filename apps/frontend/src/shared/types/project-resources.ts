/**
 * Unified Project Resources Types
 * 
 * Defines a single source of truth for all project content and resources.
 * All features (KB, Ideation, Roadmap, BMAD, ERD, Research) access the same bundle.
 */

import type { Roadmap, RoadmapFeature } from './roadmap';
import type { Idea } from './insights';
import type { ArtifactListItem } from './bmad';

// Local type definitions for KB and ERD (avoids circular imports)
export interface KBDocument {
  id: string;
  path: string;
  category: string;
  title: string;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface KBChunk {
  id: string;
  documentId: string;
  content: string;
  embedding?: number[];
}

export interface ERDCanvasState {
  entities: unknown[];
  relationships: unknown[];
  viewport?: { x: number; y: number; zoom: number };
}

// IdeationSession type alias (imported from insights.ts at runtime)
interface IdeationSessionLocal {
  id: string;
  projectId: string;
  createdAt: string;
  status: string;
}

// ============================================
// Knowledge Base Resources
// ============================================

export interface KnowledgeBaseBundle {
  /** PRD documents */
  prd: KBDocument[];
  /** Requirements (SRSD) documents */
  requirements: KBDocument[];
  /** Data models (ERD) documents */
  data: KBDocument[];
  /** UI/UX flows and specs */
  uiux: KBDocument[];
  /** Architecture Decision Records */
  decisions: KBDocument[];
  /** Task lists and backlogs */
  tasks: KBDocument[];
  /** BMAD artifacts stored in KB */
  bmad: KBDocument[];
  /** All indexed chunks for search */
  chunks: KBChunk[];
  /** Last indexed timestamp */
  lastIndexed: string | null;
}

// ============================================
// Research Resources
// ============================================

export interface ResearchItem {
  id: string;
  query: string;
  results: string;
  source: 'perplexity' | 'web' | 'manual';
  category: 'competitor' | 'technology' | 'market' | 'user' | 'general';
  createdAt: string;
}

export interface ResearchBundle {
  /** Competitor analysis */
  competitors: ResearchItem[];
  /** Technology research */
  technology: ResearchItem[];
  /** Market research */
  market: ResearchItem[];
  /** User research */
  user: ResearchItem[];
}

// ============================================
// Ideation Resources
// ============================================

export interface IdeationBundle {
  /** Current ideation session */
  session: IdeationSessionLocal | null;
  /** All ideas by type */
  ideas: Idea[];
  /** Generation config */
  config: {
    enabledTypes: string[];
    includeRoadmapContext: boolean;
    includeKanbanContext: boolean;
    includeBmadContext: boolean;
    includeKbContext: boolean;
  };
}

// ============================================
// Roadmap Resources
// ============================================

export interface RoadmapBundle {
  /** Current roadmap */
  roadmap: Roadmap | null;
  /** All features */
  features: RoadmapFeature[];
  /** Competitor analysis */
  competitorAnalysis: unknown | null;
}

// ============================================
// BMAD Resources
// ============================================

export interface BMADBundle {
  /** BMAD configuration */
  config: {
    track: 'quick' | 'bmad' | 'enterprise' | null;
    agents: string[];
  };
  /** All artifacts */
  artifacts: ArtifactListItem[];
  /** Artifact completion stats */
  completion: {
    total: number;
    completed: number;
    approved: number;
  };
}

// ============================================
// ERD Resources
// ============================================

export interface ERDBundle {
  /** Canvas state with entities and relationships */
  canvas: ERDCanvasState | null;
  /** Generated Prisma schema */
  prismaSchema: string | null;
  /** Generated Mermaid diagram */
  mermaidDiagram: string | null;
}

// ============================================
// Specs Resources
// ============================================

export interface SpecBundle {
  id: string;
  name: string;
  path: string;
  status: 'draft' | 'planning' | 'implementing' | 'review' | 'complete';
  files: {
    spec?: string;
    plan?: string;
    tasks?: string;
    scoreboard?: string;
    progress?: string;
  };
}

export interface SpecsBundle {
  /** All specs for the project */
  specs: SpecBundle[];
  /** Active spec being worked on */
  activeSpecId: string | null;
}

// ============================================
// Unified Project Bundle
// ============================================

export interface ProjectBundle {
  /** Project metadata */
  projectId: string;
  projectPath: string;
  projectName: string;
  
  /** Knowledge Base - all documents and indexes */
  knowledgeBase: KnowledgeBaseBundle;
  
  /** Research - competitor, tech, market analysis */
  research: ResearchBundle;
  
  /** Ideation - AI-generated improvement ideas */
  ideation: IdeationBundle;
  
  /** Roadmap - features, phases, milestones */
  roadmap: RoadmapBundle;
  
  /** BMAD - artifacts, agents, workflow */
  bmad: BMADBundle;
  
  /** ERD - data model canvas and exports */
  erd: ERDBundle;
  
  /** Specs - implementation specifications */
  specs: SpecsBundle;
  
  /** Project index from analyzer */
  projectIndex: {
    name: string;
    description: string;
    techStack: string[];
    structure: unknown;
  } | null;
  
  /** Timestamps */
  loadedAt: string;
  lastSyncedAt: string | null;
}

// ============================================
// Resource Loading State
// ============================================

export interface ResourceLoadingState {
  knowledgeBase: boolean;
  research: boolean;
  ideation: boolean;
  roadmap: boolean;
  bmad: boolean;
  erd: boolean;
  specs: boolean;
  projectIndex: boolean;
}

export interface ResourceErrorState {
  knowledgeBase: string | null;
  research: string | null;
  ideation: string | null;
  roadmap: string | null;
  bmad: string | null;
  erd: string | null;
  specs: string | null;
  projectIndex: string | null;
}

// ============================================
// Project Resources Store State
// ============================================

export interface ProjectResourcesState {
  /** Current project bundle (null if no project loaded) */
  bundle: ProjectBundle | null;
  
  /** Loading states per resource type */
  loading: ResourceLoadingState;
  
  /** Error states per resource type */
  errors: ResourceErrorState;
  
  /** Whether initial load is complete */
  initialized: boolean;
  
  /** Whether any resource is currently loading */
  isLoading: boolean;
}

// ============================================
// Resource Context for AI Generation
// ============================================

export interface AIGenerationContext {
  /** Project overview */
  projectName: string;
  projectDescription: string;
  techStack: string[];
  
  /** Relevant KB content (summarized) */
  prdSummary: string | null;
  requirementsSummary: string | null;
  erdSummary: string | null;
  uxSummary: string | null;
  
  /** Roadmap context */
  roadmapVision: string | null;
  currentFeatures: string[];
  plannedFeatures: string[];
  
  /** BMAD context */
  bmadTrack: string | null;
  bmadArtifacts: string[];
  
  /** Recent ideation context */
  recentIdeas: string[];
  
  /** Research context */
  competitorInsights: string[];
}

/**
 * Generate AI context from project bundle
 */
export function buildAIContext(bundle: ProjectBundle): AIGenerationContext {
  return {
    projectName: bundle.projectName,
    projectDescription: bundle.projectIndex?.description || '',
    techStack: bundle.projectIndex?.techStack || [],
    
    prdSummary: bundle.knowledgeBase.prd[0]?.content?.slice(0, 500) || null,
    requirementsSummary: bundle.knowledgeBase.requirements[0]?.content?.slice(0, 500) || null,
    erdSummary: bundle.knowledgeBase.data[0]?.content?.slice(0, 500) || null,
    uxSummary: bundle.knowledgeBase.uiux[0]?.content?.slice(0, 500) || null,
    
    roadmapVision: bundle.roadmap.roadmap?.vision || null,
    currentFeatures: bundle.roadmap.features
      .filter(f => f.status === 'in_progress')
      .map(f => f.title),
    plannedFeatures: bundle.roadmap.features
      .filter(f => f.status === 'planned')
      .map(f => f.title),
    
    bmadTrack: bundle.bmad.config.track,
    bmadArtifacts: bundle.bmad.artifacts.map(a => `${a.type}: ${a.title}`),
    
    recentIdeas: bundle.ideation.ideas
      .filter(i => i.status === 'draft')
      .slice(0, 5)
      .map(i => i.title),
    
    competitorInsights: bundle.research.competitors
      .slice(0, 3)
      .map(c => c.results.slice(0, 200)),
  };
}
