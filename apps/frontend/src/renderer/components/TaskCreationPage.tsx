import { useState, useEffect, useCallback, useRef, useMemo, type ClipboardEvent, type DragEvent, type ReactNode } from 'react';
import { 
  Loader2, 
  ChevronDown, 
  ChevronUp, 
  Image as ImageIcon, 
  X, 
  RotateCcw, 
  FolderTree, 
  GitBranch,
  ArrowLeft,
  Sparkles,
  FileText
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Label } from './ui/label';
import { Checkbox } from './ui/checkbox';
import { ScrollArea } from './ui/scroll-area';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from './ui/select';
import {
  generateImageId,
  blobToBase64,
  createThumbnail,
  isValidImageMimeType,
  resolveFilename
} from './ImageUpload';
import { TaskFileExplorerDrawer } from './TaskFileExplorerDrawer';
import { AgentProfileSelector } from './AgentProfileSelector';
import { FileAutocomplete } from './FileAutocomplete';
import { createTask, saveDraft, loadDraft, clearDraft, isDraftEmpty } from '../stores/task-store';
import { useProjectStore } from '../stores/project-store';
import { cn } from '../lib/utils';
import type { TaskCategory, TaskPriority, TaskComplexity, TaskImpact, ImageAttachment, ModelType, ThinkingLevel, ReferencedFile, TaskMetadata } from '../../shared/types';
import type { PhaseModelConfig, PhaseThinkingConfig } from '../../shared/types/settings';
import {
  TASK_CATEGORY_LABELS,
  TASK_PRIORITY_LABELS,
  TASK_COMPLEXITY_LABELS,
  TASK_IMPACT_LABELS,
  MAX_IMAGES_PER_TASK,
  ALLOWED_IMAGE_TYPES_DISPLAY,
  DEFAULT_AGENT_PROFILES,
  DEFAULT_PHASE_MODELS,
  DEFAULT_PHASE_THINKING
} from '../../shared/constants';
import { useSettingsStore } from '../stores/settings-store';

interface TaskCreationPageProps {
  projectId: string;
  onBack: () => void;
  onTaskCreated?: (taskId: string) => void;
}

export function TaskCreationPage({
  projectId,
  onBack,
  onTaskCreated
}: TaskCreationPageProps): ReactNode {
  const { settings } = useSettingsStore();
  const selectedProfile = DEFAULT_AGENT_PROFILES.find(
    p => p.id === settings.selectedAgentProfile
  ) || DEFAULT_AGENT_PROFILES.find(p => p.id === 'auto')!;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFileExplorer, setShowFileExplorer] = useState(false);

  // Git options state
  const PROJECT_DEFAULT_BRANCH = '__project_default__';
  const [branches, setBranches] = useState<string[]>([]);
  const [isLoadingBranches, setIsLoadingBranches] = useState(false);
  const [baseBranch, setBaseBranch] = useState<string>(PROJECT_DEFAULT_BRANCH);
  const [projectDefaultBranch, setProjectDefaultBranch] = useState<string>('');

  // Get project path from project store
  const projects = useProjectStore((state) => state.projects);
  const projectPath = useMemo(() => {
    const project = projects.find((p) => p.id === projectId);
    return project?.path ?? null;
  }, [projects, projectId]);

  // Metadata fields
  const [category, setCategory] = useState<TaskCategory | ''>('');
  const [priority, setPriority] = useState<TaskPriority | ''>('');
  const [complexity, setComplexity] = useState<TaskComplexity | ''>('');
  const [impact, setImpact] = useState<TaskImpact | ''>('');

  // Model configuration
  const [profileId, setProfileId] = useState<string>(settings.selectedAgentProfile || 'auto');
  const [model, setModel] = useState<ModelType | ''>(selectedProfile.model);
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel | ''>(selectedProfile.thinkingLevel);
  const [phaseModels, setPhaseModels] = useState<PhaseModelConfig | undefined>(
    settings.customPhaseModels || selectedProfile.phaseModels || DEFAULT_PHASE_MODELS
  );
  const [phaseThinking, setPhaseThinking] = useState<PhaseThinkingConfig | undefined>(
    settings.customPhaseThinking || selectedProfile.phaseThinking || DEFAULT_PHASE_THINKING
  );

  // Image attachments
  const [images, setImages] = useState<ImageAttachment[]>([]);

  // Referenced files from file explorer
  const [referencedFiles, setReferencedFiles] = useState<ReferencedFile[]>([]);

  // Review setting
  const [requireReviewBeforeCoding, setRequireReviewBeforeCoding] = useState(false);

  // Draft state
  const [isDraftRestored, setIsDraftRestored] = useState(false);
  const [pasteSuccess, setPasteSuccess] = useState(false);

  // Ref for the textarea
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  // Drag-and-drop state
  const [isDragOverTextarea, setIsDragOverTextarea] = useState(false);

  // @ autocomplete state
  const [autocomplete, setAutocomplete] = useState<{
    show: boolean;
    query: string;
    startPos: number;
    position: { top: number; left: number };
  } | null>(null);

  // Load draft on mount
  useEffect(() => {
    if (projectId) {
      const draft = loadDraft(projectId);
      if (draft && !isDraftEmpty(draft)) {
        setTitle(draft.title);
        setDescription(draft.description);
        setCategory(draft.category);
        setPriority(draft.priority);
        setComplexity(draft.complexity);
        setImpact(draft.impact);
        if (draft.model) setModel(draft.model);
        if (draft.thinkingLevel) setThinkingLevel(draft.thinkingLevel);
        if (draft.images) setImages(draft.images);
        if (draft.referencedFiles) setReferencedFiles(draft.referencedFiles);
        if (draft.requireReviewBeforeCoding !== undefined) {
          setRequireReviewBeforeCoding(draft.requireReviewBeforeCoding);
        }
        setIsDraftRestored(true);
      }
    }
  }, [projectId]);

  // Load branches
  useEffect(() => {
    const loadBranches = async (): Promise<void> => {
      if (!projectPath) return;
      setIsLoadingBranches(true);
      try {
        const result = await window.electronAPI.getGitBranches(projectPath);
        if (result.success && result.data) {
          setBranches(result.data);
        }
        const detectResult = await window.electronAPI.detectMainBranch(projectPath);
        if (detectResult.success && detectResult.data) {
          setProjectDefaultBranch(detectResult.data);
        }
      } catch {
        // ignore errors
      } finally {
        setIsLoadingBranches(false);
      }
    };
    loadBranches();
  }, [projectPath]);

  // Auto-save draft
  useEffect(() => {
    if (projectId && (title || description)) {
      saveDraft({
        projectId,
        title,
        description,
        category,
        priority,
        complexity,
        impact,
        profileId,
        model: model || '',
        thinkingLevel: thinkingLevel || '',
        images,
        referencedFiles,
        requireReviewBeforeCoding,
        savedAt: new Date(),
      });
    }
  }, [projectId, title, description, category, priority, complexity, impact, profileId, model, thinkingLevel, images, referencedFiles, requireReviewBeforeCoding]);

  const resetForm = useCallback(() => {
    setTitle('');
    setDescription('');
    setCategory('');
    setPriority('');
    setComplexity('');
    setImpact('');
    setImages([]);
    setReferencedFiles([]);
    setRequireReviewBeforeCoding(false);
    setBaseBranch(PROJECT_DEFAULT_BRANCH);
    setIsDraftRestored(false);
    setError(null);
  }, []);

  const handleCreate = async (): Promise<void> => {
    if (!description.trim()) {
      setError('Please provide a description');
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const metadata: TaskMetadata = {
        sourceType: 'manual'
      };

      if (category) metadata.category = category;
      if (priority) metadata.priority = priority;
      if (complexity) metadata.complexity = complexity;
      if (impact) metadata.impact = impact;
      if (model) metadata.model = model;
      if (thinkingLevel) metadata.thinkingLevel = thinkingLevel;
      if (profileId === 'auto') {
        metadata.isAutoProfile = true;
        if (phaseModels) metadata.phaseModels = phaseModels;
        if (phaseThinking) metadata.phaseThinking = phaseThinking;
      }
      if (images.length > 0) metadata.attachedImages = images;
      if (referencedFiles.length > 0) metadata.referencedFiles = referencedFiles;
      if (requireReviewBeforeCoding) metadata.requireReviewBeforeCoding = true;
      if (baseBranch && baseBranch !== PROJECT_DEFAULT_BRANCH) metadata.baseBranch = baseBranch;
      const task = await createTask(
        projectId,
        title.trim(),
        description.trim(),
        metadata
      );

      if (task) {
        clearDraft(projectId);
        resetForm();
        onTaskCreated?.(task.id);
        onBack();
      } else {
        setError('Failed to create task. Please try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDiscardDraft = (): void => {
    clearDraft(projectId);
    resetForm();
  };

  // Image handling
  const addImage = async (file: File, existingFilenames: string[]): Promise<ImageAttachment | null> => {
    try {
      const dataUrl = await blobToBase64(file);
      const thumbnail = await createThumbnail(dataUrl);
      const extension = file.type.split('/')[1] || 'png';
      const baseFilename = `screenshot-${Date.now()}.${extension}`;
      const resolvedFilename = resolveFilename(baseFilename, existingFilenames);

      return {
        id: generateImageId(),
        filename: resolvedFilename,
        mimeType: file.type,
        size: file.size,
        data: dataUrl.split(',')[1],
        thumbnail
      };
    } catch {
      return null;
    }
  };

  const handlePaste = async (e: ClipboardEvent<HTMLTextAreaElement>): Promise<void> => {
    const clipboardItems = e.clipboardData?.items;
    if (!clipboardItems) return;

    const imageItems: DataTransferItem[] = [];
    for (let i = 0; i < clipboardItems.length; i++) {
      const item = clipboardItems[i];
      if (item.type.startsWith('image/')) {
        imageItems.push(item);
      }
    }

    if (imageItems.length === 0) return;
    e.preventDefault();

    const remainingSlots = MAX_IMAGES_PER_TASK - images.length;
    if (remainingSlots <= 0) {
      setError(`Maximum of ${MAX_IMAGES_PER_TASK} images allowed`);
      return;
    }

    const newImages: ImageAttachment[] = [];
    const existingFilenames = images.map(img => img.filename);

    for (const item of imageItems.slice(0, remainingSlots)) {
      const file = item.getAsFile();
      if (!file || !isValidImageMimeType(file.type)) continue;

      const image = await addImage(file, [...existingFilenames, ...newImages.map(img => img.filename)]);
      if (image) newImages.push(image);
    }

    if (newImages.length > 0) {
      setImages(prev => [...prev, ...newImages]);
      setPasteSuccess(true);
      setTimeout(() => setPasteSuccess(false), 2000);
    }
  };

  const handleTextareaDragOver = (e: DragEvent<HTMLTextAreaElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    if (!isCreating) {
      setIsDragOverTextarea(true);
    }
  };

  const handleTextareaDragLeave = (e: DragEvent<HTMLTextAreaElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverTextarea(false);
  };

  const handleTextareaDrop = async (e: DragEvent<HTMLTextAreaElement>): Promise<void> => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverTextarea(false);

    if (isCreating) return;

    const files = e.dataTransfer?.files;
    if (!files?.length) return;

    const remainingSlots = MAX_IMAGES_PER_TASK - images.length;
    if (remainingSlots <= 0) {
      setError(`Maximum of ${MAX_IMAGES_PER_TASK} images allowed`);
      return;
    }

    const newImages: ImageAttachment[] = [];
    const existingFilenames = images.map(img => img.filename);

    for (const file of Array.from(files).slice(0, remainingSlots)) {
      if (file.type.startsWith('image/') && isValidImageMimeType(file.type)) {
        const image = await addImage(file, [...existingFilenames, ...newImages.map(img => img.filename)]);
        if (image) newImages.push(image);
      }
    }

    if (newImages.length > 0) {
      setImages(prev => [...prev, ...newImages]);
      setPasteSuccess(true);
      setTimeout(() => setPasteSuccess(false), 2000);
    }
  };

  // Description change handler with @ autocomplete
  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>): void => {
    const value = e.target.value;
    setDescription(value);

    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = value.slice(0, cursorPos);
    const atMatch = textBeforeCursor.match(/@([\w\-./\\]*)$/);

    if (atMatch && projectPath) {
      const query = atMatch[1];
      const startPos = cursorPos - query.length - 1;

      const textarea = e.target;
      const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20;
      const lines = textBeforeCursor.split('\n');
      const currentLineIndex = lines.length - 1;

      setAutocomplete({
        show: true,
        query,
        startPos,
        position: {
          top: (currentLineIndex + 1) * lineHeight + 8,
          left: 0,
        },
      });
    } else {
      setAutocomplete(null);
    }
  };

  const handleAutocompleteSelect = (filePath: string): void => {
    if (!autocomplete) return;

    const before = description.slice(0, autocomplete.startPos);
    const after = description.slice(
      autocomplete.startPos + autocomplete.query.length + 1
    );
    const newDescription = `${before}@${filePath}${after}`;

    setDescription(newDescription);
    setAutocomplete(null);
    descriptionRef.current?.focus();
  };

  const handleAutocompleteClose = (): void => {
    setAutocomplete(null);
  };

  return (
    <div className="flex h-full bg-background">
      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="border-b border-border bg-card/50 backdrop-blur-sm px-6 py-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={onBack}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <div className="flex-1">
              <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                Create New Task
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Describe what you want to build. The AI will create a detailed specification.
              </p>
            </div>
            {isDraftRestored && (
              <div className="flex items-center gap-2">
                <span className="text-xs bg-info/10 text-info px-2 py-1 rounded-md">
                  Draft restored
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={handleDiscardDraft}
                >
                  <RotateCcw className="h-3 w-3 mr-1" />
                  Start Fresh
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <ScrollArea className="flex-1">
          <div className="max-w-4xl mx-auto p-6 space-y-6">
            {/* Description Card - Primary */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  Task Description
                  <span className="text-destructive">*</span>
                </CardTitle>
                <CardDescription>
                  Be as specific as possible about requirements, constraints, and expected behavior.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="relative">
                  {/* Syntax highlight overlay */}
                  <div
                    className="absolute inset-0 pointer-events-none overflow-hidden rounded-md border border-transparent"
                    style={{
                      padding: '0.75rem 1rem',
                      font: 'inherit',
                      lineHeight: '1.5',
                      wordWrap: 'break-word',
                      whiteSpace: 'pre-wrap',
                      color: 'transparent'
                    }}
                  >
                    {description.split(/(@[\w\-./\\]+\.\w+)/g).map((part, i) => {
                      if (part.match(/^@[\w\-./\\]+\.\w+$/)) {
                        return (
                          <span
                            key={i}
                            className="bg-info/20 rounded px-0.5"
                            style={{ color: 'hsl(var(--info))' }}
                          >
                            {part}
                          </span>
                        );
                      }
                      return <span key={i}>{part}</span>;
                    })}
                  </div>
                  <Textarea
                    ref={descriptionRef}
                    placeholder="Describe the feature, bug fix, or improvement you want to implement. Type @ to reference files..."
                    value={description}
                    onChange={handleDescriptionChange}
                    onPaste={handlePaste}
                    onDragOver={handleTextareaDragOver}
                    onDragLeave={handleTextareaDragLeave}
                    onDrop={handleTextareaDrop}
                    rows={8}
                    disabled={isCreating}
                    className={cn(
                      "resize-y min-h-[200px] max-h-[500px] bg-transparent text-base",
                      isDragOverTextarea && "border-primary bg-primary/5 ring-2 ring-primary/20"
                    )}
                  />
                  {autocomplete?.show && projectPath && (
                    <FileAutocomplete
                      query={autocomplete.query}
                      projectPath={projectPath}
                      position={autocomplete.position}
                      onSelect={handleAutocompleteSelect}
                      onClose={handleAutocompleteClose}
                    />
                  )}
                </div>

                {/* Image Thumbnails */}
                {images.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {images.map((image) => (
                      <div
                        key={image.id}
                        className="relative group rounded-md border overflow-hidden"
                        style={{ width: '80px', height: '80px' }}
                        title={image.filename}
                      >
                        {image.thumbnail ? (
                          <img
                            src={image.thumbnail}
                            alt={image.filename}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-muted">
                            <ImageIcon className="h-6 w-6 text-muted-foreground" />
                          </div>
                        )}
                        {!isCreating && (
                          <button
                            type="button"
                            className="absolute top-1 right-1 h-5 w-5 flex items-center justify-center rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                            onClick={() => setImages(prev => prev.filter(img => img.id !== image.id))}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-xs text-muted-foreground">
                  Files and images can be pasted or dragged into the description. {ALLOWED_IMAGE_TYPES_DISPLAY}
                </p>

                {pasteSuccess && (
                  <div className="flex items-center gap-2 text-sm text-success">
                    <ImageIcon className="h-4 w-4" />
                    Image added successfully!
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Title Card - Optional */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Task Title
                  <span className="text-muted-foreground font-normal text-sm ml-2">(optional)</span>
                </CardTitle>
                <CardDescription>
                  Leave empty to auto-generate from description.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Input
                  placeholder="A short, descriptive title..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={isCreating}
                  className="text-base"
                />
              </CardContent>
            </Card>

            {/* Agent Profile Card */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">AI Configuration</CardTitle>
                <CardDescription>
                  Configure the AI model and thinking level for this task.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AgentProfileSelector
                  profileId={profileId}
                  model={model}
                  thinkingLevel={thinkingLevel}
                  phaseModels={phaseModels}
                  phaseThinking={phaseThinking}
                  onProfileChange={(newProfileId, newModel, newThinkingLevel) => {
                    setProfileId(newProfileId);
                    setModel(newModel);
                    setThinkingLevel(newThinkingLevel);
                  }}
                  onModelChange={setModel}
                  onThinkingLevelChange={setThinkingLevel}
                  onPhaseModelsChange={setPhaseModels}
                  onPhaseThinkingChange={setPhaseThinking}
                  disabled={isCreating}
                />
              </CardContent>
            </Card>

            {/* Classification Card */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">
                  Classification
                  <span className="text-muted-foreground font-normal text-sm ml-2">(optional)</span>
                </CardTitle>
                <CardDescription>
                  Labels help organize and prioritize tasks.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Category</Label>
                    <Select
                      value={category}
                      onValueChange={(value) => setCategory(value as TaskCategory)}
                      disabled={isCreating}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(TASK_CATEGORY_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Priority</Label>
                    <Select
                      value={priority}
                      onValueChange={(value) => setPriority(value as TaskPriority)}
                      disabled={isCreating}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue placeholder="Select priority" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Complexity</Label>
                    <Select
                      value={complexity}
                      onValueChange={(value) => setComplexity(value as TaskComplexity)}
                      disabled={isCreating}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue placeholder="Select complexity" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(TASK_COMPLEXITY_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Impact</Label>
                    <Select
                      value={impact}
                      onValueChange={(value) => setImpact(value as TaskImpact)}
                      disabled={isCreating}
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue placeholder="Select impact" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(TASK_IMPACT_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>{label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Options Card */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Options</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Review Toggle */}
                <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
                  <Checkbox
                    id="require-review"
                    checked={requireReviewBeforeCoding}
                    onCheckedChange={(checked) => setRequireReviewBeforeCoding(checked === true)}
                    disabled={isCreating}
                    className="mt-0.5"
                  />
                  <div className="flex-1">
                    <Label htmlFor="require-review" className="text-sm font-medium cursor-pointer">
                      Require human review before coding
                    </Label>
                    <p className="text-xs text-muted-foreground mt-1">
                      Review the spec and implementation plan before coding begins.
                    </p>
                  </div>
                </div>

                {/* Git Branch */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <GitBranch className="h-4 w-4" />
                    Base Branch
                    <span className="text-muted-foreground font-normal text-xs">(optional)</span>
                  </Label>
                  <Select
                    value={baseBranch}
                    onValueChange={setBaseBranch}
                    disabled={isCreating || isLoadingBranches}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder={`Use project default${projectDefaultBranch ? ` (${projectDefaultBranch})` : ''}`} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={PROJECT_DEFAULT_BRANCH}>
                        Use project default{projectDefaultBranch ? ` (${projectDefaultBranch})` : ''}
                      </SelectItem>
                      {branches.map((branch) => (
                        <SelectItem key={branch} value={branch}>{branch}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Override the branch this task's worktree will be created from.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Error */}
            {error && (
              <div className="flex items-start gap-2 rounded-lg bg-destructive/10 border border-destructive/30 p-4 text-sm text-destructive">
                <X className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between pt-4 pb-8">
              <Button
                variant="outline"
                onClick={() => setShowFileExplorer(!showFileExplorer)}
                disabled={isCreating}
                className="gap-2"
              >
                <FolderTree className="h-4 w-4" />
                {showFileExplorer ? 'Hide Files' : 'Browse Files'}
              </Button>

              <div className="flex items-center gap-3">
                <Button variant="outline" onClick={onBack} disabled={isCreating}>
                  Cancel
                </Button>
                <Button
                  onClick={handleCreate}
                  disabled={isCreating || !description.trim()}
                  className="min-w-[120px]"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    'Create Task'
                  )}
                </Button>
              </div>
            </div>
          </div>
        </ScrollArea>
      </div>

      {/* File Explorer Drawer */}
      {projectPath && (
        <TaskFileExplorerDrawer
          isOpen={showFileExplorer}
          onClose={() => setShowFileExplorer(false)}
          projectPath={projectPath}
        />
      )}
    </div>
  );
}
