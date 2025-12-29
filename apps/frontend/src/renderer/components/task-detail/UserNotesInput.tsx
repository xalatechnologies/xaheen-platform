/**
 * User Notes Input Component
 * 
 * Allows users to add context/notes to a running task.
 * These notes are saved to the spec directory and can be read by agents.
 */

import { useState, useEffect, type ReactNode } from 'react';
import {
  MessageSquarePlus,
  Send,
  Loader2,
  Trash2,
  FileText,
  Lightbulb,
  Link2,
  AlertCircle,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';

interface UserNote {
  id: string;
  content: string;
  timestamp: string;
  category?: 'reference' | 'instruction' | 'context' | 'requirement';
}

interface UserNotesInputProps {
  taskId: string;
  isTaskRunning: boolean;
}

const CATEGORY_OPTIONS: Array<{
  value: UserNote['category'];
  label: string;
  icon: typeof Lightbulb;
  description: string;
}> = [
  { value: 'instruction', label: 'Instruction', icon: AlertCircle, description: 'Tell the agent what to do' },
  { value: 'reference', label: 'Reference', icon: Link2, description: 'Link to files or docs' },
  { value: 'context', label: 'Context', icon: Lightbulb, description: 'Background information' },
  { value: 'requirement', label: 'Requirement', icon: FileText, description: 'Must-have features' }
];

export function UserNotesInput({ taskId, isTaskRunning }: UserNotesInputProps): ReactNode {
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [newNote, setNewNote] = useState('');
  const [category, setCategory] = useState<UserNote['category']>('context');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load existing notes
  useEffect(() => {
    const loadNotes = async (): Promise<void> => {
      setIsLoading(true);
      try {
        const result = await window.electronAPI.getUserNotes(taskId);
        if (result.success) {
          setNotes(result.notes || []);
        }
      } catch (err) {
        console.error('[UserNotes] Failed to load notes:', err);
      } finally {
        setIsLoading(false);
      }
    };

    loadNotes();
  }, [taskId]);

  const handleAddNote = async (): Promise<void> => {
    if (!newNote.trim() || isSending) return;

    setIsSending(true);
    setError(null);

    try {
      const result = await window.electronAPI.addUserNote(taskId, {
        content: newNote.trim(),
        category
      });

      if (result.success && result.note) {
        setNotes(prev => [...prev, result.note]);
        setNewNote('');
        setIsExpanded(true);
      } else {
        setError(result.error || 'Failed to add note');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add note');
    } finally {
      setIsSending(false);
    }
  };

  const handleClearNotes = async (): Promise<void> => {
    if (!confirm('Clear all notes? This cannot be undone.')) return;

    try {
      const result = await window.electronAPI.clearUserNotes(taskId);
      if (result.success) {
        setNotes([]);
      }
    } catch (err) {
      console.error('[UserNotes] Failed to clear notes:', err);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleAddNote();
    }
  };

  const getCategoryIcon = (cat: UserNote['category']): typeof Lightbulb => {
    const option = CATEGORY_OPTIONS.find(o => o.value === cat);
    return option?.icon || Lightbulb;
  };

  const getCategoryColor = (cat: UserNote['category']): string => {
    switch (cat) {
      case 'instruction': return 'text-red-500 bg-red-500/10';
      case 'reference': return 'text-blue-500 bg-blue-500/10';
      case 'requirement': return 'text-amber-500 bg-amber-500/10';
      default: return 'text-green-500 bg-green-500/10';
    }
  };

  if (isLoading) {
    return (
      <div className="p-3 border-t border-border">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm">Loading notes...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-border bg-card/50">
      {/* Header */}
      <div 
        className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-muted/50 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2">
          <MessageSquarePlus className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">Add Context for Agent</span>
          {notes.length > 0 && (
            <Badge variant="secondary" className="text-xs">
              {notes.length} note{notes.length !== 1 ? 's' : ''}
            </Badge>
          )}
        </div>
        <Button variant="ghost" size="icon" className="h-6 w-6">
          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>

      {/* Content */}
      {isExpanded && (
        <div className="px-3 pb-3 space-y-3">
          {/* Existing notes */}
          {notes.length > 0 && (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {notes.map((note) => {
                const Icon = getCategoryIcon(note.category);
                return (
                  <div 
                    key={note.id}
                    className={cn(
                      'flex items-start gap-2 p-2 rounded-md text-sm',
                      getCategoryColor(note.category)
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="break-words">{note.content}</p>
                      <span className="text-xs opacity-70">
                        {new Date(note.timestamp).toLocaleTimeString([], { 
                          hour: '2-digit', 
                          minute: '2-digit' 
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Category selector */}
          <div className="flex gap-1 flex-wrap">
            {CATEGORY_OPTIONS.map((option) => {
              const Icon = option.icon;
              return (
                <Button
                  key={option.value}
                  variant={category === option.value ? 'default' : 'outline'}
                  size="sm"
                  className="h-7 text-xs gap-1"
                  onClick={() => setCategory(option.value)}
                  title={option.description}
                >
                  <Icon className="h-3 w-3" />
                  {option.label}
                </Button>
              );
            })}
          </div>

          {/* Input */}
          <div className="flex gap-2">
            <Textarea
              placeholder={
                isTaskRunning
                  ? "Add context for the agent... (Ctrl+Enter to send)"
                  : "Add notes before starting the task..."
              }
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              onKeyDown={handleKeyDown}
              className="min-h-[60px] resize-none text-sm"
              disabled={isSending}
            />
            <div className="flex flex-col gap-1">
              <Button
                onClick={handleAddNote}
                disabled={!newNote.trim() || isSending}
                size="icon"
                className="h-8 w-8"
                title="Add note"
              >
                {isSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
              {notes.length > 0 && (
                <Button
                  onClick={handleClearNotes}
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  title="Clear all notes"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Error message */}
          {error && (
            <p className="text-xs text-destructive">{error}</p>
          )}

          {/* Help text */}
          <p className="text-xs text-muted-foreground">
            Notes are saved to the task and will be read by the agent during planning.
          </p>
        </div>
      )}
    </div>
  );
}
