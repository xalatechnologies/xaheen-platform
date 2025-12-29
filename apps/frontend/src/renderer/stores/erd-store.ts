import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import type {
  ERDCanvasState,
  ERDEntity,
  ERDField,
  ERDRelationship,
  NodeLayout,
  Viewport,
  ValidationError
} from '../components/erd-canvas/types';
import { DEFAULT_CANVAS_STATE, ENTITY_COLORS } from '../components/erd-canvas/types';

interface ERDStoreState {
  canvas: ERDCanvasState;
  isDirty: boolean;
  undoStack: ERDCanvasState[];
  redoStack: ERDCanvasState[];
  validationErrors: ValidationError[];
  isLoading: boolean;
  isGenerating: boolean;
  generationStatus: string | null;
  availableSources: string[];
  error: string | null;
}

interface ERDStoreActions {
  loadCanvas: (projectPath: string) => Promise<void>;
  saveCanvas: (projectPath: string) => Promise<void>;
  resetCanvas: () => void;
  
  findSources: (projectPath: string) => Promise<void>;
  generateFromFile: (filePath: string, projectContext?: string) => Promise<void>;
  generateFromContent: (content: string, projectContext?: string) => Promise<void>;
  uploadAndGenerate: () => Promise<void>;
  setGeneratedCanvas: (canvas: ERDCanvasState) => void;
  
  addEntity: (name?: string, position?: { x: number; y: number }) => string;
  updateEntity: (entityId: string, updates: Partial<ERDEntity>) => void;
  deleteEntity: (entityId: string) => void;
  
  addField: (entityId: string) => void;
  updateField: (entityId: string, fieldId: string, updates: Partial<ERDField>) => void;
  deleteField: (entityId: string, fieldId: string) => void;
  
  addRelationship: (relationship: Omit<ERDRelationship, 'id'>) => void;
  updateRelationship: (relationshipId: string, updates: Partial<ERDRelationship>) => void;
  deleteRelationship: (relationshipId: string) => void;
  
  updateNodeLayout: (nodeId: string, layout: Partial<NodeLayout>) => void;
  updateViewport: (viewport: Viewport) => void;
  
  undo: () => void;
  redo: () => void;
  
  validate: () => ValidationError[];
  exportToPrisma: () => string;
  exportToMermaid: () => string;
}

type ERDStore = ERDStoreState & ERDStoreActions;

const MAX_UNDO_STACK = 50;

function pushToUndoStack(
  currentCanvas: ERDCanvasState,
  undoStack: ERDCanvasState[]
): ERDCanvasState[] {
  const newStack = [...undoStack, JSON.parse(JSON.stringify(currentCanvas))];
  if (newStack.length > MAX_UNDO_STACK) {
    return newStack.slice(-MAX_UNDO_STACK);
  }
  return newStack;
}

export const useERDStore = create<ERDStore>((set, get) => ({
  canvas: DEFAULT_CANVAS_STATE,
  isDirty: false,
  undoStack: [],
  redoStack: [],
  validationErrors: [],
  isLoading: false,
  isGenerating: false,
  generationStatus: null,
  availableSources: [],
  error: null,

  loadCanvas: async (projectPath: string): Promise<void> => {
    set({ isLoading: true, error: null });
    try {
      const result = await window.electronAPI.erd.loadCanvas(projectPath);
      if (result.success && result.data) {
        const canvas = result.data as ERDCanvasState;
        set({ canvas, isDirty: false, undoStack: [], redoStack: [] });
      } else {
        set({ canvas: DEFAULT_CANVAS_STATE, isDirty: false });
      }
    } catch {
      set({ canvas: DEFAULT_CANVAS_STATE, isDirty: false });
    } finally {
      set({ isLoading: false });
    }
  },

  saveCanvas: async (projectPath: string): Promise<void> => {
    const { canvas } = get();
    try {
      await window.electronAPI.erd.saveCanvas(projectPath, canvas);
      set({ isDirty: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save canvas';
      set({ error: message });
    }
  },

  resetCanvas: (): void => {
    set({
      canvas: DEFAULT_CANVAS_STATE,
      isDirty: false,
      undoStack: [],
      redoStack: [],
      validationErrors: []
    });
  },

  findSources: async (projectPath: string): Promise<void> => {
    try {
      const result = await window.electronAPI.erd.findSources(projectPath);
      if (result.success && result.data) {
        set({ availableSources: result.data });
      }
    } catch (err) {
      console.error('Failed to find ERD sources:', err);
    }
  },

  generateFromFile: async (filePath: string, projectContext?: string): Promise<void> => {
    set({ isGenerating: true, generationStatus: 'Analyzing document...', error: null });
    try {
      const result = await window.electronAPI.erd.generateFromFile(filePath, projectContext);
      if (result.success && result.data) {
        const canvas = result.data as ERDCanvasState;
        set({
          canvas,
          isDirty: true,
          undoStack: [],
          redoStack: [],
          isGenerating: false,
          generationStatus: null
        });
      } else {
        set({
          isGenerating: false,
          generationStatus: null,
          error: result.error ?? 'Generation failed'
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Generation failed';
      set({ isGenerating: false, generationStatus: null, error: message });
    }
  },

  generateFromContent: async (content: string, projectContext?: string): Promise<void> => {
    set({ isGenerating: true, generationStatus: 'Analyzing content...', error: null });
    try {
      const result = await window.electronAPI.erd.generateFromContent(content, projectContext);
      if (result.success && result.data) {
        const canvas = result.data as ERDCanvasState;
        set({
          canvas,
          isDirty: true,
          undoStack: [],
          redoStack: [],
          isGenerating: false,
          generationStatus: null
        });
      } else {
        set({
          isGenerating: false,
          generationStatus: null,
          error: result.error ?? 'Generation failed'
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Generation failed';
      set({ isGenerating: false, generationStatus: null, error: message });
    }
  },

  setGeneratedCanvas: (canvas: ERDCanvasState): void => {
    set({
      canvas,
      isDirty: true,
      undoStack: [],
      redoStack: [],
      isGenerating: false,
      generationStatus: null
    });
  },

  uploadAndGenerate: async (): Promise<void> => {
    try {
      const fileResult = await window.electronAPI.erd.selectFile();
      if (!fileResult.success || !fileResult.data) {
        return;
      }

      const { content, filePath } = fileResult.data;
      set({ isGenerating: true, generationStatus: `Processing ${filePath.split('/').pop()}...`, error: null });

      const result = await window.electronAPI.erd.generateFromContent(content);
      if (result.success && result.data) {
        const canvas = result.data as ERDCanvasState;
        set({
          canvas,
          isDirty: true,
          undoStack: [],
          redoStack: [],
          isGenerating: false,
          generationStatus: null
        });
      } else {
        set({
          isGenerating: false,
          generationStatus: null,
          error: result.error ?? 'Generation failed'
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      set({ isGenerating: false, generationStatus: null, error: message });
    }
  },

  addEntity: (name?: string, position?: { x: number; y: number }): string => {
    const { canvas, undoStack } = get();
    const entityId = uuidv4();
    const colorIndex = canvas.entities.length % ENTITY_COLORS.length;
    
    const newEntity: ERDEntity = {
      id: entityId,
      name: name ?? `Entity${canvas.entities.length + 1}`,
      fields: [
        {
          id: uuidv4(),
          name: 'id',
          type: 'String',
          attributes: {
            isId: true,
            isUnique: true,
            isOptional: false,
            isArray: false,
            defaultValue: 'cuid()'
          }
        }
      ],
      color: ENTITY_COLORS[colorIndex]
    };

    const newLayout: NodeLayout = {
      id: entityId,
      x: position?.x ?? 100 + canvas.entities.length * 50,
      y: position?.y ?? 100 + canvas.entities.length * 50
    };

    set({
      canvas: {
        ...canvas,
        entities: [...canvas.entities, newEntity],
        layout: {
          ...canvas.layout,
          nodes: [...canvas.layout.nodes, newLayout]
        }
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });

    return entityId;
  },

  updateEntity: (entityId: string, updates: Partial<ERDEntity>): void => {
    const { canvas, undoStack } = get();
    set({
      canvas: {
        ...canvas,
        entities: canvas.entities.map((e) =>
          e.id === entityId ? { ...e, ...updates } : e
        )
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  deleteEntity: (entityId: string): void => {
    const { canvas, undoStack } = get();
    set({
      canvas: {
        ...canvas,
        entities: canvas.entities.filter((e) => e.id !== entityId),
        relationships: canvas.relationships.filter(
          (r) => r.sourceEntityId !== entityId && r.targetEntityId !== entityId
        ),
        layout: {
          ...canvas.layout,
          nodes: canvas.layout.nodes.filter((n) => n.id !== entityId)
        }
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  addField: (entityId: string): void => {
    const { canvas, undoStack } = get();
    const entity = canvas.entities.find((e) => e.id === entityId);
    if (!entity) return;

    const newField: ERDField = {
      id: uuidv4(),
      name: `field${entity.fields.length + 1}`,
      type: 'String',
      attributes: {
        isId: false,
        isUnique: false,
        isOptional: false,
        isArray: false
      }
    };

    set({
      canvas: {
        ...canvas,
        entities: canvas.entities.map((e) =>
          e.id === entityId ? { ...e, fields: [...e.fields, newField] } : e
        )
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  updateField: (entityId: string, fieldId: string, updates: Partial<ERDField>): void => {
    const { canvas, undoStack } = get();
    set({
      canvas: {
        ...canvas,
        entities: canvas.entities.map((e) =>
          e.id === entityId
            ? {
                ...e,
                fields: e.fields.map((f) =>
                  f.id === fieldId ? { ...f, ...updates } : f
                )
              }
            : e
        )
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  deleteField: (entityId: string, fieldId: string): void => {
    const { canvas, undoStack } = get();
    set({
      canvas: {
        ...canvas,
        entities: canvas.entities.map((e) =>
          e.id === entityId
            ? { ...e, fields: e.fields.filter((f) => f.id !== fieldId) }
            : e
        )
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  addRelationship: (relationship: Omit<ERDRelationship, 'id'>): void => {
    const { canvas, undoStack } = get();
    const newRelationship: ERDRelationship = {
      ...relationship,
      id: uuidv4()
    };

    set({
      canvas: {
        ...canvas,
        relationships: [...canvas.relationships, newRelationship]
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  updateRelationship: (relationshipId: string, updates: Partial<ERDRelationship>): void => {
    const { canvas, undoStack } = get();
    set({
      canvas: {
        ...canvas,
        relationships: canvas.relationships.map((r) =>
          r.id === relationshipId ? { ...r, ...updates } : r
        )
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  deleteRelationship: (relationshipId: string): void => {
    const { canvas, undoStack } = get();
    set({
      canvas: {
        ...canvas,
        relationships: canvas.relationships.filter((r) => r.id !== relationshipId)
      },
      undoStack: pushToUndoStack(canvas, undoStack),
      redoStack: [],
      isDirty: true
    });
  },

  updateNodeLayout: (nodeId: string, layout: Partial<NodeLayout>): void => {
    const { canvas } = get();
    const existingNode = canvas.layout.nodes.find((n) => n.id === nodeId);
    
    set({
      canvas: {
        ...canvas,
        layout: {
          ...canvas.layout,
          nodes: existingNode
            ? canvas.layout.nodes.map((n) =>
                n.id === nodeId ? { ...n, ...layout } : n
              )
            : [...canvas.layout.nodes, { id: nodeId, x: 0, y: 0, ...layout }]
        }
      },
      isDirty: true
    });
  },

  updateViewport: (viewport: Viewport): void => {
    const { canvas } = get();
    set({
      canvas: {
        ...canvas,
        layout: {
          ...canvas.layout,
          viewport
        }
      }
    });
  },

  undo: (): void => {
    const { undoStack, canvas, redoStack } = get();
    if (undoStack.length === 0) return;

    const previousState = undoStack[undoStack.length - 1];
    set({
      canvas: previousState,
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, JSON.parse(JSON.stringify(canvas))],
      isDirty: true
    });
  },

  redo: (): void => {
    const { redoStack, canvas, undoStack } = get();
    if (redoStack.length === 0) return;

    const nextState = redoStack[redoStack.length - 1];
    set({
      canvas: nextState,
      redoStack: redoStack.slice(0, -1),
      undoStack: [...undoStack, JSON.parse(JSON.stringify(canvas))],
      isDirty: true
    });
  },

  validate: (): ValidationError[] => {
    const { canvas } = get();
    const errors: ValidationError[] = [];

    for (const entity of canvas.entities) {
      const hasId = entity.fields.some((f) => f.attributes.isId);
      if (!hasId) {
        errors.push({
          entityId: entity.id,
          message: `Entity "${entity.name}" must have a primary key (@id)`,
          severity: 'error'
        });
      }

      const fieldNames = entity.fields.map((f) => f.name);
      const duplicates = fieldNames.filter(
        (name, idx) => fieldNames.indexOf(name) !== idx
      );
      for (const dup of duplicates) {
        errors.push({
          entityId: entity.id,
          message: `Duplicate field name "${dup}" in entity "${entity.name}"`,
          severity: 'error'
        });
      }
    }

    for (const rel of canvas.relationships) {
      const sourceExists = canvas.entities.some((e) => e.id === rel.sourceEntityId);
      const targetExists = canvas.entities.some((e) => e.id === rel.targetEntityId);

      if (!sourceExists) {
        errors.push({
          entityId: rel.sourceEntityId,
          message: `Relationship "${rel.name}" references non-existent source entity`,
          severity: 'error'
        });
      }
      if (!targetExists) {
        errors.push({
          entityId: rel.targetEntityId,
          message: `Relationship "${rel.name}" references non-existent target entity`,
          severity: 'error'
        });
      }
    }

    set({ validationErrors: errors });
    return errors;
  },

  exportToPrisma: (): string => {
    const { canvas } = get();
    const lines: string[] = [
      '// Generated by ERD Canvas',
      '// Source: docs/knowledge_base/data/erd.canvas.json',
      '',
      'generator client {',
      '  provider = "prisma-client-js"',
      '}',
      '',
      'datasource db {',
      '  provider = "postgresql"',
      '  url      = env("DATABASE_URL")',
      '}',
      ''
    ];

    for (const entity of canvas.entities) {
      lines.push(`model ${entity.name} {`);
      
      for (const field of entity.fields) {
        let fieldLine = `  ${field.name} ${field.type}`;
        if (field.attributes.isArray) fieldLine += '[]';
        if (field.attributes.isOptional) fieldLine += '?';
        
        const attrs: string[] = [];
        if (field.attributes.isId) attrs.push('@id');
        if (field.attributes.isUnique) attrs.push('@unique');
        if (field.attributes.defaultValue) {
          attrs.push(`@default(${field.attributes.defaultValue})`);
        }
        if (field.attributes.updatedAt) attrs.push('@updatedAt');
        
        if (attrs.length > 0) {
          fieldLine += ' ' + attrs.join(' ');
        }
        
        lines.push(fieldLine);
      }
      
      lines.push('}');
      lines.push('');
    }

    return lines.join('\n');
  },

  exportToMermaid: (): string => {
    const { canvas } = get();
    const lines: string[] = [
      '---',
      'title: ERD',
      '---',
      '',
      'erDiagram'
    ];

    for (const entity of canvas.entities) {
      lines.push(`  ${entity.name} {`);
      for (const field of entity.fields) {
        const pk = field.attributes.isId ? 'PK' : '';
        const uk = field.attributes.isUnique && !field.attributes.isId ? 'UK' : '';
        const marker = pk || uk ? ` "${pk}${uk}"` : '';
        lines.push(`    ${field.type} ${field.name}${marker}`);
      }
      lines.push('  }');
    }

    for (const rel of canvas.relationships) {
      const source = canvas.entities.find((e) => e.id === rel.sourceEntityId);
      const target = canvas.entities.find((e) => e.id === rel.targetEntityId);
      if (!source || !target) continue;

      let connector = '--';
      switch (rel.cardinality) {
        case 'one-to-one':
          connector = '||--||';
          break;
        case 'one-to-many':
          connector = '||--o{';
          break;
        case 'many-to-many':
          connector = '}o--o{';
          break;
      }

      lines.push(`  ${source.name} ${connector} ${target.name} : "${rel.name}"`);
    }

    return lines.join('\n');
  }
}));
