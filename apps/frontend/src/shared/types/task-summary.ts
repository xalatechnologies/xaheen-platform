/**
 * Task Completion Summary Types
 * Human-readable summary of what the agent accomplished
 */

export interface TaskCompletionSummary {
  // Basic info
  taskId: string;
  taskTitle: string;
  completedAt: string;
  duration: string;

  // What was done
  overview: string;
  keyAccomplishments: string[];
  filesModified: FileChange[];
  
  // Metrics
  metrics: TaskMetrics;

  // Challenges and learnings
  challengesFaced: Challenge[];
  
  // Future recommendations
  recommendations: Recommendation[];
  
  // Raw data for reference
  subtasksSummary: SubtaskSummary[];
}

export interface FileChange {
  path: string;
  action: 'created' | 'modified' | 'deleted';
  linesAdded: number;
  linesRemoved: number;
  summary: string;
}

export interface TaskMetrics {
  totalSubtasks: number;
  completedSubtasks: number;
  failedAttempts: number;
  totalTokensUsed?: number;
  estimatedCost?: string;
  linesOfCodeChanged: number;
  filesAffected: number;
  commitsGenerated: number;
}

export interface Challenge {
  description: string;
  resolution: string;
  category: 'technical' | 'scope' | 'dependency' | 'complexity' | 'other';
}

export interface Recommendation {
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  category: 'improvement' | 'refactor' | 'test' | 'documentation' | 'performance';
}

export interface SubtaskSummary {
  id: string;
  title: string;
  status: 'completed' | 'failed' | 'skipped';
  duration?: string;
  outcome?: string;
}
