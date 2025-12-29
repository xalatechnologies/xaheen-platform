import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type Edge,
  type Node,
  BackgroundVariant
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Plus, Save, Undo2, Redo2, Download, AlertTriangle, Sparkles, Upload, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../ui/button';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '../ui/tooltip';
import { EntityNode, type EntityNodeData } from './EntityNode';
import { useERDStore } from '../../stores/erd-store';
import type { ERDEntity, ERDField, NodeLayout } from './types';

interface ERDCanvasProps {
  projectId: string;
  projectPath: string;
}

const nodeTypes = {
  entity: EntityNode
};

export function ERDCanvas({ projectId, projectPath }: ERDCanvasProps): React.ReactElement {
  const { t } = useTranslation('erd');
  const autoSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    canvas,
    isDirty,
    undoStack,
    redoStack,
    validationErrors,
    isGenerating,
    generationStatus,
    availableSources,
    loadCanvas,
    saveCanvas,
    addEntity,
    updateEntity,
    deleteEntity,
    addField,
    updateField,
    deleteField,
    updateNodeLayout,
    updateViewport,
    undo,
    redo,
    validate,
    exportToPrisma,
    exportToMermaid,
    findSources,
    generateFromFile,
    uploadAndGenerate
  } = useERDStore();

  const onAddField = useCallback(
    (entityId: string): void => {
      addField(entityId);
    },
    [addField]
  );

  const onUpdateField = useCallback(
    (entityId: string, fieldId: string, updates: Partial<ERDField>): void => {
      updateField(entityId, fieldId, updates);
    },
    [updateField]
  );

  const onDeleteField = useCallback(
    (entityId: string, fieldId: string): void => {
      deleteField(entityId, fieldId);
    },
    [deleteField]
  );

  const onUpdateEntity = useCallback(
    (entityId: string, updates: Partial<ERDEntity>): void => {
      updateEntity(entityId, updates);
    },
    [updateEntity]
  );

  const onDeleteEntity = useCallback(
    (entityId: string): void => {
      deleteEntity(entityId);
    },
    [deleteEntity]
  );

  const initialNodes: Node<EntityNodeData>[] = useMemo(() => {
    return canvas.entities.map((entity) => {
      const layout = canvas.layout.nodes.find((n) => n.id === entity.id);
      return {
        id: entity.id,
        type: 'entity',
        position: { x: layout?.x ?? 100, y: layout?.y ?? 100 },
        data: {
          entity,
          onAddField,
          onUpdateField,
          onDeleteField,
          onUpdateEntity,
          onDeleteEntity
        }
      };
    });
  }, [canvas.entities, canvas.layout.nodes, onAddField, onUpdateField, onDeleteField, onUpdateEntity, onDeleteEntity]);

  const initialEdges: Edge[] = useMemo(() => {
    return canvas.relationships.map((rel) => ({
      id: rel.id,
      source: rel.sourceEntityId,
      target: rel.targetEntityId,
      label: rel.name,
      type: 'smoothstep',
      animated: rel.cardinality === 'many-to-many'
    }));
  }, [canvas.relationships]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  useEffect(() => {
    setNodes(initialNodes);
  }, [initialNodes, setNodes]);

  useEffect(() => {
    setEdges(initialEdges);
  }, [initialEdges, setEdges]);

  useEffect(() => {
    loadCanvas(projectPath);
    findSources(projectPath);
  }, [projectPath, loadCanvas, findSources]);

  useEffect(() => {
    if (isDirty && autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }
    if (isDirty) {
      autoSaveTimeoutRef.current = setTimeout(() => {
        saveCanvas(projectPath);
      }, 2000);
    }
    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [isDirty, projectPath, saveCanvas]);

  const onConnect = useCallback(
    (connection: Connection): void => {
      setEdges((eds) => addEdge(connection, eds));
    },
    [setEdges]
  );

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node): void => {
      updateNodeLayout(node.id, {
        x: node.position.x,
        y: node.position.y
      });
    },
    [updateNodeLayout]
  );

  const handleAddEntity = useCallback((): void => {
    addEntity();
  }, [addEntity]);

  const handleSave = useCallback((): void => {
    saveCanvas(projectPath);
  }, [projectPath, saveCanvas]);

  const handleExportPrisma = useCallback(async (): Promise<void> => {
    const prismaSchema = exportToPrisma();
    try {
      await window.electronAPI.erd.exportPrisma(projectPath, prismaSchema);
    } catch (err) {
      console.error('Failed to export Prisma schema:', err);
    }
  }, [projectPath, exportToPrisma]);

  const handleExportMermaid = useCallback(async (): Promise<void> => {
    const mermaid = exportToMermaid();
    try {
      await window.electronAPI.erd.exportMermaid(projectPath, mermaid);
    } catch (err) {
      console.error('Failed to export Mermaid ERD:', err);
    }
  }, [projectPath, exportToMermaid]);

  const handleValidate = useCallback((): void => {
    validate();
  }, [validate]);

  const handleGenerateFromSource = useCallback(
    (sourcePath: string): void => {
      generateFromFile(sourcePath, `Project: ${projectPath}`);
    },
    [generateFromFile, projectPath]
  );

  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;
  const hasErrors = validationErrors.length > 0;

  return (
    <TooltipProvider>
      <div className="h-full w-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeDragStop={onNodeDragStop}
          nodeTypes={nodeTypes}
          fitView
          snapToGrid
          snapGrid={[16, 16]}
          defaultViewport={canvas.layout.viewport}
          onMoveEnd={(_event, viewport) => updateViewport(viewport)}
        >
          <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
          <Controls />
          <MiniMap
            nodeColor={(node) => {
              const entityData = node.data as EntityNodeData;
              return entityData.entity.color ?? '#3b82f6';
            }}
            maskColor="rgba(0, 0, 0, 0.1)"
          />

          <Panel position="top-left" className="flex items-center gap-2 bg-card/90 backdrop-blur-sm p-2 rounded-lg border border-border shadow-sm">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" onClick={handleAddEntity}>
                  <Plus className="h-4 w-4 mr-1" />
                  Add Entity
                </Button>
              </TooltipTrigger>
              <TooltipContent>Add a new entity/table</TooltipContent>
            </Tooltip>

            <div className="h-6 w-px bg-border" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant="ghost" onClick={undo} disabled={!canUndo}>
                  <Undo2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Undo (Ctrl+Z)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant="ghost" onClick={redo} disabled={!canRedo}>
                  <Redo2 className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Redo (Ctrl+Shift+Z)</TooltipContent>
            </Tooltip>

            <div className="h-6 w-px bg-border" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="icon" variant="ghost" onClick={handleSave} disabled={!isDirty}>
                  <Save className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Save (Ctrl+S)</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={handleValidate}
                  className={hasErrors ? 'text-destructive' : ''}
                >
                  <AlertTriangle className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {hasErrors ? `${validationErrors.length} validation errors` : 'Validate schema'}
              </TooltipContent>
            </Tooltip>
          </Panel>

          <Panel position="top-right" className="flex items-center gap-2 bg-card/90 backdrop-blur-sm p-2 rounded-lg border border-border shadow-sm">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="default"
                  onClick={uploadAndGenerate}
                  disabled={isGenerating}
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4 mr-1" />
                  )}
                  {isGenerating ? 'Generating...' : 'Upload ERD'}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {isGenerating
                  ? generationStatus ?? 'Analyzing...'
                  : 'Upload markdown file to generate ERD'}
              </TooltipContent>
            </Tooltip>

            {availableSources.length > 0 && (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleGenerateFromSource(availableSources[0])}
                      disabled={isGenerating}
                    >
                      <Sparkles className="h-4 w-4 mr-1" />
                      From Docs
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    Generate ERD from {availableSources[0].split('/').pop()}
                  </TooltipContent>
                </Tooltip>
              </>
            )}

            <div className="h-6 w-px bg-border" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" variant="outline" onClick={handleExportPrisma}>
                  <Download className="h-4 w-4 mr-1" />
                  Prisma
                </Button>
              </TooltipTrigger>
              <TooltipContent>Export to schema.prisma</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button size="sm" variant="outline" onClick={handleExportMermaid}>
                  <Download className="h-4 w-4 mr-1" />
                  Mermaid
                </Button>
              </TooltipTrigger>
              <TooltipContent>Export to erd.mmd</TooltipContent>
            </Tooltip>
          </Panel>

          {isDirty && (
            <Panel position="bottom-left" className="text-xs text-muted-foreground bg-card/90 backdrop-blur-sm px-2 py-1 rounded border border-border">
              Unsaved changes (auto-saving...)
            </Panel>
          )}
        </ReactFlow>
      </div>
    </TooltipProvider>
  );
}
