/**
 * Task Completion Summary Component
 * Displays human-readable summary of completed task
 */

import { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  AlertTriangle,
  Lightbulb,
  ChevronDown,
  ChevronUp,
  FileCode,
  GitCommit,
  TrendingUp,
  Target,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Separator } from '../ui/separator';
import { Button } from '../ui/button';
import type { TaskCompletionSummary as SummaryType } from '@shared/types/task-summary';

interface TaskCompletionSummaryProps {
  taskId: string;
  specDir: string;
}

export function TaskCompletionSummary({ taskId, specDir }: TaskCompletionSummaryProps) {
  const [summary, setSummary] = useState<SummaryType | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedSections, setExpandedSections] = useState({
    files: false,
    challenges: true,
    recommendations: true,
    subtasks: false,
  });

  useEffect(() => {
    loadSummary();
  }, [taskId, specDir]);

  const loadSummary = async () => {
    setLoading(true);
    try {
      const result = await window.electronAPI.getTaskSummary(taskId, specDir);
      if (result.success && result.data) {
        setSummary(result.data);
      }
    } catch (error) {
      console.error('Failed to load task summary:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  if (loading) {
    return (
      <Card className="border-success/30 bg-success/5">
        <CardContent className="py-6">
          <div className="flex items-center justify-center gap-2 text-muted-foreground">
            <Clock className="h-4 w-4 animate-pulse" />
            <span>Loading summary...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!summary) {
    return null;
  }

  return (
    <Card className="border-success/30 bg-success/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-success">
          <CheckCircle2 className="h-5 w-5" />
          Task Completion Summary
        </CardTitle>
        <div className="flex items-center gap-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            Duration: {summary.duration}
          </span>
          <span className="flex items-center gap-1">
            <FileCode className="h-3.5 w-3.5" />
            {summary.metrics.filesAffected} files
          </span>
          <span className="flex items-center gap-1">
            <GitCommit className="h-3.5 w-3.5" />
            {summary.metrics.linesOfCodeChanged} lines
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Overview */}
        <div className="rounded-lg bg-background/50 p-4">
          <p className="text-sm leading-relaxed">{summary.overview}</p>
        </div>

        {/* Key Accomplishments */}
        <div className="space-y-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold">
            <Target className="h-4 w-4 text-success" />
            Key Accomplishments
          </h4>
          <ul className="space-y-1 pl-6">
            {summary.keyAccomplishments.map((accomplishment, i) => (
              <li key={i} className="text-sm text-muted-foreground list-disc">
                {accomplishment}
              </li>
            ))}
          </ul>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricCard
            label="Subtasks"
            value={`${summary.metrics.completedSubtasks}/${summary.metrics.totalSubtasks}`}
            icon={<CheckCircle2 className="h-4 w-4" />}
          />
          <MetricCard
            label="Files Changed"
            value={summary.metrics.filesAffected.toString()}
            icon={<FileText className="h-4 w-4" />}
          />
          <MetricCard
            label="Lines Changed"
            value={summary.metrics.linesOfCodeChanged.toString()}
            icon={<FileCode className="h-4 w-4" />}
          />
          <MetricCard
            label="Completion"
            value={`${Math.round((summary.metrics.completedSubtasks / summary.metrics.totalSubtasks) * 100)}%`}
            icon={<TrendingUp className="h-4 w-4" />}
          />
        </div>

        <Separator />

        {/* Files Modified (Collapsible) */}
        <CollapsibleSection
          title="Files Modified"
          icon={<FileText className="h-4 w-4" />}
          count={summary.filesModified.length}
          expanded={expandedSections.files}
          onToggle={() => toggleSection('files')}
        >
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {summary.filesModified.map((file, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded bg-muted/50 px-3 py-1.5 text-xs"
              >
                <span className="truncate font-mono">{file.path}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={file.action === 'created' ? 'default' : file.action === 'deleted' ? 'destructive' : 'secondary'}>
                    {file.action}
                  </Badge>
                  <span className="text-success">+{file.linesAdded}</span>
                  <span className="text-destructive">-{file.linesRemoved}</span>
                </div>
              </div>
            ))}
          </div>
        </CollapsibleSection>

        {/* Challenges Faced */}
        {summary.challengesFaced.length > 0 && (
          <CollapsibleSection
            title="Challenges Faced"
            icon={<AlertTriangle className="h-4 w-4 text-warning" />}
            count={summary.challengesFaced.length}
            expanded={expandedSections.challenges}
            onToggle={() => toggleSection('challenges')}
          >
            <div className="space-y-3">
              {summary.challengesFaced.map((challenge, i) => (
                <div key={i} className="rounded-lg border border-warning/30 bg-warning/5 p-3">
                  <div className="flex items-start gap-2">
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {challenge.category}
                    </Badge>
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{challenge.description}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-medium">Resolution:</span> {challenge.resolution}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Recommendations */}
        {summary.recommendations.length > 0 && (
          <CollapsibleSection
            title="Recommendations for Future"
            icon={<Lightbulb className="h-4 w-4 text-info" />}
            count={summary.recommendations.length}
            expanded={expandedSections.recommendations}
            onToggle={() => toggleSection('recommendations')}
          >
            <div className="space-y-3">
              {summary.recommendations.map((rec, i) => (
                <div key={i} className="rounded-lg border border-info/30 bg-info/5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{rec.title}</p>
                      <p className="text-xs text-muted-foreground">{rec.description}</p>
                    </div>
                    <Badge
                      variant={rec.priority === 'high' ? 'destructive' : rec.priority === 'medium' ? 'default' : 'secondary'}
                      className="shrink-0"
                    >
                      {rec.priority}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Subtasks Summary (Collapsible) */}
        <CollapsibleSection
          title="Subtasks Breakdown"
          icon={<CheckCircle2 className="h-4 w-4" />}
          count={summary.subtasksSummary.length}
          expanded={expandedSections.subtasks}
          onToggle={() => toggleSection('subtasks')}
        >
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {summary.subtasksSummary.map((subtask, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded bg-muted/50 px-3 py-1.5 text-xs"
              >
                <span className="truncate">{subtask.title}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant={subtask.status === 'completed' ? 'default' : subtask.status === 'failed' ? 'destructive' : 'secondary'}
                  >
                    {subtask.status}
                  </Badge>
                  {subtask.duration && (
                    <span className="text-muted-foreground">{subtask.duration}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CollapsibleSection>
      </CardContent>
    </Card>
  );
}

interface MetricCardProps {
  label: string;
  value: string;
  icon: React.ReactNode;
}

function MetricCard({ label, value, icon }: MetricCardProps) {
  return (
    <div className="rounded-lg border bg-background/50 p-3 text-center">
      <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className="text-lg font-semibold">{value}</p>
    </div>
  );
}

interface CollapsibleSectionProps {
  title: string;
  icon: React.ReactNode;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function CollapsibleSection({
  title,
  icon,
  count,
  expanded,
  onToggle,
  children,
}: CollapsibleSectionProps) {
  return (
    <div className="space-y-2">
      <Button
        variant="ghost"
        className="w-full justify-between px-2 py-1 h-auto"
        onClick={onToggle}
      >
        <span className="flex items-center gap-2 text-sm font-semibold">
          {icon}
          {title}
          <Badge variant="secondary" className="text-xs">
            {count}
          </Badge>
        </span>
        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </Button>
      {expanded && children}
    </div>
  );
}
