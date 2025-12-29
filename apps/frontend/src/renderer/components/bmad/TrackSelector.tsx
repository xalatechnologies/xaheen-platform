import type { ReactNode } from 'react';
import { Zap, Layers, Building2, Check } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Label } from '../ui/label';

export type BMADTrack = 'quick' | 'bmad' | 'enterprise';

interface TrackOption {
  id: BMADTrack;
  name: string;
  description: string;
  icon: React.ReactNode;
  taskRange: string;
  features: string[];
}

const TRACK_OPTIONS: TrackOption[] = [
  {
    id: 'quick',
    name: 'Quick',
    description: 'Lightweight track for small features',
    icon: <Zap className="h-5 w-5" />,
    taskRange: '1-15 tasks',
    features: ['Tech spec only', 'Single developer', 'Fast iteration'],
  },
  {
    id: 'bmad',
    name: 'BMAD',
    description: 'Standard track for medium features',
    icon: <Layers className="h-5 w-5" />,
    taskRange: '10-50 tasks',
    features: ['PRD + Architecture', 'Multiple agents', 'Code review'],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Comprehensive track for large features',
    icon: <Building2 className="h-5 w-5" />,
    taskRange: '30+ tasks',
    features: ['Full documentation', 'Security review', 'Test strategy'],
  },
];

interface TrackSelectorProps {
  value: BMADTrack | null;
  onChange: (track: BMADTrack) => void;
  disabled?: boolean;
  recommended?: BMADTrack;
}

export function TrackSelector({ 
  value, 
  onChange, 
  disabled = false,
  recommended 
}: TrackSelectorProps): ReactNode {
  return (
    <div className="space-y-3">
      <Label className="text-sm font-medium">Development Track</Label>
      <div className="grid grid-cols-3 gap-3">
        {TRACK_OPTIONS.map((track) => {
          const isSelected = value === track.id;
          const isRecommended = recommended === track.id;
          
          return (
            <button
              key={track.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange(track.id)}
              className={cn(
                'relative flex flex-col items-start p-3 rounded-lg border-2 transition-all text-left',
                'hover:border-primary/50 hover:bg-accent/50',
                isSelected 
                  ? 'border-primary bg-primary/5' 
                  : 'border-border bg-background',
                disabled && 'opacity-50 cursor-not-allowed'
              )}
            >
              {isRecommended && !isSelected && (
                <span className="absolute -top-2 -right-2 px-1.5 py-0.5 text-[10px] font-medium bg-primary text-primary-foreground rounded-full">
                  Recommended
                </span>
              )}
              
              {isSelected && (
                <span className="absolute top-2 right-2">
                  <Check className="h-4 w-4 text-primary" />
                </span>
              )}
              
              <div className={cn(
                'p-2 rounded-md mb-2',
                isSelected ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
              )}>
                {track.icon}
              </div>
              
              <span className={cn(
                'font-semibold text-sm',
                isSelected ? 'text-primary' : 'text-foreground'
              )}>
                {track.name}
              </span>
              
              <span className="text-xs text-muted-foreground mt-0.5">
                {track.taskRange}
              </span>
              
              <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                {track.description}
              </p>
            </button>
          );
        })}
      </div>
      
      {value && (
        <div className="mt-3 p-3 bg-muted/50 rounded-lg">
          <p className="text-xs font-medium text-muted-foreground mb-2">
            {TRACK_OPTIONS.find(t => t.id === value)?.name} Track Features:
          </p>
          <ul className="space-y-1">
            {TRACK_OPTIONS.find(t => t.id === value)?.features.map((feature, i) => (
              <li key={i} className="text-xs text-muted-foreground flex items-center gap-1.5">
                <Check className="h-3 w-3 text-primary" />
                {feature}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function getRecommendedTrack(taskCount: number): BMADTrack {
  if (taskCount <= 15) return 'quick';
  if (taskCount <= 50) return 'bmad';
  return 'enterprise';
}
