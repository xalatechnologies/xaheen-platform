/**
 * Task Retrospective Component
 * Displays comprehensive post-build analysis including:
 * - Design decisions with rationale
 * - Standards followed/broken
 * - Issues encountered and resolutions
 * - Acceptance criteria status
 * - Codebase insights and improvements
 */

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  Clock,
  FileCode,
  GitCommit,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Lightbulb,
  Shield,
  Wrench,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ArrowRight,
  Scale,
  Bug,
  Zap,
  Info,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Separator } from '../ui/separator';
import { Button } from '../ui/button';
import { ScrollArea } from '../ui/scroll-area';
import type { TaskRetrospective as RetrospectiveType } from '../../../preload/api/task-api';

interface TaskRetrospectiveProps {
  taskId: string;
}

export function TaskRetrospective({ taskId }: TaskRetrospectiveProps) {
  const { t } = useTranslation(['tasks', 'common']);
  const [retrospective, setRetrospective] = useState<RetrospectiveType | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedSections, setExpandedSections] = useState({
    decisions: true,
    standards: true,
    issues: false,
    acceptance: true,
    improvements: true,
    insights: true,
    vulnerabilities: false,
    nextSteps: true,
  });

  useEffect(() => {
    loadRetrospective();
  }, [taskId]);

  const loadRetrospective = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await window.electronAPI.getRetrospective(taskId);
      if (result.success && result.data) {
        setRetrospective(result.data);
      } else {
        setError(result.error || 'No retrospective available');
      }
    } catch (err) {
      console.error('Failed to load retrospective:', err);
      setError(err instanceof Error ? err.message : 'Failed to load retrospective');
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    setError(null);
    try {
      const result = await window.electronAPI.regenerateRetrospective(taskId);
      if (result.success && result.data) {
        setRetrospective(result.data);
      } else {
        setError(result.error || 'Failed to regenerate retrospective');
      }
    } catch (err) {
      console.error('Failed to regenerate retrospective:', err);
      setError(err instanceof Error ? err.message : 'Failed to regenerate');
    } finally {
      setRegenerating(false);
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
      <div className="flex items-center justify-center h-full p-8">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Clock className="h-4 w-4 animate-pulse" />
          <span>{t('common:loading')}</span>
        </div>
      </div>
    );
  }

  if (error || !retrospective) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 gap-4">
        <div className="flex items-center gap-2 text-muted-foreground">
          <BookOpen className="h-5 w-5" />
          <span>{error || 'No retrospective available for this task'}</span>
        </div>
        <Button variant="outline" size="sm" onClick={handleRegenerate} disabled={regenerating}>
          {regenerating ? (
            <>
              <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4 mr-2" />
              Generate Retrospective
            </>
          )}
        </Button>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4 space-y-4">
        {/* Header */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-lg">
                <BookOpen className="h-5 w-5 text-primary" />
                Sprint Retrospective
              </CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRegenerate}
                disabled={regenerating}
              >
                <RefreshCw className={`h-4 w-4 ${regenerating ? 'animate-spin' : ''}`} />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground mt-2">
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {retrospective.durationMinutes} min
              </span>
              <span className="flex items-center gap-1">
                <GitCommit className="h-3.5 w-3.5" />
                {retrospective.qaIterations} QA iterations
              </span>
              <span className="flex items-center gap-1">
                <FileCode className="h-3.5 w-3.5" />
                {retrospective.filesModified} files
              </span>
              <span className="flex items-center gap-1 text-success">
                +{retrospective.linesAdded}
              </span>
              <span className="flex items-center gap-1 text-destructive">
                -{retrospective.linesRemoved}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed">{retrospective.summary}</p>
          </CardContent>
        </Card>

        {/* Key Accomplishments */}
        {retrospective.keyAccomplishments.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <CheckCircle2 className="h-4 w-4 text-success" />
                Key Accomplishments
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 pl-4">
                {retrospective.keyAccomplishments.map((item, i) => (
                  <li key={i} className="text-sm text-muted-foreground list-disc">
                    {item}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {/* Decisions */}
        {retrospective.decisions.length > 0 && (
          <CollapsibleSection
            title="Design & Architecture Decisions"
            icon={<Scale className="h-4 w-4 text-info" />}
            count={retrospective.decisions.length}
            expanded={expandedSections.decisions}
            onToggle={() => toggleSection('decisions')}
          >
            <div className="space-y-3">
              {retrospective.decisions.map((decision, i) => (
                <div key={i} className="rounded-lg border bg-background/50 p-3">
                  <div className="flex items-start gap-2">
                    <Badge variant="outline" className="shrink-0 text-xs">
                      {decision.type}
                    </Badge>
                    <div className="space-y-1 flex-1">
                      <p className="text-sm font-medium">{decision.title}</p>
                      <p className="text-xs text-muted-foreground">{decision.description}</p>
                      <div className="flex items-start gap-1 mt-2 text-xs text-info">
                        <ArrowRight className="h-3 w-3 mt-0.5 shrink-0" />
                        <span>{decision.rationale}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Acceptance Criteria */}
        {retrospective.acceptanceCriteria.length > 0 && (
          <CollapsibleSection
            title="Acceptance Criteria Status"
            icon={<CheckCircle2 className="h-4 w-4" />}
            count={retrospective.acceptanceCriteria.length}
            expanded={expandedSections.acceptance}
            onToggle={() => toggleSection('acceptance')}
          >
            <div className="space-y-2">
              {retrospective.acceptanceCriteria.map((ac, i) => (
                <div
                  key={i}
                  className={`rounded-lg border p-3 ${
                    ac.status === 'pass'
                      ? 'border-success/30 bg-success/5'
                      : ac.status === 'fail'
                        ? 'border-destructive/30 bg-destructive/5'
                        : 'border-warning/30 bg-warning/5'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {ac.status === 'pass' ? (
                      <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    ) : ac.status === 'fail' ? (
                      <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 flex-1">
                      <p className="text-sm">{ac.criterion}</p>
                      <p className="text-xs text-muted-foreground">{ac.evidence}</p>
                    </div>
                    <Badge
                      variant={
                        ac.status === 'pass'
                          ? 'default'
                          : ac.status === 'fail'
                            ? 'destructive'
                            : 'secondary'
                      }
                      className="shrink-0"
                    >
                      {ac.status.toUpperCase()}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Standards Followed */}
        {retrospective.standardsFollowed.length > 0 && (
          <CollapsibleSection
            title="Standards Followed"
            icon={<Shield className="h-4 w-4 text-success" />}
            count={retrospective.standardsFollowed.length}
            expanded={expandedSections.standards}
            onToggle={() => toggleSection('standards')}
          >
            <div className="flex flex-wrap gap-2">
              {retrospective.standardsFollowed.map((standard, i) => (
                <Badge key={i} variant="secondary" className="text-xs">
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  {standard}
                </Badge>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Rules Broken */}
        {retrospective.rulesBroken.length > 0 && (
          <Card className="border-warning/30 bg-warning/5">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold text-warning">
                <AlertTriangle className="h-4 w-4" />
                Standards Violations
                <Badge variant="outline" className="text-xs">
                  {retrospective.rulesBroken.length}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {retrospective.rulesBroken.map((rule, i) => (
                  <div key={i} className="rounded-lg border border-warning/30 p-3">
                    <p className="text-sm font-medium">{rule.standard}</p>
                    <p className="text-xs text-muted-foreground mt-1">{rule.violation}</p>
                    <p className="text-xs text-warning mt-1">
                      <span className="font-medium">Reason:</span> {rule.reason}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Issues Encountered */}
        {retrospective.issues.length > 0 && (
          <CollapsibleSection
            title="Issues Encountered"
            icon={<Bug className="h-4 w-4 text-warning" />}
            count={retrospective.issues.length}
            expanded={expandedSections.issues}
            onToggle={() => toggleSection('issues')}
          >
            <div className="space-y-3">
              {retrospective.issues.map((issue, i) => (
                <div key={i} className="rounded-lg border border-warning/30 bg-warning/5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 flex-1">
                      <p className="text-sm font-medium">{issue.title}</p>
                      <p className="text-xs text-muted-foreground">{issue.description}</p>
                      {issue.resolution && (
                        <p className="text-xs text-success mt-1">
                          <span className="font-medium">Resolution:</span> {issue.resolution}
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={
                        issue.severity === 'critical' || issue.severity === 'high'
                          ? 'destructive'
                          : issue.severity === 'medium'
                            ? 'default'
                            : 'secondary'
                      }
                      className="shrink-0"
                    >
                      {issue.severity}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Vulnerabilities Fixed */}
        {retrospective.vulnerabilitiesFixed.length > 0 && (
          <CollapsibleSection
            title="Security Vulnerabilities Fixed"
            icon={<Shield className="h-4 w-4 text-success" />}
            count={retrospective.vulnerabilitiesFixed.length}
            expanded={expandedSections.vulnerabilities}
            onToggle={() => toggleSection('vulnerabilities')}
          >
            <div className="space-y-3">
              {retrospective.vulnerabilitiesFixed.map((vuln, i) => (
                <div key={i} className="rounded-lg border border-success/30 bg-success/5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{vuln.title}</p>
                      <p className="text-xs text-muted-foreground">{vuln.description}</p>
                    </div>
                    <Badge
                      variant={
                        vuln.severity === 'critical' || vuln.severity === 'high'
                          ? 'destructive'
                          : 'default'
                      }
                      className="shrink-0"
                    >
                      {vuln.severity}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Improvements */}
        {retrospective.improvements.length > 0 && (
          <CollapsibleSection
            title="What Could Be Better"
            icon={<Lightbulb className="h-4 w-4 text-info" />}
            count={retrospective.improvements.length}
            expanded={expandedSections.improvements}
            onToggle={() => toggleSection('improvements')}
          >
            <div className="space-y-3">
              {retrospective.improvements.map((improvement, i) => (
                <div key={i} className="rounded-lg border border-info/30 bg-info/5 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">
                          {improvement.category}
                        </Badge>
                        <p className="text-sm font-medium">{improvement.title}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{improvement.description}</p>
                    </div>
                    <Badge
                      variant={
                        improvement.priority === 'high'
                          ? 'destructive'
                          : improvement.priority === 'medium'
                            ? 'default'
                            : 'secondary'
                      }
                      className="shrink-0"
                    >
                      {improvement.priority}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Codebase Insights */}
        {retrospective.codebaseInsights.length > 0 && (
          <CollapsibleSection
            title="Codebase Improvement Insights"
            icon={<Zap className="h-4 w-4 text-primary" />}
            count={retrospective.codebaseInsights.length}
            expanded={expandedSections.insights}
            onToggle={() => toggleSection('insights')}
          >
            <div className="space-y-3">
              {retrospective.codebaseInsights.map((insight, i) => (
                <div key={i} className="rounded-lg border bg-primary/5 p-3">
                  <div className="flex items-start gap-2">
                    <CategoryIcon category={insight.category} />
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium">{insight.title}</p>
                        <Badge
                          variant={
                            insight.severity === 'critical' || insight.severity === 'high'
                              ? 'destructive'
                              : insight.severity === 'medium'
                                ? 'default'
                                : 'secondary'
                          }
                          className="shrink-0 text-xs"
                        >
                          {insight.severity}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{insight.description}</p>
                      <div className="flex items-start gap-1 mt-2 text-xs text-primary">
                        <Wrench className="h-3 w-3 mt-0.5 shrink-0" />
                        <span>{insight.recommendation}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CollapsibleSection>
        )}

        {/* Next Steps */}
        {(retrospective.nextSteps.length > 0 || retrospective.followUpTasks.length > 0) && (
          <CollapsibleSection
            title="Next Steps & Follow-up Tasks"
            icon={<ArrowRight className="h-4 w-4" />}
            count={retrospective.nextSteps.length + retrospective.followUpTasks.length}
            expanded={expandedSections.nextSteps}
            onToggle={() => toggleSection('nextSteps')}
          >
            <div className="space-y-4">
              {retrospective.nextSteps.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Next Steps</p>
                  <ul className="space-y-1 pl-4">
                    {retrospective.nextSteps.map((step, i) => (
                      <li key={i} className="text-sm text-muted-foreground list-disc">
                        {step}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {retrospective.followUpTasks.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Follow-up Tasks</p>
                  <ul className="space-y-1 pl-4">
                    {retrospective.followUpTasks.map((task, i) => (
                      <li key={i} className="text-sm text-muted-foreground list-disc">
                        {task}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </CollapsibleSection>
        )}

        {/* Constraints */}
        {retrospective.constraints.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Info className="h-4 w-4 text-muted-foreground" />
                Constraints Encountered
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 pl-4">
                {retrospective.constraints.map((constraint, i) => (
                  <li key={i} className="text-sm text-muted-foreground list-disc">
                    {constraint}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <Separator />

        {/* Generated timestamp */}
        <p className="text-xs text-muted-foreground text-center">
          Generated: {new Date(retrospective.generatedAt).toLocaleString()}
        </p>
      </div>
    </ScrollArea>
  );
}

// Helper component for category icons
function CategoryIcon({ category }: { category: string }) {
  const iconClass = 'h-4 w-4 shrink-0 mt-0.5';
  switch (category.toLowerCase()) {
    case 'security':
      return <Shield className={`${iconClass} text-destructive`} />;
    case 'performance':
      return <Zap className={`${iconClass} text-warning`} />;
    case 'architecture':
      return <Scale className={`${iconClass} text-info`} />;
    case 'testing':
      return <CheckCircle2 className={`${iconClass} text-success`} />;
    default:
      return <Wrench className={`${iconClass} text-muted-foreground`} />;
  }
}

// Collapsible section component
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
    <Card>
      <CardHeader className="pb-0">
        <Button
          variant="ghost"
          className="w-full justify-between px-0 py-1 h-auto hover:bg-transparent"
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
      </CardHeader>
      {expanded && <CardContent className="pt-3">{children}</CardContent>}
    </Card>
  );
}
