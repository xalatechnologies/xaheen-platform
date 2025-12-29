import { type ReactNode } from 'react';
import { 
  FileText, 
  Layout, 
  Code2, 
  Shield, 
  TestTube, 
  Server,
  Palette,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  Eye,
  Loader2
} from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Card, CardContent } from '../ui/card';
import { cn } from '../../lib/utils';
import type { ArtifactListItem, ArtifactType, ArtifactStatus, BMADTrack } from '../../../shared/types/bmad';
import { ARTIFACT_TYPE_INFO, TRACK_ARTIFACTS } from '../../../shared/types/bmad';

interface ArtifactListProps {
  artifacts: ArtifactListItem[];
  track: BMADTrack;
  onSelectArtifact: (artifactId: string) => void;
  onCreateArtifact: (type: ArtifactType) => void;
  selectedArtifactId?: string;
  creatingType?: ArtifactType | null;
}

const ARTIFACT_ICONS: Record<ArtifactType, React.ElementType> = {
  prd: FileText,
  architecture: Layout,
  tech_spec: Code2,
  security: Shield,
  testing: TestTube,
  devops: Server,
  ux_spec: Palette,
};

const STATUS_CONFIG: Record<ArtifactStatus, { icon: React.ElementType; color: string; label: string }> = {
  draft: { icon: Clock, color: 'text-muted-foreground', label: 'Draft' },
  review: { icon: Eye, color: 'text-warning', label: 'In Review' },
  approved: { icon: CheckCircle2, color: 'text-success', label: 'Approved' },
  archived: { icon: AlertCircle, color: 'text-muted-foreground', label: 'Archived' },
};

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  
  if (diff < 60000) return 'Just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
  
  return date.toLocaleDateString();
}

export function ArtifactList({
  artifacts,
  track,
  onSelectArtifact,
  onCreateArtifact,
  selectedArtifactId,
  creatingType
}: ArtifactListProps): ReactNode {
  const requiredTypes = TRACK_ARTIFACTS[track] || [];
  const existingTypes = new Set(artifacts.map(a => a.type));
  const missingTypes = requiredTypes.filter(t => !existingTypes.has(t));

  return (
    <div className="space-y-4">
      {/* Existing Artifacts */}
      {artifacts.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">Artifacts</h3>
          <div className="space-y-2">
            {artifacts.map((artifact) => {
              const Icon = ARTIFACT_ICONS[artifact.type] || FileText;
              const typeInfo = ARTIFACT_TYPE_INFO[artifact.type];
              const statusConfig = STATUS_CONFIG[artifact.status];
              const StatusIcon = statusConfig.icon;
              
              return (
                <Card 
                  key={artifact.id}
                  className={cn(
                    'cursor-pointer transition-colors hover:bg-accent',
                    selectedArtifactId === artifact.id && 'ring-2 ring-primary'
                  )}
                  onClick={() => onSelectArtifact(artifact.id)}
                >
                  <CardContent className="p-3">
                    <div className="flex items-start gap-3">
                      <div className={cn(
                        'p-2 rounded-lg',
                        artifact.status === 'approved' ? 'bg-success/10' : 'bg-muted'
                      )}>
                        <Icon className={cn(
                          'h-4 w-4',
                          artifact.status === 'approved' ? 'text-success' : 'text-muted-foreground'
                        )} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-medium text-sm truncate">{artifact.title}</h4>
                          <Badge variant="outline" className="text-xs shrink-0">
                            v{artifact.version}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {typeInfo?.name || artifact.type}
                        </p>
                        <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                          <span className={cn('flex items-center gap-1', statusConfig.color)}>
                            <StatusIcon className="h-3 w-3" />
                            {statusConfig.label}
                          </span>
                          <span>{formatDate(artifact.updatedAt)}</span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Missing Artifacts */}
      {missingTypes.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-muted-foreground">
            Required ({missingTypes.length} remaining)
          </h3>
          <div className="space-y-2">
            {missingTypes.map((type) => {
              const Icon = ARTIFACT_ICONS[type] || FileText;
              const typeInfo = ARTIFACT_TYPE_INFO[type];
              
              return (
                <Card 
                  key={type}
                  className="border-dashed"
                >
                  <CardContent className="p-3">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-muted/50">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div className="flex-1">
                        <h4 className="font-medium text-sm text-muted-foreground">
                          {typeInfo?.name || type}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {typeInfo?.description}
                        </p>
                      </div>
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => onCreateArtifact(type)}
                        className="shrink-0"
                        disabled={creatingType !== null && creatingType !== undefined}
                      >
                        {creatingType === type ? (
                          <>
                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                            Creating...
                          </>
                        ) : (
                          <>
                            <Plus className="h-3 w-3 mr-1" />
                            Create
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty State */}
      {artifacts.length === 0 && missingTypes.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          <FileText className="h-8 w-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm">No artifacts required for this track</p>
        </div>
      )}
    </div>
  );
}
