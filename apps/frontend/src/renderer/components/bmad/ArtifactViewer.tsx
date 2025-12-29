import { useState, type ReactNode } from 'react';
import { 
  FileText, 
  Edit3, 
  Save, 
  X, 
  CheckCircle2, 
  Clock,
  Eye,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Textarea } from '../ui/textarea';
import { Input } from '../ui/input';
import { ScrollArea } from '../ui/scroll-area';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import { cn } from '../../lib/utils';
import type { BMADArtifact, ArtifactStatus } from '../../../shared/types/bmad';
import { ARTIFACT_TYPE_INFO } from '../../../shared/types/bmad';

interface ArtifactViewerProps {
  artifact: BMADArtifact;
  onUpdate: (updates: { content?: string; title?: string; status?: ArtifactStatus }) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

export function ArtifactViewer({
  artifact,
  onUpdate,
  onDelete,
  onClose
}: ArtifactViewerProps): ReactNode {
  const [isEditing, setIsEditing] = useState(false);
  const [editedContent, setEditedContent] = useState(artifact.content);
  const [editedTitle, setEditedTitle] = useState(artifact.title);
  const [isSaving, setIsSaving] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const typeInfo = ARTIFACT_TYPE_INFO[artifact.type];

  const handleSave = async (): Promise<void> => {
    setIsSaving(true);
    try {
      await onUpdate({
        content: editedContent,
        title: editedTitle,
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = (): void => {
    setEditedContent(artifact.content);
    setEditedTitle(artifact.title);
    setIsEditing(false);
  };

  const handleStatusChange = async (status: ArtifactStatus): Promise<void> => {
    await onUpdate({ status });
  };

  const handleDelete = async (): Promise<void> => {
    await onDelete();
    setShowDeleteDialog(false);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-border px-4 py-3 flex items-center justify-between bg-card/50">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <FileText className="h-4 w-4 text-primary" />
          </div>
          <div>
            {isEditing ? (
              <Input
                value={editedTitle}
                onChange={(e) => setEditedTitle(e.target.value)}
                className="h-7 text-sm font-medium"
              />
            ) : (
              <h3 className="font-medium text-sm">{artifact.title}</h3>
            )}
            <p className="text-xs text-muted-foreground">
              {typeInfo?.name || artifact.type} • v{artifact.version}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              <Button size="sm" variant="ghost" onClick={handleCancel} disabled={isSaving}>
                <X className="h-4 w-4" />
              </Button>
              <Button size="sm" onClick={handleSave} disabled={isSaving}>
                <Save className="h-4 w-4 mr-1" />
                {isSaving ? 'Saving...' : 'Save'}
              </Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="ghost" onClick={() => setIsEditing(true)}>
                <Edit3 className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Status Bar */}
      <div className="border-b border-border px-4 py-2 flex items-center justify-between bg-muted/30">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Status:</span>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant={artifact.status === 'draft' ? 'default' : 'ghost'}
              className="h-6 text-xs"
              onClick={() => handleStatusChange('draft')}
            >
              <Clock className="h-3 w-3 mr-1" />
              Draft
            </Button>
            <Button
              size="sm"
              variant={artifact.status === 'review' ? 'default' : 'ghost'}
              className="h-6 text-xs"
              onClick={() => handleStatusChange('review')}
            >
              <Eye className="h-3 w-3 mr-1" />
              Review
            </Button>
            <Button
              size="sm"
              variant={artifact.status === 'approved' ? 'default' : 'ghost'}
              className={cn(
                'h-6 text-xs',
                artifact.status === 'approved' && 'bg-success hover:bg-success/90'
              )}
              onClick={() => handleStatusChange('approved')}
            >
              <CheckCircle2 className="h-3 w-3 mr-1" />
              Approved
            </Button>
          </div>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 text-xs text-destructive hover:text-destructive"
          onClick={() => setShowDeleteDialog(true)}
        >
          <Trash2 className="h-3 w-3 mr-1" />
          Delete
        </Button>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-4">
          {isEditing ? (
            <Textarea
              value={editedContent}
              onChange={(e) => setEditedContent(e.target.value)}
              className="min-h-[400px] font-mono text-sm"
              placeholder="Enter artifact content (Markdown supported)..."
            />
          ) : (
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <pre className="whitespace-pre-wrap font-mono text-sm bg-muted/50 p-4 rounded-lg overflow-x-auto">
                {artifact.content || 'No content yet. Click Edit to add content.'}
              </pre>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Footer */}
      <div className="border-t border-border px-4 py-2 text-xs text-muted-foreground flex items-center justify-between">
        <span>
          Created {new Date(artifact.createdAt).toLocaleDateString()} • 
          Updated {new Date(artifact.updatedAt).toLocaleDateString()}
        </span>
        {artifact.linkedTasks.length > 0 && (
          <span>{artifact.linkedTasks.length} linked task(s)</span>
        )}
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Artifact</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{artifact.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
