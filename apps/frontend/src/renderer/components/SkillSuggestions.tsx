/**
 * Skill Suggestions Component
 *
 * Shows relevant skills based on detected task domain.
 * Uses debounced detection to avoid excessive IPC calls.
 */

import { useState, useEffect, useRef } from 'react';
import { Lightbulb, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '../lib/utils';

interface SkillSuggestion {
  name: string;
  description: string;
  category: string;
}

interface SkillSuggestionsProps {
  title: string;
  description: string;
  disabled?: boolean;
}

// Domain display names
const DOMAIN_LABELS: Record<string, string> = {
  frontend: 'Frontend',
  backend: 'Backend',
  database: 'Database',
  devops: 'DevOps',
  testing: 'Testing',
  documentation: 'Documentation',
  design: 'Design',
  security: 'Security',
  general: 'General',
};

export function SkillSuggestions({ title, description, disabled }: SkillSuggestionsProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [domain, setDomain] = useState<string>('general');
  const [skills, setSkills] = useState<SkillSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced skill detection
  useEffect(() => {
    // Clear previous timeout
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    // Need at least some text to detect domain
    const hasContent = title.trim().length > 3 || description.trim().length > 10;
    if (!hasContent) {
      setDomain('general');
      setSkills([]);
      return;
    }

    // Debounce to avoid too many IPC calls
    debounceRef.current = setTimeout(async () => {
      setIsLoading(true);
      try {
        const result = await window.electronAPI.supabase?.getLocalSkills({
          title: title.trim(),
          description: description.trim(),
        });

        if (result?.success) {
          setDomain(result.domain);
          setSkills(result.skills || []);
        }
      } catch {
        // Silently ignore errors
      } finally {
        setIsLoading(false);
      }
    }, 500); // 500ms debounce

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [title, description]);

  // Don't render if no skills detected
  if (skills.length === 0 && domain === 'general') {
    return null;
  }

  return (
    <div className="rounded-lg border border-border bg-muted/20">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className={cn(
          'flex items-center gap-2 w-full px-3 py-2 text-sm text-muted-foreground',
          'hover:text-foreground transition-colors rounded-lg',
          disabled && 'opacity-50 pointer-events-none'
        )}
        disabled={disabled}
      >
        <Lightbulb className="h-4 w-4 text-yellow-500" />
        <span className="flex-1 text-left">
          {isLoading ? (
            'Detecting skills...'
          ) : (
            <>
              Detected: <span className="font-medium text-foreground">{DOMAIN_LABELS[domain] || domain}</span>
              {skills.length > 0 && (
                <span className="text-xs ml-1">({skills.length} skills available)</span>
              )}
            </>
          )}
        </span>
        {isExpanded ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
      </button>

      {isExpanded && skills.length > 0 && (
        <div className="px-3 pb-3 space-y-2">
          <p className="text-xs text-muted-foreground">
            These skills will be available to the agent:
          </p>
          <div className="flex flex-wrap gap-2">
            {skills.slice(0, 6).map((skill) => (
              <span
                key={skill.name}
                className="inline-flex items-center px-2 py-1 rounded-md text-xs bg-primary/10 text-primary border border-primary/20"
                title={skill.description}
              >
                {skill.name.split('-').map(word =>
                  word.charAt(0).toUpperCase() + word.slice(1)
                ).join(' ')}
              </span>
            ))}
            {skills.length > 6 && (
              <span className="inline-flex items-center px-2 py-1 rounded-md text-xs text-muted-foreground">
                +{skills.length - 6} more
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
