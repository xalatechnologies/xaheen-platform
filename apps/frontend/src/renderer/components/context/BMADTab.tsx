import { useState, useEffect, type ReactNode } from 'react';
import {
  Workflow,
  Zap,
  Layers,
  Building2,
  FileText,
  CheckCircle2,
  Clock,
  AlertCircle,
  Users,
  RefreshCw
} from 'lucide-react';
import { Button } from '../ui/button';
import { ScrollArea } from '../ui/scroll-area';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Progress } from '../ui/progress';
import { cn } from '../../lib/utils';
import { useProjectStore } from '../../stores/project-store';
import type { ArtifactListItem, BMADTrack, AgentRole } from '../../../shared/types/bmad';
import { ARTIFACT_TYPE_INFO, TRACK_ARTIFACTS } from '../../../shared/types/bmad';

interface BMADTabProps {
  projectId: string;
}

const TRACK_INFO: Record<BMADTrack, { name: string; icon: React.ElementType; color: string }> = {
  quick: { name: 'Quick', icon: Zap, color: 'text-warning' },
  bmad: { name: 'BMAD', icon: Layers, color: 'text-primary' },
  enterprise: { name: 'Enterprise', icon: Building2, color: 'text-info' }
};

const AGENT_NAMES: Record<AgentRole, string> = {
  pm: 'Product Manager',
  architect: 'Architect',
  developer: 'Developer',
  ux_designer: 'UX Designer',
  qa: 'QA Engineer',
  bmad_master: 'BMAD Master'
};

export function BMADTab({ projectId }: BMADTabProps): ReactNode {
  const projects = useProjectStore((state) => state.projects);
  const project = projects.find(p => p.id === projectId);
  
  const [artifacts, setArtifacts] = useState<ArtifactListItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const bmadTrack = (project?.settings?.bmadTrack as BMADTrack) || 'bmad';
  const bmadAgents = (project?.settings?.bmadAgents as AgentRole[]) || [];

  const trackInfo = TRACK_INFO[bmadTrack];
  const TrackIcon = trackInfo.icon;

  // Load artifacts
  useEffect(() => {
    const loadArtifacts = async (): Promise<void> => {
      if (!project?.path) return;
      
      setIsLoading(true);
      try {
        const result = await window.electronAPI.bmad.listArtifacts(project.path, projectId);
        setArtifacts(result.artifacts || []);
      } catch (err) {
        console.error('Failed to load BMAD artifacts:', err);
      } finally {
        setIsLoading(false);
      }
    };
    loadArtifacts();
  }, [project?.path, projectId]);

  const handleRefresh = async (): Promise<void> => {
    if (!project?.path) return;
    
    setIsLoading(true);
    try {
      const result = await window.electronAPI.bmad.listArtifacts(project.path, projectId);
      setArtifacts(result.artifacts || []);
    } catch (err) {
      console.error('Failed to refresh BMAD artifacts:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Calculate artifact completion
  const requiredArtifacts = TRACK_ARTIFACTS[bmadTrack] || [];
  const existingTypes = new Set(artifacts.map(a => a.type));
  const completedCount = requiredArtifacts.filter(t => existingTypes.has(t)).length;
  const approvedCount = artifacts.filter(a => a.status === 'approved').length;
  const progress = requiredArtifacts.length > 0 ? (completedCount / requiredArtifacts.length) * 100 : 0;

  return (
    <ScrollArea className="h-full">
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Workflow className="h-5 w-5 text-primary" />
              BMAD Configuration
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Project development methodology and artifacts
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
            <RefreshCw className={cn("h-4 w-4 mr-2", isLoading && "animate-spin")} />
            Refresh
          </Button>
        </div>

        {/* Track Info */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrackIcon className={cn("h-4 w-4", trackInfo.color)} />
              Development Track
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Current Track</span>
                <Badge variant="secondary" className="capitalize">{bmadTrack}</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Required Artifacts</span>
                <span className="text-sm font-medium">{requiredArtifacts.length}</span>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Completion</span>
                  <span className="font-medium">{completedCount} / {requiredArtifacts.length}</span>
                </div>
                <Progress value={progress} className="h-2" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Active Agents */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4" />
              Active Agents
            </CardTitle>
            <CardDescription>
              {bmadAgents.length} of 6 agents enabled
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {bmadAgents.map(agent => (
                <Badge key={agent} variant="outline" className="text-xs">
                  {AGENT_NAMES[agent] || agent}
                </Badge>
              ))}
              {bmadAgents.length === 0 && (
                <span className="text-sm text-muted-foreground">No agents configured</span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Artifacts Summary */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Artifacts
            </CardTitle>
            <CardDescription>
              {artifacts.length} artifact(s) created, {approvedCount} approved
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-4 text-muted-foreground">
                Loading artifacts...
              </div>
            ) : artifacts.length === 0 ? (
              <div className="text-center py-4 text-muted-foreground">
                <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No artifacts created yet</p>
                <p className="text-xs mt-1">Go to BMAD page to create artifacts</p>
              </div>
            ) : (
              <div className="space-y-2">
                {artifacts.map(artifact => {
                  const typeInfo = ARTIFACT_TYPE_INFO[artifact.type];
                  return (
                    <div 
                      key={artifact.id}
                      className="flex items-center justify-between p-2 rounded-lg bg-muted/50"
                    >
                      <div className="flex items-center gap-2">
                        {artifact.status === 'approved' ? (
                          <CheckCircle2 className="h-4 w-4 text-success" />
                        ) : artifact.status === 'review' ? (
                          <Clock className="h-4 w-4 text-warning" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-muted-foreground" />
                        )}
                        <span className="text-sm font-medium">{artifact.title}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {typeInfo?.name || artifact.type}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          v{artifact.version}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Required Artifacts Checklist */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Required for {trackInfo.name} Track</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {requiredArtifacts.map(type => {
                const typeInfo = ARTIFACT_TYPE_INFO[type];
                const exists = existingTypes.has(type);
                const artifact = artifacts.find(a => a.type === type);
                const isApproved = artifact?.status === 'approved';
                
                return (
                  <div 
                    key={type}
                    className={cn(
                      "flex items-center justify-between p-2 rounded-lg",
                      exists ? "bg-success/10" : "bg-muted/50"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      {isApproved ? (
                        <CheckCircle2 className="h-4 w-4 text-success" />
                      ) : exists ? (
                        <Clock className="h-4 w-4 text-warning" />
                      ) : (
                        <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/30" />
                      )}
                      <span className={cn(
                        "text-sm",
                        exists ? "font-medium" : "text-muted-foreground"
                      )}>
                        {typeInfo?.name || type}
                      </span>
                    </div>
                    <Badge 
                      variant={isApproved ? "default" : exists ? "secondary" : "outline"} 
                      className="text-xs"
                    >
                      {isApproved ? 'Approved' : exists ? 'Created' : 'Missing'}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
}
