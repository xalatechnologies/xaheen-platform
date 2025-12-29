import { memo, useState, useCallback } from 'react';
import { Handle, Position } from '@xyflow/react';
import { Plus, Trash2, Key, Fingerprint, GripVertical } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '../ui/tooltip';
import type { ERDEntity, ERDField, PrismaFieldType } from './types';

const FIELD_TYPES: PrismaFieldType[] = [
  'String',
  'Int',
  'BigInt',
  'Float',
  'Decimal',
  'Boolean',
  'DateTime',
  'Json',
  'Bytes'
];

export interface EntityNodeData {
  entity: ERDEntity;
  onAddField: (entityId: string) => void;
  onUpdateField: (entityId: string, fieldId: string, updates: Partial<ERDField>) => void;
  onDeleteField: (entityId: string, fieldId: string) => void;
  onUpdateEntity: (entityId: string, updates: Partial<ERDEntity>) => void;
  onDeleteEntity: (entityId: string) => void;
  [key: string]: unknown;
}

export interface EntityNodeProps {
  data: EntityNodeData;
  selected?: boolean;
}

function EntityNodeComponent({ data, selected }: EntityNodeProps): React.ReactElement {
  const entity = data.entity;
  const [editingName, setEditingName] = useState(false);
  const [entityName, setEntityName] = useState(entity.name);

  const handleNameSubmit = useCallback((): void => {
    if (entityName.trim() && entityName !== entity.name) {
      data.onUpdateEntity(entity.id, { name: entityName.trim() });
    }
    setEditingName(false);
  }, [entityName, entity.name, entity.id, data]);

  const handleNameKeyDown = useCallback(
    (e: React.KeyboardEvent): void => {
      if (e.key === 'Enter') {
        handleNameSubmit();
      } else if (e.key === 'Escape') {
        setEntityName(entity.name);
        setEditingName(false);
      }
    },
    [handleNameSubmit, entity.name]
  );

  return (
    <div
      className={cn(
        'min-w-[280px] rounded-lg border-2 bg-card shadow-lg transition-shadow',
        selected ? 'border-primary shadow-xl' : 'border-border'
      )}
      style={{ borderTopColor: entity.color ?? '#3b82f6', borderTopWidth: '4px' }}
    >
      <Handle type="target" position={Position.Left} className="bg-primary! w-3! h-3!" />
      <Handle type="source" position={Position.Right} className="bg-primary! w-3! h-3!" />

      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/50 rounded-t-lg">
        <div className="flex items-center gap-2 flex-1">
          <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
          {editingName ? (
            <Input
              value={entityName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEntityName(e.target.value)}
              onBlur={handleNameSubmit}
              onKeyDown={handleNameKeyDown}
              className="h-7 text-sm font-semibold"
              autoFocus
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              className="text-sm font-semibold text-foreground hover:text-primary transition-colors"
            >
              {entity.name}
            </button>
          )}
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-destructive hover:text-destructive"
              onClick={() => data.onDeleteEntity(entity.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Delete entity</TooltipContent>
        </Tooltip>
      </div>

      {/* Fields */}
      <div className="divide-y divide-border">
        {entity.fields.map((field: ERDField) => (
          <FieldRow
            key={field.id}
            field={field}
            entityId={entity.id}
            onUpdate={data.onUpdateField}
            onDelete={data.onDeleteField}
          />
        ))}
      </div>

      {/* Add Field Button */}
      <div className="px-3 py-2 border-t border-border">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
          onClick={() => data.onAddField(entity.id)}
        >
          <Plus className="h-3.5 w-3.5" />
          Add field
        </Button>
      </div>
    </div>
  );
}

interface FieldRowProps {
  field: ERDField;
  entityId: string;
  onUpdate: (entityId: string, fieldId: string, updates: Partial<ERDField>) => void;
  onDelete: (entityId: string, fieldId: string) => void;
}

function FieldRow({ field, entityId, onUpdate, onDelete }: FieldRowProps): React.ReactElement {
  const [editing, setEditing] = useState(false);
  const [fieldName, setFieldName] = useState(field.name);

  const handleNameSubmit = useCallback((): void => {
    if (fieldName.trim() && fieldName !== field.name) {
      onUpdate(entityId, field.id, { name: fieldName.trim() });
    }
    setEditing(false);
  }, [fieldName, field.name, field.id, entityId, onUpdate]);

  const handleNameKeyDown = useCallback(
    (e: React.KeyboardEvent): void => {
      if (e.key === 'Enter') {
        handleNameSubmit();
      } else if (e.key === 'Escape') {
        setFieldName(field.name);
        setEditing(false);
      }
    },
    [handleNameSubmit, field.name]
  );

  const toggleAttribute = useCallback(
    (attr: 'isId' | 'isUnique' | 'isOptional'): void => {
      onUpdate(entityId, field.id, {
        attributes: { ...field.attributes, [attr]: !field.attributes[attr] }
      });
    },
    [entityId, field.id, field.attributes, onUpdate]
  );

  return (
    <div className="flex items-center gap-2 px-3 py-1.5 hover:bg-muted/30 group">
      {/* Field name */}
      <div className="flex-1 min-w-0">
        {editing ? (
          <Input
            value={fieldName}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFieldName(e.target.value)}
            onBlur={handleNameSubmit}
            onKeyDown={handleNameKeyDown}
            className="h-6 text-xs"
            autoFocus
          />
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="text-xs text-foreground hover:text-primary transition-colors truncate block w-full text-left"
          >
            {field.name}
            {field.attributes.isOptional && <span className="text-muted-foreground">?</span>}
          </button>
        )}
      </div>

      {/* Attribute icons */}
      <div className="flex items-center gap-0.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                'h-5 w-5',
                field.attributes.isId ? 'text-amber-500' : 'text-muted-foreground/50'
              )}
              onClick={() => toggleAttribute('isId')}
            >
              <Key className="h-3 w-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Primary key (@id)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                'h-5 w-5',
                field.attributes.isUnique ? 'text-blue-500' : 'text-muted-foreground/50'
              )}
              onClick={() => toggleAttribute('isUnique')}
            >
              <Fingerprint className="h-3 w-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Unique (@unique)</TooltipContent>
        </Tooltip>
      </div>

      {/* Type selector */}
      <Select
        value={field.type}
        onValueChange={(value) => onUpdate(entityId, field.id, { type: value })}
      >
        <SelectTrigger className="h-6 w-24 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {FIELD_TYPES.map((type) => (
            <SelectItem key={type} value={type} className="text-xs">
              {type}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Delete button */}
      <Button
        variant="ghost"
        size="icon"
        className="h-5 w-5 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={() => onDelete(entityId, field.id)}
      >
        <Trash2 className="h-3 w-3" />
      </Button>
    </div>
  );
}

export const EntityNode = memo(EntityNodeComponent);
