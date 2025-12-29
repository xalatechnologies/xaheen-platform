/**
 * ClarificationQuestionsMessage Component
 *
 * Displays pre-build clarification questions that the AI generated
 * to ensure alignment before implementation starts.
 */

import { HelpCircle, Loader2, Send, SkipForward, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { useState, useEffect, useCallback } from 'react';
import { Button } from '../../ui/button';
import { Label } from '../../ui/label';
import { Textarea } from '../../ui/textarea';
import { startTask } from '../../../stores/task-store';
import type { Task, Clarifications, ClarificationQuestion, ClarificationCategory } from '../../../../shared/types';
import { cn } from '../../../lib/utils';

interface ClarificationQuestionsMessageProps {
  task: Task;
  onClose?: () => void;
}

// Category badge colors and labels
const CATEGORY_CONFIG: Record<ClarificationCategory, { label: string; className: string }> = {
  scope: { label: 'Scope', className: 'bg-blue-500/10 text-blue-500' },
  technical: { label: 'Technical', className: 'bg-purple-500/10 text-purple-500' },
  ux: { label: 'UX', className: 'bg-pink-500/10 text-pink-500' },
  integration: { label: 'Integration', className: 'bg-orange-500/10 text-orange-500' },
  priority: { label: 'Priority', className: 'bg-yellow-500/10 text-yellow-500' },
};

/**
 * Individual question card component
 */
function QuestionCard({
  question,
  answer,
  onAnswerChange,
  isExpanded,
  onToggleExpand,
}: {
  question: ClarificationQuestion;
  answer: string;
  onAnswerChange: (value: string) => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
}) {
  const config = CATEGORY_CONFIG[question.category];
  const hasAnswer = answer.trim().length > 0;

  return (
    <div className={cn(
      "rounded-lg border transition-colors",
      hasAnswer
        ? "border-success/30 bg-success/5"
        : "border-border bg-secondary/30"
    )}>
      {/* Question header */}
      <button
        type="button"
        className="w-full px-4 py-3 flex items-start gap-3 text-left"
        onClick={onToggleExpand}
      >
        <div className="flex-shrink-0 mt-0.5">
          {hasAnswer ? (
            <CheckCircle2 className="h-5 w-5 text-success" />
          ) : (
            <HelpCircle className="h-5 w-5 text-muted-foreground" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", config.className)}>
              {config.label}
            </span>
          </div>
          <p className="text-sm font-medium text-foreground">{question.question}</p>
          {!isExpanded && hasAnswer && (
            <p className="text-xs text-muted-foreground mt-1 truncate">
              Answer: {answer}
            </p>
          )}
        </div>
        <div className="flex-shrink-0">
          {isExpanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="px-4 pb-4 space-y-3 border-t border-border/50">
          {/* Context */}
          {question.context && (
            <div className="pt-3">
              <p className="text-xs text-muted-foreground italic">{question.context}</p>
            </div>
          )}

          {/* Options as quick-select buttons */}
          {question.options && question.options.length > 0 && (
            <div className="pt-2 space-y-2">
              <Label className="text-xs text-muted-foreground">Suggested options:</Label>
              <div className="flex flex-wrap gap-2">
                {question.options.map((option, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={cn(
                      "px-3 py-1.5 text-xs rounded-md border transition-colors",
                      answer === option
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-background hover:bg-secondary/50 text-foreground"
                    )}
                    onClick={() => onAnswerChange(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Custom answer input */}
          <div className="pt-2">
            <Label className="text-xs text-muted-foreground mb-1.5 block">
              Your answer (select above or type custom):
            </Label>
            <Textarea
              value={answer}
              onChange={(e) => onAnswerChange(e.target.value)}
              placeholder="Type your answer here..."
              className="min-h-[80px] text-sm resize-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Main clarification questions message component
 */
export function ClarificationQuestionsMessage({ task, onClose }: ClarificationQuestionsMessageProps) {
  const [clarifications, setClarifications] = useState<Clarifications | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [expandedQuestions, setExpandedQuestions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSkipping, setIsSkipping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load clarifications on mount
  useEffect(() => {
    const loadClarifications = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const result = await window.electronAPI.getClarifications(task.id);
        if (result.success && result.data) {
          setClarifications(result.data);
          // Initialize answers from existing data
          const existingAnswers: Record<string, string> = {};
          for (const q of result.data.questions) {
            existingAnswers[q.id] = q.answer || '';
          }
          setAnswers(existingAnswers);
          // Expand first unanswered question
          const firstUnanswered = result.data.questions.find(q => !q.answer);
          if (firstUnanswered) {
            setExpandedQuestions(new Set([firstUnanswered.id]));
          }
        } else {
          setError(result.error || 'Failed to load clarification questions');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load clarifications');
      } finally {
        setIsLoading(false);
      }
    };

    loadClarifications();
  }, [task.id]);

  // Handle answer change
  const handleAnswerChange = useCallback((questionId: string, value: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: value }));
  }, []);

  // Toggle question expansion
  const toggleQuestion = useCallback((questionId: string) => {
    setExpandedQuestions(prev => {
      const next = new Set(prev);
      if (next.has(questionId)) {
        next.delete(questionId);
      } else {
        next.add(questionId);
      }
      return next;
    });
  }, []);

  // Check if all questions are answered
  const allAnswered = clarifications?.questions.every(q => answers[q.id]?.trim()) ?? false;
  const answeredCount = clarifications?.questions.filter(q => answers[q.id]?.trim()).length ?? 0;
  const totalCount = clarifications?.questions.length ?? 0;

  // Submit answers
  const handleSubmit = async () => {
    if (!allAnswered) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const result = await window.electronAPI.submitClarifications(task.id, answers);
      if (result.success) {
        // Auto-start the task after clarifications are answered
        startTask(task.id);
        // Close after a small delay to show success
        setTimeout(() => {
          onClose?.();
        }, 1000);
      } else {
        setError(result.error || 'Failed to submit answers');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit answers');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Skip clarifications
  const handleSkip = async () => {
    setIsSkipping(true);
    setError(null);

    try {
      const result = await window.electronAPI.skipClarifications(task.id);
      if (result.success) {
        // Auto-start the task
        startTask(task.id);
        setTimeout(() => {
          onClose?.();
        }, 1000);
      } else {
        setError(result.error || 'Failed to skip clarifications');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to skip clarifications');
    } finally {
      setIsSkipping(false);
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="rounded-xl border border-border bg-secondary/30 p-4">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm">Loading clarification questions...</span>
        </div>
      </div>
    );
  }

  // No questions or already answered
  if (!clarifications || clarifications.status !== 'pending' || clarifications.noQuestionsNeeded) {
    return null;
  }

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
      {/* Header */}
      <h3 className="font-medium text-sm text-foreground mb-2 flex items-center gap-2">
        <HelpCircle className="h-4 w-4 text-primary" />
        Clarification Questions
        <span className="text-xs text-muted-foreground font-normal">
          ({answeredCount}/{totalCount} answered)
        </span>
      </h3>

      <p className="text-sm text-muted-foreground mb-4">
        Before starting implementation, please answer these questions to ensure the AI understands your requirements correctly.
      </p>

      {/* Questions list */}
      <div className="space-y-3 mb-4">
        {clarifications.questions.map((question) => (
          <QuestionCard
            key={question.id}
            question={question}
            answer={answers[question.id] || ''}
            onAnswerChange={(value) => handleAnswerChange(question.id, value)}
            isExpanded={expandedQuestions.has(question.id)}
            onToggleExpand={() => toggleQuestion(question.id)}
          />
        ))}
      </div>

      {/* Error message */}
      {error && (
        <p className="text-xs text-destructive mb-3">{error}</p>
      )}

      {/* Action buttons */}
      <div className="flex gap-2">
        <Button
          onClick={handleSubmit}
          disabled={!allAnswered || isSubmitting || isSkipping}
          size="sm"
          variant="default"
          className="flex-1"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Submitting...
            </>
          ) : (
            <>
              <Send className="h-4 w-4 mr-2" />
              Submit & Start Implementation
            </>
          )}
        </Button>
        <Button
          onClick={handleSkip}
          disabled={isSubmitting || isSkipping}
          size="sm"
          variant="ghost"
          className="text-muted-foreground"
        >
          {isSkipping ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <SkipForward className="h-4 w-4 mr-1" />
              Skip
            </>
          )}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground mt-2">
        Answering these questions helps the AI create a more accurate implementation plan.
      </p>
    </div>
  );
}
