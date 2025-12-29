/**
 * AI Summary Card
 * Displays AI-generated document summary above the content
 */

import { Sparkles, Tag, CheckSquare, Link2, Calendar } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { Separator } from '../ui/separator';

interface DocumentSummary {
  summary?: string;
  keyPoints?: string[];
  actionItems?: string[];
  tags?: string[];
  relatedConcepts?: string[];
  generated_at?: string;
}

interface AISummaryCardProps {
  summary: DocumentSummary;
  documentName: string;
}

export function AISummaryCard({ summary, documentName }: AISummaryCardProps): React.ReactElement {
  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-primary/10 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          AI Summary
          {summary.generated_at && (
            <span className="text-xs text-muted-foreground font-normal ml-auto flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {new Date(summary.generated_at).toLocaleDateString()}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {/* Summary Text */}
        {summary.summary && (
          <div>
            <p className="text-sm text-foreground/90 leading-relaxed">
              {summary.summary}
            </p>
          </div>
        )}

        {summary.summary && (summary.keyPoints || summary.actionItems || summary.tags) && (
          <Separator />
        )}

        {/* Key Points */}
        {summary.keyPoints && summary.keyPoints.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold mb-2 text-foreground/80">Key Points</h4>
            <ul className="space-y-1.5">
              {summary.keyPoints.map((point, index) => (
                <li key={index} className="text-xs text-foreground/70 flex gap-2">
                  <span className="text-primary mt-0.5 font-bold">•</span>
                  <span className="flex-1">{point}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Items */}
        {summary.actionItems && summary.actionItems.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold mb-2 text-foreground/80 flex items-center gap-1.5">
              <CheckSquare className="h-3 w-3" />
              Action Items
            </h4>
            <ul className="space-y-1.5">
              {summary.actionItems.map((item, index) => (
                <li key={index} className="text-xs text-foreground/70 flex gap-2">
                  <CheckSquare className="h-3 w-3 text-orange-500 mt-0.5 shrink-0" />
                  <span className="flex-1">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Tags and Related Concepts */}
        <div className="flex flex-wrap gap-2 pt-1">
          {summary.tags && summary.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 items-center">
              <Tag className="h-3 w-3 text-muted-foreground" />
              {summary.tags.map((tag) => (
                <Badge
                  key={tag}
                  variant="secondary"
                  className="text-[10px] px-2 py-0.5 h-5 bg-primary/10 text-primary hover:bg-primary/20"
                >
                  {tag}
                </Badge>
              ))}
            </div>
          )}

          {summary.relatedConcepts && summary.relatedConcepts.length > 0 && (
            <div className="flex flex-wrap gap-1.5 items-center">
              <Link2 className="h-3 w-3 text-muted-foreground" />
              {summary.relatedConcepts.map((concept) => (
                <Badge
                  key={concept}
                  variant="outline"
                  className="text-[10px] px-2 py-0.5 h-5"
                >
                  {concept}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export default AISummaryCard;
