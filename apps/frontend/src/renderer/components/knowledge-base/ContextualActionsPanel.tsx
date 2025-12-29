/**
 * Contextual Actions Panel
 * Provides document-type-specific quick actions and insights
 */

import { useState, useCallback } from 'react';
import {
  Target,
  FileCode,
  Database,
  Layout,
  Lightbulb,
  CheckSquare,
  Workflow,
  Sparkles,
  Users,
  FolderOpen,
  TestTube,
  Search,
  Copy,
  ArrowRight,
  RefreshCw,
  FileText,
  Link2,
  Zap,
  Code2,
  PlayCircle,
  BookOpen,
  MessageSquare
} from 'lucide-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Separator } from '../ui/separator';
import { ScrollArea } from '../ui/scroll-area';
import { Textarea } from '../ui/textarea';
import { cn } from '../../lib/utils';

type KBCategory = 'prd' | 'requirements' | 'data' | 'ui-ux' | 'decisions' | 'tasks' | 'bmad';

interface DocumentSummary {
  summary?: string;
  keyPoints?: string[];
  actionItems?: string[];
  tags?: string[];
  relatedConcepts?: string[];
  generated_at?: string;
}

interface QuickAction {
  id: string;
  label: string;
  icon: typeof FileText;
  description: string;
  color: string;
  handler: () => void | Promise<void>;
}

interface ContextualActionsPanelProps {
  category: KBCategory;
  documentName?: string;
  documentSummary?: DocumentSummary;
  isLoading?: boolean;
  onAction: (actionId: string) => void | Promise<void>;
  onChatMessage?: (message: string) => void | Promise<void>;
}

/**
 * Get contextual actions based on document category
 */
function getActionsForCategory(
  category: KBCategory,
  onAction: (id: string) => void | Promise<void>
): QuickAction[] {
  const commonActions: QuickAction[] = [
    {
      id: 'summarize',
      label: 'Summarize',
      icon: Sparkles,
      description: 'Generate AI summary',
      color: 'text-blue-500',
      handler: () => onAction('summarize')
    },
    {
      id: 'find-related',
      label: 'Find Related',
      icon: Link2,
      description: 'Find related documents',
      color: 'text-purple-500',
      handler: () => onAction('find-related')
    }
  ];

  const categoryActions: Record<KBCategory, QuickAction[]> = {
    prd: [
      {
        id: 'extract-goals',
        label: 'Extract Goals',
        icon: Target,
        description: 'Extract product goals',
        color: 'text-blue-500',
        handler: () => onAction('extract-goals')
      },
      {
        id: 'find-stakeholders',
        label: 'Find Stakeholders',
        icon: Users,
        description: 'Identify stakeholders',
        color: 'text-green-500',
        handler: () => onAction('find-stakeholders')
      },
      {
        id: 'generate-tasks',
        label: 'Generate Tasks',
        icon: CheckSquare,
        description: 'Create task breakdown',
        color: 'text-orange-500',
        handler: () => onAction('generate-tasks')
      },
      {
        id: 'improve-content',
        label: 'Improve Content',
        icon: Zap,
        description: 'AI suggestions',
        color: 'text-yellow-500',
        handler: () => onAction('improve-content')
      },
      ...commonActions
    ],
    requirements: [
      {
        id: 'extract-functional',
        label: 'Extract Functional',
        icon: FileCode,
        description: 'List functional requirements',
        color: 'text-green-500',
        handler: () => onAction('extract-functional')
      },
      {
        id: 'extract-nonfunctional',
        label: 'Non-Functional',
        icon: FileCode,
        description: 'List non-functional requirements',
        color: 'text-blue-500',
        handler: () => onAction('extract-nonfunctional')
      },
      {
        id: 'generate-tests',
        label: 'Generate Tests',
        icon: TestTube,
        description: 'Create test scenarios',
        color: 'text-purple-500',
        handler: () => onAction('generate-tests')
      },
      ...commonActions
    ],
    data: [
      {
        id: 'view-schema',
        label: 'View Schema',
        icon: Database,
        description: 'Database schema overview',
        color: 'text-purple-500',
        handler: () => onAction('view-schema')
      },
      {
        id: 'generate-migrations',
        label: 'Generate Migrations',
        icon: Code2,
        description: 'Create database migrations',
        color: 'text-blue-500',
        handler: () => onAction('generate-migrations')
      },
      {
        id: 'validate-relations',
        label: 'Validate Relations',
        icon: Link2,
        description: 'Check data relationships',
        color: 'text-green-500',
        handler: () => onAction('validate-relations')
      },
      ...commonActions
    ],
    'ui-ux': [
      {
        id: 'view-props',
        label: 'View Props',
        icon: Layout,
        description: 'Component props table',
        color: 'text-blue-500',
        handler: () => onAction('view-props')
      },
      {
        id: 'usage-examples',
        label: 'Usage Examples',
        icon: BookOpen,
        description: 'Show code examples',
        color: 'text-green-500',
        handler: () => onAction('usage-examples')
      },
      {
        id: 'find-usages',
        label: 'Find Usages',
        icon: Search,
        description: 'Search for component usage',
        color: 'text-purple-500',
        handler: () => onAction('find-usages')
      },
      {
        id: 'generate-tests',
        label: 'Generate Tests',
        icon: TestTube,
        description: 'Create component tests',
        color: 'text-orange-500',
        handler: () => onAction('generate-tests')
      },
      ...commonActions
    ],
    decisions: [
      {
        id: 'extract-decision',
        label: 'Extract Decision',
        icon: Lightbulb,
        description: 'Identify key decision',
        color: 'text-yellow-500',
        handler: () => onAction('extract-decision')
      },
      {
        id: 'list-alternatives',
        label: 'List Alternatives',
        icon: FolderOpen,
        description: 'Show alternatives considered',
        color: 'text-purple-500',
        handler: () => onAction('list-alternatives')
      },
      {
        id: 'impact-analysis',
        label: 'Impact Analysis',
        icon: Target,
        description: 'Analyze consequences',
        color: 'text-red-500',
        handler: () => onAction('impact-analysis')
      },
      ...commonActions
    ],
    tasks: [
      {
        id: 'break-down',
        label: 'Break Down',
        icon: CheckSquare,
        description: 'Create subtasks',
        color: 'text-blue-500',
        handler: () => onAction('break-down')
      },
      {
        id: 'estimate',
        label: 'Estimate',
        icon: RefreshCw,
        description: 'Add time estimates',
        color: 'text-green-500',
        handler: () => onAction('estimate')
      },
      {
        id: 'prioritize',
        label: 'Prioritize',
        icon: ArrowRight,
        description: 'Suggest priorities',
        color: 'text-orange-500',
        handler: () => onAction('prioritize')
      },
      ...commonActions
    ],
    bmad: [
      {
        id: 'review',
        label: 'Review',
        icon: Workflow,
        description: 'BMAD artifact review',
        color: 'text-blue-500',
        handler: () => onAction('review')
      },
      {
        id: 'validate',
        label: 'Validate',
        icon: CheckSquare,
        description: 'Validate completeness',
        color: 'text-green-500',
        handler: () => onAction('validate')
      },
      ...commonActions
    ]
  };

  return categoryActions[category] || commonActions;
}

export function ContextualActionsPanel({
  category,
  documentName,
  documentSummary,
  isLoading,
  onAction,
  onChatMessage
}: ContextualActionsPanelProps): React.ReactElement {
  const [chatInput, setChatInput] = useState('');
  const [showChat, setShowChat] = useState(false);

  const actions = getActionsForCategory(category, onAction);

  const handleSendMessage = useCallback(async (): Promise<void> => {
    if (!chatInput.trim() || !onChatMessage) return;
    await onChatMessage(chatInput.trim());
    setChatInput('');
  }, [chatInput, onChatMessage]);

  return (
    <div className="w-80 border-l border-border flex flex-col bg-gradient-to-b from-background to-muted/10">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border">
        <h3 className="font-semibold text-sm flex items-center gap-2">
          <Zap className="h-4 w-4 text-primary" />
          Quick Actions
        </h3>
        {documentName && (
          <p className="text-xs text-muted-foreground mt-1 truncate">
            {documentName}
          </p>
        )}
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          {/* Quick Action Buttons */}
          <Card>
            <CardHeader className="p-3">
              <CardTitle className="text-xs uppercase text-muted-foreground font-semibold">
                Document Actions
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 pt-0">
              <div className="grid grid-cols-1 gap-1.5">
                {actions.map((action) => (
                  <Button
                    key={action.id}
                    size="sm"
                    variant="ghost"
                    className="justify-start gap-2 h-9 hover:bg-primary/10 hover:text-primary transition-colors group"
                    onClick={action.handler}
                    disabled={isLoading}
                  >
                    <action.icon className={cn('h-4 w-4 group-hover:scale-110 transition-transform', action.color)} />
                    <div className="flex-1 text-left">
                      <div className="text-sm font-medium">{action.label}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {action.description}
                      </div>
                    </div>
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* AI Summary Insights */}
          {documentSummary && (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="p-3">
                <CardTitle className="text-xs uppercase text-muted-foreground font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Insights
                </CardTitle>
              </CardHeader>
              <CardContent className="p-3 pt-0 space-y-3">
                {/* Summary */}
                {documentSummary.summary && (
                  <div>
                    <h4 className="text-xs font-semibold mb-1">Summary</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {documentSummary.summary}
                    </p>
                  </div>
                )}

                {/* Key Points */}
                {documentSummary.keyPoints && documentSummary.keyPoints.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold mb-1.5">Key Points</h4>
                    <ul className="space-y-1">
                      {documentSummary.keyPoints.slice(0, 5).map((point, index) => (
                        <li key={index} className="text-xs text-muted-foreground flex gap-1.5">
                          <span className="text-primary mt-0.5">•</span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Action Items */}
                {documentSummary.actionItems && documentSummary.actionItems.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold mb-1.5">Action Items</h4>
                    <ul className="space-y-1">
                      {documentSummary.actionItems.map((item, index) => (
                        <li key={index} className="text-xs text-muted-foreground flex gap-1.5">
                          <CheckSquare className="h-3 w-3 text-orange-500 mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Tags */}
                {documentSummary.tags && documentSummary.tags.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold mb-1.5">Tags</h4>
                    <div className="flex flex-wrap gap-1">
                      {documentSummary.tags.map((tag) => (
                        <Badge
                          key={tag}
                          variant="secondary"
                          className="text-[10px] px-2 py-0.5 h-5"
                        >
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Last Updated */}
                {documentSummary.generated_at && (
                  <div className="text-[10px] text-muted-foreground pt-2 border-t border-border/50">
                    Updated {new Date(documentSummary.generated_at).toLocaleString()}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Chat Fallback */}
          <Card className="border-dashed">
            <button
              className="w-full text-left p-3 cursor-pointer hover:bg-accent/50 transition-colors border-b border-border"
              onClick={() => setShowChat(!showChat)}
              aria-expanded={showChat}
              aria-controls="custom-query-panel"
            >
              <div className="text-xs uppercase text-muted-foreground font-semibold flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" />
                Custom Query
                <span className="ml-auto text-[10px]">{showChat ? '−' : '+'}</span>
              </div>
              {!showChat && (
                <p className="text-[10px] mt-1 text-muted-foreground">
                  Ask anything not covered by quick actions
                </p>
              )}
            </button>
            {showChat && (
              <CardContent className="p-3 pt-0">
                <div className="space-y-2">
                  <Textarea
                    placeholder="Ask a custom question..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    className="min-h-[60px] text-xs resize-none"
                  />
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={handleSendMessage}
                    disabled={!chatInput.trim()}
                  >
                    <Sparkles className="h-3 w-3 mr-1.5" />
                    Ask AI
                  </Button>
                </div>
              </CardContent>
            )}
          </Card>
        </div>
      </ScrollArea>
    </div>
  );
}

export default ContextualActionsPanel;
