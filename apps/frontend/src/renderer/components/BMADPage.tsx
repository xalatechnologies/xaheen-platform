import { useState, useEffect, type ReactNode } from 'react';
import { 
  Workflow,
  Users,
  Zap,
  Layers,
  Building2,
  FileText,
  Settings2,
  Play,
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronRight,
  User,
  Wrench,
  Code2,
  Palette,
  ShieldCheck,
  Save,
  Loader2
} from 'lucide-react';
import { Button } from './ui/button';
import { ScrollArea } from './ui/scroll-area';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Badge } from './ui/badge';
import { TrackSelector, type BMADTrack } from './bmad/TrackSelector';
import { AgentRoleSelector, getDefaultAgentsForTrack, type AgentRole } from './bmad/AgentRoleSelector';
import { ArtifactList } from './bmad/ArtifactList';
import { ArtifactViewer } from './bmad/ArtifactViewer';
import { ClarificationDialog, type ClarificationQA } from './bmad/ClarificationDialog';
import type { ArtifactListItem, BMADArtifact, ArtifactType, ArtifactStatus, ARTIFACT_TYPE_INFO } from '../../shared/types/bmad';
import { useProjectStore } from '../stores/project-store';
import { cn } from '../lib/utils';
import type { Project, Task } from '../../shared/types';
import { useTaskStore } from '../stores/task-store';

interface BMADPageProps {
  projectId: string;
}

interface AgentInfo {
  id: AgentRole;
  name: string;
  shortName: string;
  description: string;
  icon: React.ElementType;
  status: 'idle' | 'active' | 'busy';
  tasksCompleted: number;
}

const AGENT_INFO: AgentInfo[] = [
  { id: 'pm', name: 'Product Manager', shortName: 'PM', description: 'Requirements & vision', icon: User, status: 'idle', tasksCompleted: 0 },
  { id: 'architect', name: 'Architect', shortName: 'ARC', description: 'System design', icon: Wrench, status: 'idle', tasksCompleted: 0 },
  { id: 'developer', name: 'Developer', shortName: 'DEV', description: 'Implementation', icon: Code2, status: 'idle', tasksCompleted: 0 },
  { id: 'ux_designer', name: 'UX Designer', shortName: 'UXD', description: 'User experience', icon: Palette, status: 'idle', tasksCompleted: 0 },
  { id: 'qa', name: 'QA Engineer', shortName: 'QA', description: 'Quality assurance', icon: ShieldCheck, status: 'idle', tasksCompleted: 0 },
  { id: 'bmad_master', name: 'BMAD Master', shortName: 'BMM', description: 'Orchestration', icon: Workflow, status: 'idle', tasksCompleted: 0 },
];

const WORKFLOW_PHASES = [
  { id: 'analysis', name: 'Analysis', description: 'Requirements gathering and problem analysis', agents: ['pm'] },
  { id: 'planning', name: 'Planning', description: 'Architecture and technical planning', agents: ['architect', 'ux_designer'] },
  { id: 'solutioning', name: 'Solutioning', description: 'Breaking down into epics and stories', agents: ['pm', 'architect'] },
  { id: 'implementation', name: 'Implementation', description: 'Code development and testing', agents: ['developer', 'qa'] },
];

export function BMADPage({ projectId }: BMADPageProps): ReactNode {
  const projects = useProjectStore((state) => state.projects);
  const tasks = useTaskStore((state) => state.tasks);
  const project = projects.find(p => p.id === projectId);
  
  const [bmadTrack, setBmadTrack] = useState<BMADTrack>(
    (project?.settings?.bmadTrack as BMADTrack) || 'bmad'
  );
  const [bmadAgents, setBmadAgents] = useState<AgentRole[]>(
    (project?.settings?.bmadAgents as AgentRole[]) || getDefaultAgentsForTrack('bmad')
  );
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  // Artifact state
  const [artifacts, setArtifacts] = useState<ArtifactListItem[]>([]);
  const [selectedArtifact, setSelectedArtifact] = useState<BMADArtifact | null>(null);
  const [isLoadingArtifacts, setIsLoadingArtifacts] = useState(false);
  const [creatingType, setCreatingType] = useState<ArtifactType | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Track changes
  useEffect(() => {
    const originalTrack = project?.settings?.bmadTrack || 'bmad';
    const originalAgents = project?.settings?.bmadAgents || getDefaultAgentsForTrack('bmad');
    
    const trackChanged = bmadTrack !== originalTrack;
    const agentsChanged = JSON.stringify(bmadAgents.sort()) !== JSON.stringify([...originalAgents].sort());
    
    setHasChanges(trackChanged || agentsChanged);
  }, [bmadTrack, bmadAgents, project?.settings]);

  // Load artifacts
  useEffect(() => {
    const loadArtifacts = async (): Promise<void> => {
      if (!project?.path) return;
      
      setIsLoadingArtifacts(true);
      try {
        const result = await window.electronAPI.bmad.listArtifacts(project.path, projectId);
        setArtifacts(result.artifacts || []);
      } catch (err) {
        console.error('Failed to load artifacts:', err);
      } finally {
        setIsLoadingArtifacts(false);
      }
    };
    loadArtifacts();
  }, [project?.path, projectId]);

  const handleSelectArtifact = async (artifactId: string): Promise<void> => {
    if (!project?.path) return;
    
    try {
      const result = await window.electronAPI.bmad.getArtifact(project.path, artifactId);
      if (result.success && result.artifact) {
        setSelectedArtifact(result.artifact);
      }
    } catch (err) {
      console.error('Failed to load artifact:', err);
    }
  };

  const handleCreateArtifact = async (type: ArtifactType): Promise<void> => {
    if (!project?.path) return;
    
    setCreatingType(type);
    setActionMessage({ type: 'success', text: `Generating ${type.replace('_', ' ')}... Reading project context` });
    
    try {
      // First, generate content from project context
      const generateResult = await window.electronAPI.bmad.generateArtifact(project.path, type, projectId);
      
      if (!generateResult.success) {
        setActionMessage({ type: 'error', text: generateResult.error || 'Failed to generate content' });
        return;
      }
      
      setActionMessage({ type: 'success', text: `Creating ${type.replace('_', ' ')} artifact...` });
      
      // Then create the artifact with generated content
      const result = await window.electronAPI.bmad.createArtifact(project.path, {
        projectId,
        type,
        title: generateResult.title || `New ${type.replace('_', ' ').toUpperCase()}`,
        content: generateResult.content || '',
        generatedBy: 'pm',
      });
      
      if (result.success && result.artifact) {
        setArtifacts(prev => [...prev, {
          id: result.artifact.id,
          type: result.artifact.type,
          title: result.artifact.title,
          generatedBy: result.artifact.generatedBy,
          phase: result.artifact.phase,
          status: result.artifact.status,
          version: result.artifact.version,
          createdAt: result.artifact.createdAt,
          updatedAt: result.artifact.updatedAt,
        }]);
        setSelectedArtifact(result.artifact);
        setActionMessage({ type: 'success', text: `Created ${type.replace('_', ' ')} with project context` });
      } else {
        setActionMessage({ type: 'error', text: 'Failed to create artifact' });
      }
    } catch (err) {
      console.error('Failed to create artifact:', err);
      setActionMessage({ type: 'error', text: 'Failed to create artifact' });
    } finally {
      setCreatingType(null);
      // Clear message after 5 seconds
      setTimeout(() => setActionMessage(null), 5000);
    }
  };

  const handleUpdateArtifact = async (updates: { content?: string; title?: string; status?: ArtifactStatus }): Promise<void> => {
    if (!project?.path || !selectedArtifact) return;
    
    try {
      const result = await window.electronAPI.bmad.updateArtifact(project.path, selectedArtifact.id, updates);
      if (result.success && result.artifact) {
        setSelectedArtifact(result.artifact);
        setArtifacts(prev => prev.map(a => 
          a.id === result.artifact.id 
            ? { ...a, title: result.artifact.title, status: result.artifact.status, version: result.artifact.version, updatedAt: result.artifact.updatedAt }
            : a
        ));
      }
    } catch (err) {
      console.error('Failed to update artifact:', err);
    }
  };

  const handleDeleteArtifact = async (): Promise<void> => {
    if (!project?.path || !selectedArtifact) return;
    
    try {
      const result = await window.electronAPI.bmad.deleteArtifact(project.path, selectedArtifact.id);
      if (result.success) {
        setArtifacts(prev => prev.filter(a => a.id !== selectedArtifact.id));
        setSelectedArtifact(null);
      }
    } catch (err) {
      console.error('Failed to delete artifact:', err);
    }
  };

  const handleSaveSettings = async (): Promise<void> => {
    if (!projectId) return;
    
    setIsSaving(true);
    try {
      await window.electronAPI.updateProjectSettings(projectId, {
        bmadTrack,
        bmadAgents
      });
      setHasChanges(false);
    } catch (err) {
      console.error('Failed to save BMAD settings:', err);
    } finally {
      setIsSaving(false);
    }
  };

  // Calculate task stats based on status
  const inProgressStatuses = ['spec_writing', 'planning', 'coding', 'reviewing', 'waiting_review'];
  const completedStatuses = ['done'];
  const failedStatuses = ['error', 'stopped'];
  
  const taskStats = {
    total: tasks.length,
    pending: tasks.filter(t => !inProgressStatuses.includes(t.status) && !completedStatuses.includes(t.status) && !failedStatuses.includes(t.status)).length,
    inProgress: tasks.filter(t => inProgressStatuses.includes(t.status)).length,
    completed: tasks.filter(t => completedStatuses.includes(t.status)).length,
    failed: tasks.filter(t => failedStatuses.includes(t.status)).length,
  };

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card/50 backdrop-blur-sm px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-foreground flex items-center gap-2">
              <Workflow className="h-5 w-5 text-primary" />
              BMAD Workflow
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Manage your project's development methodology and agent configuration
            </p>
          </div>
          {hasChanges && (
            <Button onClick={handleSaveSettings} disabled={isSaving} className="gap-2">
              <Save className="h-4 w-4" />
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          )}
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-6 space-y-6">
          {/* Overview Stats */}
          <div className="grid grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{taskStats.total}</p>
                    <p className="text-xs text-muted-foreground">Total Tasks</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-warning/10">
                    <Clock className="h-5 w-5 text-warning" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{taskStats.inProgress}</p>
                    <p className="text-xs text-muted-foreground">In Progress</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-success/10">
                    <CheckCircle2 className="h-5 w-5 text-success" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{taskStats.completed}</p>
                    <p className="text-xs text-muted-foreground">Completed</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-muted">
                    <AlertCircle className="h-5 w-5 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{taskStats.pending}</p>
                    <p className="text-xs text-muted-foreground">Pending</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="configuration" className="space-y-4">
            <TabsList>
              <TabsTrigger value="configuration" className="gap-2">
                <Settings2 className="h-4 w-4" />
                Configuration
              </TabsTrigger>
              <TabsTrigger value="agents" className="gap-2">
                <Users className="h-4 w-4" />
                Agents
              </TabsTrigger>
              <TabsTrigger value="workflow" className="gap-2">
                <Workflow className="h-4 w-4" />
                Workflow
              </TabsTrigger>
              <TabsTrigger value="artifacts" className="gap-2">
                <FileText className="h-4 w-4" />
                Artifacts
              </TabsTrigger>
            </TabsList>

            {/* Configuration Tab */}
            <TabsContent value="configuration" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Development Track</CardTitle>
                  <CardDescription>
                    Choose a track based on your project's complexity and team size.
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

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Agent Roles</CardTitle>
                  <CardDescription>
                    Select which agent roles are active for this project.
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

              {/* Track Info */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    {bmadTrack === 'quick' && <Zap className="h-4 w-4 text-warning" />}
                    {bmadTrack === 'bmad' && <Layers className="h-4 w-4 text-primary" />}
                    {bmadTrack === 'enterprise' && <Building2 className="h-4 w-4 text-info" />}
                    {bmadTrack.charAt(0).toUpperCase() + bmadTrack.slice(1)} Track Details
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {bmadTrack === 'quick' && (
                      <>
                        <p className="text-sm text-muted-foreground">
                          Lightweight track for small features and quick fixes. Best for 1-15 tasks.
                        </p>
                        <div className="space-y-2">
                          <p className="text-sm font-medium">Required Artifacts:</p>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary">Tech Spec</Badge>
                          </div>
                        </div>
                      </>
                    )}
                    {bmadTrack === 'bmad' && (
                      <>
                        <p className="text-sm text-muted-foreground">
                          Standard track for medium-sized features. Includes full planning and review cycle. Best for 10-50 tasks.
                        </p>
                        <div className="space-y-2">
                          <p className="text-sm font-medium">Required Artifacts:</p>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary">PRD</Badge>
                            <Badge variant="secondary">Architecture</Badge>
                            <Badge variant="secondary">Spec</Badge>
                          </div>
                        </div>
                      </>
                    )}
                    {bmadTrack === 'enterprise' && (
                      <>
                        <p className="text-sm text-muted-foreground">
                          Comprehensive track for large features and complex systems. Full documentation and review. Best for 30+ tasks.
                        </p>
                        <div className="space-y-2">
                          <p className="text-sm font-medium">Required Artifacts:</p>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary">PRD</Badge>
                            <Badge variant="secondary">Architecture</Badge>
                            <Badge variant="secondary">Security Spec</Badge>
                            <Badge variant="secondary">Test Strategy</Badge>
                            <Badge variant="secondary">DevOps Spec</Badge>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Agents Tab */}
            <TabsContent value="agents" className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {AGENT_INFO.map((agent) => {
                  const isActive = bmadAgents.includes(agent.id);
                  const Icon = agent.icon;
                  
                  return (
                    <Card key={agent.id} className={cn(!isActive && 'opacity-50')}>
                      <CardContent className="pt-4">
                        <div className="flex items-start gap-4">
                          <div className={cn(
                            'p-3 rounded-lg',
                            isActive ? 'bg-primary/10' : 'bg-muted'
                          )}>
                            <Icon className={cn(
                              'h-6 w-6',
                              isActive ? 'text-primary' : 'text-muted-foreground'
                            )} />
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center justify-between">
                              <h3 className="font-medium">{agent.name}</h3>
                              <Badge variant={isActive ? 'default' : 'secondary'}>
                                {isActive ? 'Active' : 'Inactive'}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground mt-1">
                              {agent.description}
                            </p>
                            {isActive && (
                              <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <div className={cn(
                                    'w-2 h-2 rounded-full',
                                    agent.status === 'active' ? 'bg-success' :
                                    agent.status === 'busy' ? 'bg-warning' : 'bg-muted-foreground'
                                  )} />
                                  {agent.status.charAt(0).toUpperCase() + agent.status.slice(1)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </TabsContent>

            {/* Workflow Tab */}
            <TabsContent value="workflow" className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">BMAD Workflow Phases</CardTitle>
                  <CardDescription>
                    The development lifecycle follows these phases, with agents collaborating at each stage.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {WORKFLOW_PHASES.map((phase, index) => (
                      <div key={phase.id} className="flex items-start gap-4">
                        <div className="flex flex-col items-center">
                          <div className={cn(
                            'w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium',
                            'bg-primary/10 text-primary'
                          )}>
                            {index + 1}
                          </div>
                          {index < WORKFLOW_PHASES.length - 1 && (
                            <div className="w-0.5 h-12 bg-border mt-2" />
                          )}
                        </div>
                        <div className="flex-1 pb-4">
                          <h3 className="font-medium">{phase.name}</h3>
                          <p className="text-sm text-muted-foreground mt-1">
                            {phase.description}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            <span className="text-xs text-muted-foreground">Agents:</span>
                            {phase.agents.map(agentId => {
                              const agent = AGENT_INFO.find(a => a.id === agentId);
                              const isActive = bmadAgents.includes(agentId as AgentRole);
                              return agent ? (
                                <Badge 
                                  key={agentId} 
                                  variant={isActive ? 'default' : 'secondary'}
                                  className="text-xs"
                                >
                                  {agent.shortName}
                                </Badge>
                              ) : null;
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Method Hierarchy */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Method Hierarchy</CardTitle>
                  <CardDescription>
                    How work is organized in the BMAD method.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                      <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center">
                        <Building2 className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-sm">Project</p>
                        <p className="text-xs text-muted-foreground">Top-level container with BMAD configuration</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 ml-6">
                      <div className="w-8 h-8 rounded bg-info/10 flex items-center justify-center">
                        <Layers className="h-4 w-4 text-info" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-sm">Epic / Phase</p>
                        <p className="text-xs text-muted-foreground">Collection of related features or sprints</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 ml-12">
                      <div className="w-8 h-8 rounded bg-success/10 flex items-center justify-center">
                        <FileText className="h-4 w-4 text-success" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-sm">Story / Task</p>
                        <p className="text-xs text-muted-foreground">Individual unit of work with spec and implementation</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 ml-18" style={{ marginLeft: '4.5rem' }}>
                      <div className="w-8 h-8 rounded bg-warning/10 flex items-center justify-center">
                        <CheckCircle2 className="h-4 w-4 text-warning" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-sm">Subtask</p>
                        <p className="text-xs text-muted-foreground">Granular implementation step within a task</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Artifacts Tab */}
            <TabsContent value="artifacts" className="space-y-4">
              {selectedArtifact ? (
                <ArtifactViewer
                  artifact={selectedArtifact}
                  onUpdate={handleUpdateArtifact}
                  onDelete={handleDeleteArtifact}
                  onClose={() => setSelectedArtifact(null)}
                />
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Project Artifacts</CardTitle>
                    <CardDescription>
                      Documents generated by BMAD agents. Required artifacts depend on your development track.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {/* Action feedback message */}
                    {actionMessage && (
                      <div className={cn(
                        "mb-4 p-3 rounded-lg text-sm flex items-center gap-2",
                        actionMessage.type === 'success' 
                          ? "bg-success/10 text-success border border-success/20" 
                          : "bg-destructive/10 text-destructive border border-destructive/20"
                      )}>
                        {actionMessage.type === 'success' ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <AlertCircle className="h-4 w-4" />
                        )}
                        {actionMessage.text}
                      </div>
                    )}
                    {isLoadingArtifacts ? (
                      <div className="text-center py-8 text-muted-foreground flex items-center justify-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading artifacts...
                      </div>
                    ) : (
                      <ArtifactList
                        artifacts={artifacts}
                        track={bmadTrack}
                        onSelectArtifact={handleSelectArtifact}
                        onCreateArtifact={handleCreateArtifact}
                        selectedArtifactId={selectedArtifact?.id}
                        creatingType={creatingType}
                      />
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </ScrollArea>
    </div>
  );
}
