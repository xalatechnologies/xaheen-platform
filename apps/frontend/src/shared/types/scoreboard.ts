/**
 * Acceptance Scoreboard Types
 * 
 * A durable, test-like feature scoreboard that starts failing and can only be
 * flipped to passing with evidence. This ensures end-to-end verification of features.
 * 
 * Based on: docs/harness/anthropic-effective-harnesses.md
 */

/** Category of acceptance criteria */
export type AcceptanceCriteriaCategory =
  | 'functional'      // Core functionality works as specified
  | 'ui'              // UI/UX requirements met
  | 'performance'     // Performance requirements met
  | 'security'        // Security requirements met
  | 'accessibility'   // Accessibility requirements met
  | 'integration'     // Integration with other systems works
  | 'data'            // Data handling and persistence works
  | 'error_handling'; // Error cases handled correctly

/** A single verification step within an acceptance criterion */
export interface VerificationStep {
  /** Unique step identifier */
  id: string;
  /** Human-readable description of what to verify */
  description: string;
  /** Command or action to run for verification (optional) */
  command?: string;
  /** Expected outcome description */
  expected: string;
}

/** Evidence that a criterion has been verified */
export interface AcceptanceEvidence {
  /** Timestamp when verified */
  verifiedAt: string;
  /** Who/what verified it (agent session, human, automated test) */
  verifiedBy: string;
  /** Screenshot path, log excerpt, or other proof */
  proof?: string;
  /** Git commit hash where this was verified */
  commitHash?: string;
  /** Additional notes */
  notes?: string;
}

/** A single acceptance criterion in the scoreboard */
export interface AcceptanceCriterion {
  /** Unique criterion identifier (e.g., "AC-001") */
  id: string;
  /** Category of this criterion */
  category: AcceptanceCriteriaCategory;
  /** Short title */
  title: string;
  /** Detailed description of what needs to be true */
  description: string;
  /** Reference to requirement ID (e.g., "REQ-001" from SRSD) */
  requirementRef?: string;
  /** Reference to user story or feature */
  featureRef?: string;
  /** Ordered steps to verify this criterion */
  steps: VerificationStep[];
  /** Whether this criterion passes (starts false, can only flip to true) */
  passes: boolean;
  /** Evidence when passes becomes true */
  evidence?: AcceptanceEvidence;
  /** Priority (higher = more critical) */
  priority: 'critical' | 'high' | 'medium' | 'low';
  /** Tags for filtering */
  tags?: string[];
}

/** The complete acceptance scoreboard for a spec */
export interface AcceptanceScoreboard {
  /** Schema version for migrations */
  version: '1.0.0';
  /** Spec ID this scoreboard belongs to */
  specId: string;
  /** Spec name/title */
  specName: string;
  /** When the scoreboard was created */
  createdAt: string;
  /** When the scoreboard was last updated */
  updatedAt: string;
  /** All acceptance criteria */
  criteria: AcceptanceCriterion[];
  /** Summary statistics */
  summary: {
    total: number;
    passing: number;
    failing: number;
    criticalFailing: number;
  };
}

/** Scoreboard update operation (only flip passes to true) */
export interface ScoreboardUpdate {
  criterionId: string;
  evidence: AcceptanceEvidence;
}

/** Result of scoreboard validation */
export interface ScoreboardValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}
