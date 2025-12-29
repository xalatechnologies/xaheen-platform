/**
 * Unified Project Resources Store
 * 
 * Single source of truth for all project content and resources.
 * All features (KB, Ideation, Roadmap, BMAD, ERD, Research) access this store.
 */

import { create } from 'zustand';
import type {
  ProjectBundle,
  KnowledgeBaseBundle,
  ResearchBundle,
  IdeationBundle,
  RoadmapBundle,
  BMADBundle,
  ERDBundle,
  SpecsBundle,
  ResourceLoadingState,
  ResourceErrorState,
  AIGenerationContext,
  buildAIContext
} from '../../shared/types/project-resources';

// ============================================
// Store State Interface
// ============================================

interface ProjectResourcesState {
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
  
  /** Current project ID */
  currentProjectId: string | null;
}

// ============================================
// Store Actions Interface
// ============================================

interface ProjectResourcesActions {
  /** Initialize store for a project */
  initializeProject: (projectId: string, projectPath: string, projectName: string) => void;
  
  /** Load all resources for current project */
  loadAllResources: () => Promise<void>;
  
  /** Load specific resource type */
  loadKnowledgeBase: () => Promise<void>;
  loadResearch: () => Promise<void>;
  loadIdeation: () => Promise<void>;
  loadRoadmap: () => Promise<void>;
  loadBMAD: () => Promise<void>;
  loadERD: () => Promise<void>;
  loadSpecs: () => Promise<void>;
  loadProjectIndex: () => Promise<void>;
  
  /** Update specific resource */
  updateKnowledgeBase: (kb: Partial<KnowledgeBaseBundle>) => void;
  updateResearch: (research: Partial<ResearchBundle>) => void;
  updateIdeation: (ideation: Partial<IdeationBundle>) => void;
  updateRoadmap: (roadmap: Partial<RoadmapBundle>) => void;
  updateBMAD: (bmad: Partial<BMADBundle>) => void;
  updateERD: (erd: Partial<ERDBundle>) => void;
  updateSpecs: (specs: Partial<SpecsBundle>) => void;
  
  /** Get AI generation context */
  getAIContext: () => AIGenerationContext | null;
  
  /** Clear all resources */
  clearAll: () => void;
  
  /** Refresh all resources */
  refreshAll: () => Promise<void>;
}

// ============================================
// Initial State
// ============================================

const initialLoadingState: ResourceLoadingState = {
  knowledgeBase: false,
  research: false,
  ideation: false,
  roadmap: false,
  bmad: false,
  erd: false,
  specs: false,
  projectIndex: false,
};

const initialErrorState: ResourceErrorState = {
  knowledgeBase: null,
  research: null,
  ideation: null,
  roadmap: null,
  bmad: null,
  erd: null,
  specs: null,
  projectIndex: null,
};

const createEmptyBundle = (projectId: string, projectPath: string, projectName: string): ProjectBundle => ({
  projectId,
  projectPath,
  projectName,
  
  knowledgeBase: {
    prd: [],
    requirements: [],
    data: [],
    uiux: [],
    decisions: [],
    tasks: [],
    bmad: [],
    chunks: [],
    lastIndexed: null,
  },
  
  research: {
    competitors: [],
    technology: [],
    market: [],
    user: [],
  },
  
  ideation: {
    session: null,
    ideas: [],
    config: {
      enabledTypes: ['code_improvements', 'ui_ux_improvements', 'security_hardening'],
      includeRoadmapContext: true,
      includeKanbanContext: true,
      includeBmadContext: true,
      includeKbContext: true,
    },
  },
  
  roadmap: {
    roadmap: null,
    features: [],
    competitorAnalysis: null,
  },
  
  bmad: {
    config: {
      track: null,
      agents: [],
    },
    artifacts: [],
    completion: {
      total: 0,
      completed: 0,
      approved: 0,
    },
  },
  
  erd: {
    canvas: null,
    prismaSchema: null,
    mermaidDiagram: null,
  },
  
  specs: {
    specs: [],
    activeSpecId: null,
  },
  
  projectIndex: null,
  
  loadedAt: new Date().toISOString(),
  lastSyncedAt: null,
});

// ============================================
// Store Implementation
// ============================================

export const useProjectResourcesStore = create<ProjectResourcesState & ProjectResourcesActions>((set, get) => ({
  // Initial state
  bundle: null,
  loading: initialLoadingState,
  errors: initialErrorState,
  initialized: false,
  isLoading: false,
  currentProjectId: null,

  // Initialize project
  initializeProject: (projectId, projectPath, projectName) => {
    const currentId = get().currentProjectId;
    if (currentId === projectId) return; // Already initialized
    
    set({
      bundle: createEmptyBundle(projectId, projectPath, projectName),
      currentProjectId: projectId,
      initialized: false,
      loading: initialLoadingState,
      errors: initialErrorState,
    });
  },

  // Load all resources
  loadAllResources: async () => {
    const state = get();
    if (!state.bundle) return;
    
    set({ isLoading: true });
    
    await Promise.all([
      state.loadKnowledgeBase(),
      state.loadResearch(),
      state.loadIdeation(),
      state.loadRoadmap(),
      state.loadBMAD(),
      state.loadERD(),
      state.loadSpecs(),
      state.loadProjectIndex(),
    ]);
    
    set({ 
      isLoading: false, 
      initialized: true,
      bundle: state.bundle ? {
        ...state.bundle,
        lastSyncedAt: new Date().toISOString(),
      } : null,
    });
  },

  // Load Knowledge Base
  loadKnowledgeBase: async () => {
    const { bundle } = get();
    if (!bundle) return;
    
    set(s => ({ loading: { ...s.loading, knowledgeBase: true } }));
    
    try {
      // Load KB documents from each category
      const categories = ['prd', 'requirements', 'data', 'ui-ux', 'decisions', 'tasks', 'bmad'];
      const kbBundle: Partial<KnowledgeBaseBundle> = {};
      
      for (const category of categories) {
        try {
          const result = await window.electronAPI.kb.listFiles(bundle.projectPath, category as 'prd');
          const docs = await Promise.all(
            (result.files || []).slice(0, 10).map(async (file: { path: string; name: string }) => {
              try {
                const content = await window.electronAPI.kb.readFile(bundle.projectPath, file.path);
                return {
                  id: file.path,
                  path: file.path,
                  category,
                  title: file.name,
                  content: content.content || '',
                };
              } catch {
                return null;
              }
            })
          );
          
          const key = category === 'ui-ux' ? 'uiux' : category;
          (kbBundle as Record<string, unknown>)[key] = docs.filter(Boolean);
        } catch {
          // Category might not exist
        }
      }
      
      set(s => ({
        bundle: s.bundle ? {
          ...s.bundle,
          knowledgeBase: { ...s.bundle.knowledgeBase, ...kbBundle },
        } : null,
        loading: { ...s.loading, knowledgeBase: false },
        errors: { ...s.errors, knowledgeBase: null },
      }));
    } catch (err) {
      set(s => ({
        loading: { ...s.loading, knowledgeBase: false },
        errors: { ...s.errors, knowledgeBase: err instanceof Error ? err.message : 'Failed to load KB' },
      }));
    }
  },

  // Load Research (placeholder - implement when research service exists)
  loadResearch: async () => {
    set(s => ({ loading: { ...s.loading, research: false } }));
  },

  // Load Ideation
  loadIdeation: async () => {
    const { bundle } = get();
    if (!bundle) return;
    
    set(s => ({ loading: { ...s.loading, ideation: true } }));
    
    try {
      const result = await window.electronAPI.getIdeas(bundle.projectId);
      
      set(s => ({
        bundle: s.bundle ? {
          ...s.bundle,
          ideation: {
            ...s.bundle.ideation,
            ideas: result.success ? (result.ideas || []) : [],
          },
        } : null,
        loading: { ...s.loading, ideation: false },
        errors: { ...s.errors, ideation: null },
      }));
    } catch (err) {
      set(s => ({
        loading: { ...s.loading, ideation: false },
        errors: { ...s.errors, ideation: err instanceof Error ? err.message : 'Failed to load ideation' },
      }));
    }
  },

  // Load Roadmap
  loadRoadmap: async () => {
    const { bundle } = get();
    if (!bundle) return;
    
    set(s => ({ loading: { ...s.loading, roadmap: true } }));
    
    try {
      const result = await window.electronAPI.loadRoadmap(bundle.projectPath);
      
      set(s => ({
        bundle: s.bundle ? {
          ...s.bundle,
          roadmap: {
            roadmap: result.success ? result.roadmap : null,
            features: result.success && result.roadmap?.phases 
              ? result.roadmap.phases.flatMap((p: { features?: unknown[] }) => p.features || [])
              : [],
            competitorAnalysis: null,
          },
        } : null,
        loading: { ...s.loading, roadmap: false },
        errors: { ...s.errors, roadmap: null },
      }));
    } catch (err) {
      set(s => ({
        loading: { ...s.loading, roadmap: false },
        errors: { ...s.errors, roadmap: err instanceof Error ? err.message : 'Failed to load roadmap' },
      }));
    }
  },

  // Load BMAD
  loadBMAD: async () => {
    const { bundle } = get();
    if (!bundle) return;
    
    set(s => ({ loading: { ...s.loading, bmad: true } }));
    
    try {
      const artifactsResult = await window.electronAPI.bmad.listArtifacts(bundle.projectPath, bundle.projectId);
      
      set(s => ({
        bundle: s.bundle ? {
          ...s.bundle,
          bmad: {
            ...s.bundle.bmad,
            artifacts: artifactsResult.artifacts || [],
            completion: {
              total: 3, // Default for bmad track
              completed: (artifactsResult.artifacts || []).length,
              approved: (artifactsResult.artifacts || []).filter((a: { status: string }) => a.status === 'approved').length,
            },
          },
        } : null,
        loading: { ...s.loading, bmad: false },
        errors: { ...s.errors, bmad: null },
      }));
    } catch (err) {
      set(s => ({
        loading: { ...s.loading, bmad: false },
        errors: { ...s.errors, bmad: err instanceof Error ? err.message : 'Failed to load BMAD' },
      }));
    }
  },

  // Load ERD
  loadERD: async () => {
    const { bundle } = get();
    if (!bundle) return;
    
    set(s => ({ loading: { ...s.loading, erd: true } }));
    
    try {
      const result = await window.electronAPI.erd.loadERD(bundle.projectPath);
      
      set(s => ({
        bundle: s.bundle ? {
          ...s.bundle,
          erd: {
            canvas: result.success ? result.canvas : null,
            prismaSchema: null,
            mermaidDiagram: null,
          },
        } : null,
        loading: { ...s.loading, erd: false },
        errors: { ...s.errors, erd: null },
      }));
    } catch (err) {
      set(s => ({
        loading: { ...s.loading, erd: false },
        errors: { ...s.errors, erd: err instanceof Error ? err.message : 'Failed to load ERD' },
      }));
    }
  },

  // Load Specs (placeholder)
  loadSpecs: async () => {
    set(s => ({ loading: { ...s.loading, specs: false } }));
  },

  // Load Project Index
  loadProjectIndex: async () => {
    const { bundle } = get();
    if (!bundle) return;
    
    set(s => ({ loading: { ...s.loading, projectIndex: true } }));
    
    try {
      const result = await window.electronAPI.getProjectContext(bundle.projectId);
      
      set(s => ({
        bundle: s.bundle ? {
          ...s.bundle,
          projectIndex: result.success && result.data?.projectIndex ? {
            name: result.data.projectIndex.name || bundle.projectName,
            description: result.data.projectIndex.description || '',
            techStack: result.data.projectIndex.techStack || [],
            structure: result.data.projectIndex.structure || null,
          } : null,
        } : null,
        loading: { ...s.loading, projectIndex: false },
        errors: { ...s.errors, projectIndex: null },
      }));
    } catch (err) {
      set(s => ({
        loading: { ...s.loading, projectIndex: false },
        errors: { ...s.errors, projectIndex: err instanceof Error ? err.message : 'Failed to load project index' },
      }));
    }
  },

  // Update methods
  updateKnowledgeBase: (kb) => set(s => ({
    bundle: s.bundle ? {
      ...s.bundle,
      knowledgeBase: { ...s.bundle.knowledgeBase, ...kb },
    } : null,
  })),

  updateResearch: (research) => set(s => ({
    bundle: s.bundle ? {
      ...s.bundle,
      research: { ...s.bundle.research, ...research },
    } : null,
  })),

  updateIdeation: (ideation) => set(s => ({
    bundle: s.bundle ? {
      ...s.bundle,
      ideation: { ...s.bundle.ideation, ...ideation },
    } : null,
  })),

  updateRoadmap: (roadmap) => set(s => ({
    bundle: s.bundle ? {
      ...s.bundle,
      roadmap: { ...s.bundle.roadmap, ...roadmap },
    } : null,
  })),

  updateBMAD: (bmad) => set(s => ({
    bundle: s.bundle ? {
      ...s.bundle,
      bmad: { ...s.bundle.bmad, ...bmad },
    } : null,
  })),

  updateERD: (erd) => set(s => ({
    bundle: s.bundle ? {
      ...s.bundle,
      erd: { ...s.bundle.erd, ...erd },
    } : null,
  })),

  updateSpecs: (specs) => set(s => ({
    bundle: s.bundle ? {
      ...s.bundle,
      specs: { ...s.bundle.specs, ...specs },
    } : null,
  })),

  // Get AI context
  getAIContext: () => {
    const { bundle } = get();
    if (!bundle) return null;
    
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
        .filter((f: { status?: string }) => f.status === 'in_progress')
        .map((f: { title: string }) => f.title),
      plannedFeatures: bundle.roadmap.features
        .filter((f: { status?: string }) => f.status === 'planned')
        .map((f: { title: string }) => f.title),
      
      bmadTrack: bundle.bmad.config.track,
      bmadArtifacts: bundle.bmad.artifacts.map(a => `${a.type}: ${a.title}`),
      
      recentIdeas: bundle.ideation.ideas
        .filter((i: { status?: string }) => i.status === 'draft')
        .slice(0, 5)
        .map((i: { title: string }) => i.title),
      
      competitorInsights: bundle.research.competitors
        .slice(0, 3)
        .map(c => c.results.slice(0, 200)),
    };
  },

  // Clear all
  clearAll: () => set({
    bundle: null,
    loading: initialLoadingState,
    errors: initialErrorState,
    initialized: false,
    isLoading: false,
    currentProjectId: null,
  }),

  // Refresh all
  refreshAll: async () => {
    const state = get();
    if (!state.bundle) return;
    await state.loadAllResources();
  },
}));

// ============================================
// Helper Hooks
// ============================================

/** Get current project bundle */
export const useProjectBundle = () => useProjectResourcesStore(s => s.bundle);

/** Get loading state */
export const useResourcesLoading = () => useProjectResourcesStore(s => s.loading);

/** Get error state */
export const useResourcesErrors = () => useProjectResourcesStore(s => s.errors);

/** Get AI generation context */
export const useAIContext = () => useProjectResourcesStore(s => s.getAIContext());

/** Get specific resource bundle */
export const useKnowledgeBase = () => useProjectResourcesStore(s => s.bundle?.knowledgeBase);
export const useResearch = () => useProjectResourcesStore(s => s.bundle?.research);
export const useIdeation = () => useProjectResourcesStore(s => s.bundle?.ideation);
export const useRoadmapBundle = () => useProjectResourcesStore(s => s.bundle?.roadmap);
export const useBMADBundle = () => useProjectResourcesStore(s => s.bundle?.bmad);
export const useERDBundle = () => useProjectResourcesStore(s => s.bundle?.erd);
export const useSpecsBundle = () => useProjectResourcesStore(s => s.bundle?.specs);
