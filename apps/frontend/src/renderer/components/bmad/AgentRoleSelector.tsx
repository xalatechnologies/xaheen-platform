import type { ReactNode } from 'react';
import { 
  User, 
  Wrench, 
  Code2, 
  Palette, 
  ShieldCheck, 
  Users,
  Check,
  Info
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { Label } from '../ui/label';
import { Checkbox } from '../ui/checkbox';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../ui/tooltip';
import type { BMADTrack } from './TrackSelector';

export type AgentRole = 'pm' | 'architect' | 'developer' | 'ux_designer' | 'qa' | 'bmad_master';

interface AgentRoleOption {
  id: AgentRole;
  name: string;
  shortName: string;
  description: string;
  icon: React.ReactNode;
  capabilities: string[];
  requiredFor: BMADTrack[];
  recommendedFor: BMADTrack[];
}

const AGENT_ROLE_OPTIONS: AgentRoleOption[] = [
  {
    id: 'pm',
    name: 'Product Manager',
    shortName: 'PM',
    description: 'Defines vision, requirements, and priorities',
    icon: <User className="h-4 w-4" />,
    capabilities: ['Requirements gathering', 'Stakeholder analysis', 'Roadmap planning'],
    requiredFor: ['bmad', 'enterprise'],
    recommendedFor: ['bmad', 'enterprise'],
  },
  {
    id: 'architect',
    name: 'Architect',
    shortName: 'ARC',
    description: 'Designs system architecture and technical approach',
    icon: <Wrench className="h-4 w-4" />,
    capabilities: ['Architecture design', 'Tech stack selection', 'API design'],
    requiredFor: ['bmad', 'enterprise'],
    recommendedFor: ['bmad', 'enterprise'],
  },
  {
    id: 'developer',
    name: 'Developer',
    shortName: 'DEV',
    description: 'Implements features and fixes bugs',
    icon: <Code2 className="h-4 w-4" />,
    capabilities: ['Code implementation', 'Debugging', 'Refactoring'],
    requiredFor: ['quick', 'bmad', 'enterprise'],
    recommendedFor: ['quick', 'bmad', 'enterprise'],
  },
  {
    id: 'ux_designer',
    name: 'UX Designer',
    shortName: 'UXD',
    description: 'Designs user interfaces and experiences',
    icon: <Palette className="h-4 w-4" />,
    capabilities: ['UI design', 'User flows', 'Accessibility'],
    requiredFor: [],
    recommendedFor: ['enterprise'],
  },
  {
    id: 'qa',
    name: 'QA Engineer',
    shortName: 'QA',
    description: 'Reviews code and ensures quality',
    icon: <ShieldCheck className="h-4 w-4" />,
    capabilities: ['Code review', 'Testing', 'Quality assurance'],
    requiredFor: ['bmad', 'enterprise'],
    recommendedFor: ['bmad', 'enterprise'],
  },
  {
    id: 'bmad_master',
    name: 'BMAD Master',
    shortName: 'BMM',
    description: 'Orchestrates workflow and routes to specialists',
    icon: <Users className="h-4 w-4" />,
    capabilities: ['Workflow orchestration', 'Task routing', 'Progress tracking'],
    requiredFor: [],
    recommendedFor: ['enterprise'],
  },
];

interface AgentRoleSelectorProps {
  value: AgentRole[];
  onChange: (roles: AgentRole[]) => void;
  track: BMADTrack | null;
  disabled?: boolean;
}

export function AgentRoleSelector({
  value,
  onChange,
  track,
  disabled = false,
}: AgentRoleSelectorProps): ReactNode {
  const toggleRole = (roleId: AgentRole): void => {
    const isRequired = track && AGENT_ROLE_OPTIONS.find(r => r.id === roleId)?.requiredFor.includes(track);
    
    if (isRequired) return;
    
    if (value.includes(roleId)) {
      onChange(value.filter(r => r !== roleId));
    } else {
      onChange([...value, roleId]);
    }
  };
  
  const isRequired = (roleId: AgentRole): boolean => {
    if (!track) return false;
    return AGENT_ROLE_OPTIONS.find(r => r.id === roleId)?.requiredFor.includes(track) ?? false;
  };
  
  const isRecommended = (roleId: AgentRole): boolean => {
    if (!track) return false;
    return AGENT_ROLE_OPTIONS.find(r => r.id === roleId)?.recommendedFor.includes(track) ?? false;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-medium">Agent Roles</Label>
        <span className="text-xs text-muted-foreground">
          {value.length} selected
        </span>
      </div>
      
      <div className="grid grid-cols-2 gap-2">
        {AGENT_ROLE_OPTIONS.map((role) => {
          const isSelected = value.includes(role.id);
          const required = isRequired(role.id);
          const recommended = isRecommended(role.id);
          
          return (
            <TooltipProvider key={role.id}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    disabled={disabled || required}
                    onClick={() => toggleRole(role.id)}
                    className={cn(
                      'relative flex items-center gap-2 p-2.5 rounded-lg border transition-all text-left',
                      'hover:border-primary/50',
                      isSelected 
                        ? 'border-primary bg-primary/5' 
                        : 'border-border bg-background',
                      (disabled || required) && 'cursor-not-allowed',
                      required && 'opacity-70'
                    )}
                  >
                    <div className={cn(
                      'flex items-center justify-center w-8 h-8 rounded-md',
                      isSelected ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'
                    )}>
                      {role.icon}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <span className={cn(
                          'text-sm font-medium truncate',
                          isSelected ? 'text-primary' : 'text-foreground'
                        )}>
                          {role.shortName}
                        </span>
                        {required && (
                          <span className="px-1 py-0.5 text-[9px] font-medium bg-muted text-muted-foreground rounded">
                            Required
                          </span>
                        )}
                        {!required && recommended && !isSelected && (
                          <span className="px-1 py-0.5 text-[9px] font-medium bg-primary/10 text-primary rounded">
                            Rec
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {role.name}
                      </p>
                    </div>
                    
                    {isSelected && (
                      <Check className="h-4 w-4 text-primary shrink-0" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="max-w-[200px]">
                  <p className="font-medium">{role.name}</p>
                  <p className="text-xs text-muted-foreground mt-1">{role.description}</p>
                  <div className="mt-2 space-y-0.5">
                    {role.capabilities.map((cap, i) => (
                      <p key={i} className="text-xs flex items-center gap-1">
                        <Check className="h-3 w-3 text-primary" />
                        {cap}
                      </p>
                    ))}
                  </div>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        })}
      </div>
    </div>
  );
}

export function getDefaultAgentsForTrack(track: BMADTrack): AgentRole[] {
  const roles: AgentRole[] = [];
  
  for (const role of AGENT_ROLE_OPTIONS) {
    if (role.requiredFor.includes(track) || role.recommendedFor.includes(track)) {
      roles.push(role.id);
    }
  }
  
  return roles;
}

export function getRequiredAgentsForTrack(track: BMADTrack): AgentRole[] {
  return AGENT_ROLE_OPTIONS
    .filter(role => role.requiredFor.includes(track))
    .map(role => role.id);
}
