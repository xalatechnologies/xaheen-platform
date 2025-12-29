/**
 * Task Assets Component
 *
 * Displays and manages file attachments for a task.
 * Uses Supabase storage for upload/download.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Paperclip, Upload, Trash2, Download, Image, FileText, X, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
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
import type { StoredAsset } from '../../../shared/types/storage-providers';

interface TaskAssetsProps {
  taskId: string;
  projectId: string;
  disabled?: boolean;
}

// Asset type display names and icons
const ASSET_TYPE_CONFIG: Record<string, { label: string; icon: typeof Image }> = {
  image: { label: 'Image', icon: Image },
  sketch: { label: 'Sketch', icon: FileText },
  wireframe: { label: 'Wireframe', icon: FileText },
  mockup: { label: 'Mockup', icon: Image },
  diagram: { label: 'Diagram', icon: FileText },
  screenshot: { label: 'Screenshot', icon: Image },
  export: { label: 'Export', icon: FileText },
};

type AssetType = 'image' | 'sketch' | 'wireframe' | 'mockup' | 'diagram' | 'screenshot' | 'export';

export function TaskAssets({ taskId, projectId, disabled }: TaskAssetsProps) {
  const [assets, setAssets] = useState<StoredAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deleteAsset, setDeleteAsset] = useState<StoredAsset | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load assets on mount
  useEffect(() => {
    loadAssets();
  }, [projectId]);

  const loadAssets = async () => {
    setIsLoading(true);
    try {
      const result = await window.electronAPI.supabase?.getAssets(projectId, {
        documentId: taskId, // Filter by task
      });
      if (result?.success) {
        setAssets(result.assets || []);
      }
    } catch {
      // Silently ignore - Supabase may not be configured
    } finally {
      setIsLoading(false);
    }
  };

  // Detect asset type from MIME type
  const detectAssetType = (mimeType: string, fileName: string): AssetType => {
    if (mimeType.startsWith('image/')) {
      // Check for specific image types based on filename hints
      const lowerName = fileName.toLowerCase();
      if (lowerName.includes('screenshot')) return 'screenshot';
      if (lowerName.includes('mockup')) return 'mockup';
      if (lowerName.includes('wireframe')) return 'wireframe';
      if (lowerName.includes('diagram')) return 'diagram';
      if (lowerName.includes('sketch')) return 'sketch';
      return 'image';
    }
    return 'export';
  };

  // Handle file upload
  const handleUpload = useCallback(async (files: FileList) => {
    if (!files.length || disabled) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      for (const file of Array.from(files)) {
        const buffer = await file.arrayBuffer();
        const assetType = detectAssetType(file.type, file.name);

        const result = await window.electronAPI.supabase?.uploadAsset(
          projectId,
          buffer,
          {
            fileName: file.name,
            mimeType: file.type,
            type: assetType,
            category: 'task-attachment',
            description: `Attached to task ${taskId}`,
          }
        );

        if (!result?.success) {
          throw new Error(result?.error || 'Upload failed');
        }
      }

      // Reload assets after upload
      await loadAssets();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload file');
    } finally {
      setIsUploading(false);
    }
  }, [projectId, taskId, disabled]);

  // Handle delete confirmation
  const handleDelete = async () => {
    if (!deleteAsset) return;

    setIsDeleting(true);
    try {
      const result = await window.electronAPI.supabase?.deleteAsset(deleteAsset.id);
      if (result?.success) {
        setAssets(prev => prev.filter(a => a.id !== deleteAsset.id));
      }
    } catch {
      // Silently ignore
    } finally {
      setIsDeleting(false);
      setDeleteAsset(null);
    }
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!disabled && e.dataTransfer.files.length > 0) {
      handleUpload(e.dataTransfer.files);
    }
  };

  // Format file size
  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Check if Supabase is available
  const isSupabaseAvailable = !!window.electronAPI.supabase?.uploadAsset;

  if (!isSupabaseAvailable) {
    return null; // Don't show if Supabase isn't configured
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-muted-foreground" />
          Attachments
          {assets.length > 0 && (
            <span className="text-xs text-muted-foreground">({assets.length})</span>
          )}
        </h4>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2"
          disabled={disabled || isUploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <Upload className="h-4 w-4 mr-1" />
              Upload
            </>
          )}
        </Button>
      </div>

      {/* Hidden file input - triggered by Upload button */}
      <label htmlFor={`task-assets-upload-${taskId}`} className="sr-only">
        Upload attachments
      </label>
      <input
        id={`task-assets-upload-${taskId}`}
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,.pdf,.svg"
        className="hidden"
        onChange={(e) => e.target.files && handleUpload(e.target.files)}
      />

      {/* Drop zone */}
      <div
        className={cn(
          'rounded-lg border-2 border-dashed transition-colors',
          isDragging ? 'border-primary bg-primary/5' : 'border-border',
          disabled && 'opacity-50 pointer-events-none'
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : assets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Paperclip className="h-8 w-8 text-muted-foreground/50 mb-2" />
            <p className="text-xs text-muted-foreground">
              {isDragging ? 'Drop files here' : 'Drag & drop files or click Upload'}
            </p>
          </div>
        ) : (
          <div className="p-2 space-y-2">
            {assets.map((asset) => {
              const config = ASSET_TYPE_CONFIG[asset.type] || ASSET_TYPE_CONFIG.export;
              const Icon = config.icon;

              return (
                <div
                  key={asset.id}
                  className="flex items-center gap-2 p-2 rounded-md bg-muted/50 hover:bg-muted transition-colors group"
                >
                  {/* Thumbnail or icon */}
                  {asset.mimeType.startsWith('image/') ? (
                    <img
                      src={asset.url}
                      alt={asset.name}
                      className="h-10 w-10 rounded object-cover"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded bg-muted flex items-center justify-center">
                      <Icon className="h-5 w-5 text-muted-foreground" />
                    </div>
                  )}

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{asset.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {config.label} &middot; {formatSize(asset.size)}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <a
                      href={asset.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-md hover:bg-background"
                      title="Download"
                    >
                      <Download className="h-4 w-4 text-muted-foreground" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setDeleteAsset(asset)}
                      className="p-1.5 rounded-md hover:bg-destructive/10"
                      title="Delete"
                      disabled={disabled}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Upload error */}
      {uploadError && (
        <div className="flex items-center gap-2 text-xs text-destructive">
          <X className="h-3 w-3" />
          {uploadError}
        </div>
      )}

      {/* Delete confirmation dialog */}
      <AlertDialog open={!!deleteAsset} onOpenChange={(open) => !open && setDeleteAsset(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Attachment</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{deleteAsset?.name}&quot;? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
