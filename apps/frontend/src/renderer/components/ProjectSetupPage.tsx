import { useState, useEffect, type ReactNode } from 'react';
import { 
  ArrowLeft, 
  FolderOpen, 
  FolderPlus, 
  Sparkles,
  GitBranch,
  Check,
  Loader2,
  ChevronRight,
  Zap,
  Layers,
  Building2,
  Download,
  Github
} from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { ScrollArea } from './ui/scroll-area';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { Badge } from './ui/badge';
import { TrackSelector, type BMADTrack } from './bmad/TrackSelector';
import { AgentRoleSelector, getDefaultAgentsForTrack, type AgentRole } from './bmad/AgentRoleSelector';
import { GitHubRepoPicker } from './github/GitHubRepoPicker';
import { addProject, initializeProject, useProjectStore } from '../stores/project-store';
import { cn } from '../lib/utils';
import type { Project } from '../../shared/types';

// Check if running in web mode
const isWebMode = typeof window !== 'undefined' && !(window as any).electronAPI?.isElectron;

type SetupStep = 'choose' | 'github' | 'create' | 'integrations' | 'configure';

// Integration icons
const NotionIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.934z"/>
  </svg>
);

const SlackIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
    <path d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zm1.271 0a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z"/>
  </svg>
);

const OpenAIIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
    <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073z"/>
  </svg>
);

interface ProjectSetupPageProps {
  onBack: () => void;
  onProjectReady: (project: Project) => void;
}

export function ProjectSetupPage({
  onBack,
  onProjectReady
}: ProjectSetupPageProps): ReactNode {
  const [step, setStep] = useState<SetupStep>(isWebMode ? 'github' : 'choose');
  
  // Project creation state
  const [projectName, setProjectName] = useState('');
  const [projectLocation, setProjectLocation] = useState('');
  const [initGit, setInitGit] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Project being configured
  const [pendingProject, setPendingProject] = useState<Project | null>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  
  // BMAD configuration
  const [bmadTrack, setBmadTrack] = useState<BMADTrack>('bmad');
  const [bmadAgents, setBmadAgents] = useState<AgentRole[]>(getDefaultAgentsForTrack('bmad'));

  // Integration status (for UI)
  const [connectedIntegrations, setConnectedIntegrations] = useState<string[]>([]);

  // Load default location (desktop only)
  useEffect(() => {
    if (!isWebMode) {
      const loadDefaultLocation = async (): Promise<void> => {
        try {
          const defaultDir = await window.electronAPI.getDefaultProjectLocation();
          if (defaultDir) {
            setProjectLocation(defaultDir);
          }
        } catch {
          // Ignore
        }
      };
      loadDefaultLocation();
    }
  }, []);

  // Check connected integrations
  useEffect(() => {
    const checkIntegrations = () => {
      const connected: string[] = [];
      if (localStorage.getItem('github_token')) connected.push('github');
      if (localStorage.getItem('notion_token')) connected.push('notion');
      if (localStorage.getItem('slack_token')) connected.push('slack');
      if (localStorage.getItem('openai_api_key')) connected.push('openai');
      setConnectedIntegrations(connected);
    };
    checkIntegrations();
    window.addEventListener('storage', checkIntegrations);
    return () => window.removeEventListener('storage', checkIntegrations);
  }, []);

  const handleOpenExisting = async (): Promise<void> => {
    setError(null);
    try {
      const path = await window.electronAPI.selectDirectory();
      if (path) {
        const project = await addProject(path);
        if (project) {
          try {
            const mainBranchResult = await window.electronAPI.detectMainBranch(path);
            if (mainBranchResult.success && mainBranchResult.data) {
              await window.electronAPI.updateProjectSettings(project.id, {
                mainBranch: mainBranchResult.data
              });
            }
          } catch {
            // Non-fatal
          }
          
          if (!project.autoBuildPath) {
            setPendingProject(project);
            setStep('configure');
          } else {
            onProjectReady(project);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open project');
    }
  };

  const handleSelectLocation = async (): Promise<void> => {
    try {
      const path = await window.electronAPI.selectDirectory();
      if (path) {
        setProjectLocation(path);
      }
    } catch {
      // User cancelled
    }
  };

  const handleCreateProject = async (): Promise<void> => {
    if (!projectName.trim()) {
      setError('Project name is required');
      return;
    }
    if (!projectLocation.trim()) {
      setError('Project location is required');
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const result = await window.electronAPI.createProjectFolder(
        projectLocation,
        projectName.trim(),
        initGit
      );

      if (!result.success || !result.data) {
        setError(result.error || 'Failed to create project folder');
        setIsCreating(false);
        return;
      }

      const project = await addProject(result.data.path);
      if (project) {
        if (initGit) {
          try {
            const mainBranchResult = await window.electronAPI.detectMainBranch(result.data.path);
            if (mainBranchResult.success && mainBranchResult.data) {
              await window.electronAPI.updateProjectSettings(project.id, {
                mainBranch: mainBranchResult.data
              });
            }
          } catch {
            // Non-fatal
          }
        }
        
        setPendingProject(project);
        setStep('configure');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project');
    } finally {
      setIsCreating(false);
    }
  };

  const handleGitHubImport = async (result: { project_path: string; repo_name: string }): Promise<void> => {
    try {
      // For web mode, we skip the spec creation API and add project directly to store
      if (isWebMode) {
        const projectId = `github-${Date.now()}`;
        const project: Project = {
          id: projectId,
          name: result.repo_name,
          path: result.project_path,
          createdAt: new Date(),
          updatedAt: new Date(),
          autoBuildPath: result.project_path,
          settings: {} as any,
        };
        
        // Add directly to store (bypass spec creation API)
        useProjectStore.getState().addProject(project);
        useProjectStore.getState().selectProject(project.id);
        useProjectStore.getState().openProjectTab(project.id);
        
        setPendingProject(project);
        setStep('integrations');
        return;
      }

      // Desktop mode: use the normal flow with Electron APIs
      const project = await addProject(result.project_path);
      if (project) {
        try {
          const mainBranchResult = await window.electronAPI.detectMainBranch(result.project_path);
          if (mainBranchResult.success && mainBranchResult.data) {
            await window.electronAPI.updateProjectSettings(project.id, {
              mainBranch: mainBranchResult.data
            });
          }
        } catch {
          // Non-fatal
        }
        
        setPendingProject(project);
        setStep('integrations');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add project');
    }
  };

  const handleInitializeProject = async (): Promise<void> => {
    if (!pendingProject) return;

    setIsInitializing(true);
    setError(null);

    try {
      await window.electronAPI.updateProjectSettings(pendingProject.id, {
        bmadTrack,
        bmadAgents
      });

      const result = await initializeProject(pendingProject.id);
      
      if (result?.success) {
        onProjectReady(pendingProject);
      } else {
        setError(result?.error || 'Failed to initialize project');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize project');
    } finally {
      setIsInitializing(false);
    }
  };

  const handleSkipInit = async (): Promise<void> => {
    if (pendingProject) {
      try {
        await window.electronAPI.updateProjectSettings(pendingProject.id, {
          bmadTrack,
          bmadAgents
        });
      } catch {
        // Non-fatal
      }
      
      onProjectReady(pendingProject);
    }
  };

  // Step 1: Choose action (Desktop only)
  const renderChooseStep = (): ReactNode => (
    <div className="max-w-2xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Add Project
          </CardTitle>
          <CardDescription>
            Choose how you want to add a project.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Import from GitHub */}
          <button
            onClick={() => setStep('github')}
            className={cn(
              'w-full flex items-center gap-4 p-4 rounded-xl border border-border',
              'bg-card hover:bg-accent hover:border-accent transition-all',
              'text-left group'
            )}
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#238636]/10">
              <Github className="h-6 w-6 text-[#238636]" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium text-foreground">Import from GitHub</h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                Clone a repository or create a new one
              </p>
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors" />
          </button>

          {/* Open Existing */}
          <button
            onClick={handleOpenExisting}
            className={cn(
              'w-full flex items-center gap-4 p-4 rounded-xl border border-border',
              'bg-card hover:bg-accent hover:border-accent transition-all',
              'text-left group'
            )}
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10">
              <FolderOpen className="h-6 w-6 text-primary" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium text-foreground">Open Existing Project</h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                Select an existing folder with your code
              </p>
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors" />
          </button>

          {/* Create New */}
          <button
            onClick={() => setStep('create')}
            className={cn(
              'w-full flex items-center gap-4 p-4 rounded-xl border border-border',
              'bg-card hover:bg-accent hover:border-accent transition-all',
              'text-left group'
            )}
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-success/10">
              <FolderPlus className="h-6 w-6 text-success" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium text-foreground">Create New Project</h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                Start fresh with a new project folder
              </p>
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-foreground transition-colors" />
          </button>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 rounded-lg p-3 mt-4">
              {error}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );

  // GitHub Import Step
  const renderGitHubStep = (): ReactNode => (
    <div className="max-w-3xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Github className="h-5 w-5" />
            Import from GitHub
          </CardTitle>
          <CardDescription>
            Connect your GitHub account to import an existing repository or create a new one.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <GitHubRepoPicker
            onImport={handleGitHubImport}
            onCancel={() => isWebMode ? onBack() : setStep('choose')}
          />
        </CardContent>
      </Card>

      {error && (
        <div className="text-sm text-destructive bg-destructive/10 rounded-lg p-3">
          {error}
        </div>
      )}
    </div>
  );

  // Integrations Step (after GitHub import)
  const renderIntegrationsStep = (): ReactNode => (
    <div className="max-w-2xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Check className="h-5 w-5 text-success" />
            Repository Imported!
          </CardTitle>
          <CardDescription>
            Your project is ready. Connect additional tools to enhance your workflow.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-success/10 border border-success/20">
            <Github className="h-5 w-5 text-success" />
            <div>
              <p className="font-medium">{pendingProject?.name}</p>
              <p className="text-xs text-muted-foreground">{pendingProject?.path}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Connect Your Tools</CardTitle>
          <CardDescription>
            These integrations are optional but recommended for the best experience.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Notion */}
          <div className={cn(
            'flex items-center gap-4 p-4 rounded-xl border',
            connectedIntegrations.includes('notion') ? 'border-success/30 bg-success/5' : 'border-border'
          )}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-black/10">
              <NotionIcon />
            </div>
            <div className="flex-1">
              <h4 className="font-medium">Notion</h4>
              <p className="text-xs text-muted-foreground">Sync documentation & notes</p>
            </div>
            {connectedIntegrations.includes('notion') ? (
              <Badge variant="outline" className="text-success border-success/30">
                <Check className="h-3 w-3 mr-1" /> Connected
              </Badge>
            ) : (
              <Button size="sm" variant="outline">Connect</Button>
            )}
          </div>

          {/* Slack */}
          <div className={cn(
            'flex items-center gap-4 p-4 rounded-xl border',
            connectedIntegrations.includes('slack') ? 'border-success/30 bg-success/5' : 'border-border'
          )}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#4a154b]/10">
              <SlackIcon />
            </div>
            <div className="flex-1">
              <h4 className="font-medium">Slack</h4>
              <p className="text-xs text-muted-foreground">Get notifications & updates</p>
            </div>
            {connectedIntegrations.includes('slack') ? (
              <Badge variant="outline" className="text-success border-success/30">
                <Check className="h-3 w-3 mr-1" /> Connected
              </Badge>
            ) : (
              <Button size="sm" variant="outline">Connect</Button>
            )}
          </div>

          {/* OpenAI */}
          <div className={cn(
            'flex items-center gap-4 p-4 rounded-xl border',
            connectedIntegrations.includes('openai') ? 'border-success/30 bg-success/5' : 'border-border'
          )}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#10a37f]/10">
              <OpenAIIcon />
            </div>
            <div className="flex-1">
              <h4 className="font-medium">OpenAI</h4>
              <p className="text-xs text-muted-foreground">GPT-4 for AI assistance</p>
            </div>
            {connectedIntegrations.includes('openai') ? (
              <Badge variant="outline" className="text-success border-success/30">
                <Check className="h-3 w-3 mr-1" /> Connected
              </Badge>
            ) : (
              <Button size="sm" variant="outline">Connect</Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="ghost" onClick={() => setStep('github')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <Button onClick={() => setStep('configure')}>
          Continue
          <ChevronRight className="h-4 w-4 ml-2" />
        </Button>
      </div>
    </div>
  );

  // Step 2: Create project form (Desktop)
  const renderCreateStep = (): ReactNode => (
    <div className="max-w-2xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FolderPlus className="h-5 w-5 text-success" />
            Create New Project
          </CardTitle>
          <CardDescription>
            Set up a new project folder for your code.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Project Name */}
          <div className="space-y-2">
            <Label htmlFor="project-name">Project Name</Label>
            <Input
              id="project-name"
              placeholder="my-awesome-project"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              This will be the folder name for your project.
            </p>
          </div>

          {/* Location */}
          <div className="space-y-2">
            <Label htmlFor="project-location">Location</Label>
            <div className="flex gap-2">
              <Input
                id="project-location"
                placeholder="/Users/you/projects"
                value={projectLocation}
                onChange={(e) => setProjectLocation(e.target.value)}
                className="flex-1"
              />
              <Button variant="outline" onClick={handleSelectLocation}>
                Browse
              </Button>
            </div>
            {projectLocation && projectName && (
              <p className="text-xs text-muted-foreground">
                Will create: <code className="bg-muted px-1 py-0.5 rounded">{projectLocation}/{projectName}</code>
              </p>
            )}
          </div>

          {/* Git Init */}
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
            <Checkbox
              id="init-git"
              checked={initGit}
              onCheckedChange={(checked) => setInitGit(checked === true)}
            />
            <div className="flex-1">
              <Label htmlFor="init-git" className="text-sm font-medium cursor-pointer flex items-center gap-2">
                <GitBranch className="h-4 w-4" />
                Initialize Git repository
              </Label>
              <p className="text-xs text-muted-foreground mt-0.5">
                Recommended for version control and worktree support.
              </p>
            </div>
          </div>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 rounded-lg p-3">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-between">
        <Button variant="outline" onClick={() => setStep('choose')} disabled={isCreating}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Back
        </Button>
        <Button onClick={handleCreateProject} disabled={isCreating || !projectName.trim() || !projectLocation.trim()}>
          {isCreating ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Creating...
            </>
          ) : (
            <>
              Continue
              <ChevronRight className="h-4 w-4 ml-2" />
            </>
          )}
        </Button>
      </div>
    </div>
  );

  // Step 3: Configure BMAD and initialize
  const renderConfigureStep = (): ReactNode => (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Project Info */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Check className="h-4 w-4 text-success" />
            Project Ready
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
            <FolderOpen className="h-5 w-5 text-primary" />
            <div>
              <p className="font-medium">{pendingProject?.name}</p>
              <p className="text-xs text-muted-foreground">{pendingProject?.path}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* BMAD Track Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Development Track
          </CardTitle>
          <CardDescription>
            Choose how you want to develop this project. This determines the workflow complexity and required artifacts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TrackSelector
            value={bmadTrack}
            onChange={(track) => {
              setBmadTrack(track);
              setBmadAgents(getDefaultAgentsForTrack(track));
            }}
          />
        </CardContent>
      </Card>

      {/* Agent Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Agent Roles</CardTitle>
          <CardDescription>
            Select which AI agent roles will be active for this project.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AgentRoleSelector
            value={bmadAgents}
            onChange={setBmadAgents}
            track={bmadTrack}
          />
        </CardContent>
      </Card>

      {/* Track Summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            {bmadTrack === 'quick' && <Zap className="h-4 w-4 text-warning" />}
            {bmadTrack === 'bmad' && <Layers className="h-4 w-4 text-primary" />}
            {bmadTrack === 'enterprise' && <Building2 className="h-4 w-4 text-info" />}
            Track Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Track</span>
              <Badge variant="secondary" className="capitalize">{bmadTrack}</Badge>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Active Agents</span>
              <span className="font-medium">{bmadAgents.length} of 6</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Artifacts</span>
              <div className="flex gap-1">
                {bmadTrack === 'quick' && <Badge variant="outline" className="text-xs">Tech Spec</Badge>}
                {bmadTrack === 'bmad' && (
                  <>
                    <Badge variant="outline" className="text-xs">PRD</Badge>
                    <Badge variant="outline" className="text-xs">Arch</Badge>
                    <Badge variant="outline" className="text-xs">Spec</Badge>
                  </>
                )}
                {bmadTrack === 'enterprise' && (
                  <>
                    <Badge variant="outline" className="text-xs">Full Suite</Badge>
                  </>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Initialize */}
      <Card className="border-primary/50 bg-primary/5">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Download className="h-4 w-4" />
            Initialize XAHEEN
          </CardTitle>
          <CardDescription>
            Set up the .xaheen folder with framework files, prompts, and spec templates.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="text-sm text-muted-foreground">
              <p className="font-medium mb-2">This will:</p>
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li>Create .xaheen folder in your project</li>
                <li>Copy AI framework and prompts</li>
                <li>Set up specs directory structure</li>
                <li>Configure BMAD workflow settings</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="text-sm text-destructive bg-destructive/10 rounded-lg p-4">
          {error}
        </div>
      )}

      <div className="flex justify-between">
        <Button variant="ghost" onClick={handleSkipInit} disabled={isInitializing}>
          Skip for now
        </Button>
        <Button onClick={handleInitializeProject} disabled={isInitializing}>
          {isInitializing ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Initializing...
            </>
          ) : (
            <>
              <Download className="h-4 w-4 mr-2" />
              Initialize Project
            </>
          )}
        </Button>
      </div>
    </div>
  );

  // Get step info for header
  const getStepInfo = () => {
    const steps = isWebMode 
      ? [
          { id: 'github', label: 'Import', active: step === 'github' },
          { id: 'integrations', label: 'Connect', active: step === 'integrations' },
          { id: 'configure', label: 'Configure', active: step === 'configure' },
        ]
      : [
          { id: 'choose', label: 'Choose', active: step === 'choose' },
          { id: 'create', label: 'Create', active: step === 'create' || step === 'github' },
          { id: 'configure', label: 'Configure', active: step === 'configure' || step === 'integrations' },
        ];
    
    const titles: Record<SetupStep, string> = {
      choose: 'Add Project',
      github: 'Import from GitHub',
      create: 'Create Project',
      integrations: 'Connect Tools',
      configure: 'Configure Project',
    };

    const descriptions: Record<SetupStep, string> = {
      choose: 'Open an existing project or create a new one',
      github: 'Clone or create a GitHub repository',
      create: 'Set up a new project folder',
      integrations: 'Connect your development tools',
      configure: 'Configure development workflow and initialize',
    };

    return { steps, title: titles[step], description: descriptions[step] };
  };

  const { steps: progressSteps, title, description } = getStepInfo();

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card/50 backdrop-blur-sm px-6 py-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
              {step === 'github' && <Github className="h-5 w-5" />}
              {step === 'choose' && <FolderPlus className="h-5 w-5 text-primary" />}
              {step === 'create' && <FolderPlus className="h-5 w-5 text-success" />}
              {step === 'integrations' && <Sparkles className="h-5 w-5 text-primary" />}
              {step === 'configure' && <Sparkles className="h-5 w-5 text-primary" />}
              {title}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {description}
            </p>
          </div>
        </div>
        
        {/* Progress indicator */}
        <div className="flex items-center gap-2 mt-4">
          {progressSteps.map((s, idx) => (
            <div
              key={s.id}
              className={cn(
                'h-2 flex-1 rounded-full transition-colors',
                s.active || progressSteps.slice(0, idx).some(ps => ps.active === false && progressSteps.indexOf(progressSteps.find(x => x.active)!) < idx)
                  ? 'bg-primary' 
                  : 'bg-muted'
              )}
            />
          ))}
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-6">
          {step === 'choose' && renderChooseStep()}
          {step === 'github' && renderGitHubStep()}
          {step === 'create' && renderCreateStep()}
          {step === 'integrations' && renderIntegrationsStep()}
          {step === 'configure' && renderConfigureStep()}
        </div>
      </ScrollArea>
    </div>
  );
}
