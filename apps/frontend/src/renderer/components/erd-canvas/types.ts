/**
 * ERD Canvas Types
 * Defines the data model for the visual ERD editor
 */

/** Prisma-compatible field types */
export type PrismaFieldType =
  | 'String'
  | 'Int'
  | 'BigInt'
  | 'Float'
  | 'Decimal'
  | 'Boolean'
  | 'DateTime'
  | 'Json'
  | 'Bytes';

/** Field attributes for Prisma schema generation */
export interface FieldAttributes {
  isId: boolean;
  isUnique: boolean;
  isOptional: boolean;
  isArray: boolean;
  defaultValue?: string;
  updatedAt?: boolean;
}

/** A field within an entity/model */
export interface ERDField {
  id: string;
  name: string;
  type: PrismaFieldType | string;
  attributes: FieldAttributes;
}

/** Relationship cardinality */
export type Cardinality = 'one-to-one' | 'one-to-many' | 'many-to-many';

/** A relationship between two entities */
export interface ERDRelationship {
  id: string;
  name: string;
  sourceEntityId: string;
  sourceFieldId?: string;
  targetEntityId: string;
  targetFieldId?: string;
  cardinality: Cardinality;
  onDelete?: 'Cascade' | 'SetNull' | 'Restrict' | 'NoAction';
  onUpdate?: 'Cascade' | 'SetNull' | 'Restrict' | 'NoAction';
}

/** An entity/model in the ERD */
export interface ERDEntity {
  id: string;
  name: string;
  fields: ERDField[];
  color?: string;
}

/** Layout information for a node */
export interface NodeLayout {
  id: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
}

/** Viewport state */
export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

/** Canvas layout state */
export interface CanvasLayout {
  nodes: NodeLayout[];
  viewport: Viewport;
}

/** The complete ERD canvas state (persisted to erd.canvas.json) */
export interface ERDCanvasState {
  version: number;
  entities: ERDEntity[];
  relationships: ERDRelationship[];
  layout: CanvasLayout;
}

/** Validation error for an entity or field */
export interface ValidationError {
  entityId: string;
  fieldId?: string;
  message: string;
  severity: 'error' | 'warning';
}

/** Default empty canvas state */
export const DEFAULT_CANVAS_STATE: ERDCanvasState = {
  version: 1,
  entities: [],
  relationships: [],
  layout: {
    nodes: [],
    viewport: { x: 0, y: 0, zoom: 1 }
  }
};

/** Entity color palette */
export const ENTITY_COLORS = [
  '#3b82f6', // blue
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ef4444', // red
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#84cc16'  // lime
] as const;
