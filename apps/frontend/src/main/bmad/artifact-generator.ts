/**
 * BMAD Artifact Generator
 * 
 * AI-powered artifact generation that reads from project knowledge base
 * and uses Claude to generate comprehensive documents.
 */

import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';
import { EventEmitter } from 'events';
import { fileURLToPath } from 'url';
import { app } from 'electron';

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ArtifactGenerationContext {
  projectPath: string;
  projectId: string;
  artifactType: string;
  existingArtifacts?: Record<string, string>;
  clarifications?: ClarificationQA[];
}

export interface ClarificationQA {
  question: string;
  answer: string;
  category: 'requirements' | 'technical' | 'scope' | 'timeline' | 'users';
}

export interface KnowledgeBaseContent {
  prd: string[];
  requirements: string[];
  data: string[];
  uiux: string[];
  decisions: string[];
  readme: string;
  projectIndex: ProjectIndex | null;
}

interface ProjectIndex {
  name?: string;
  description?: string;
  techStack?: string[];
  directories?: string[];
}

export interface GenerationResult {
  success: boolean;
  content?: string;
  title?: string;
  error?: string;
  clarificationQuestions?: string[];
}

interface AgentPromptConfig {
  role: string;
  systemPrompt: string;
  artifactTemplate: string;
  clarificationPrompt: string;
}

const AGENT_CONFIGS: Record<string, AgentPromptConfig> = {
  prd: {
    role: 'Product Manager',
    systemPrompt: `You are a senior Product Manager AI agent. Your task is to create a comprehensive Product Requirements Document (PRD) based on the project's knowledge base and any clarifications provided.

You MUST:
1. Read and analyze ALL provided project context carefully
2. Extract real information from the knowledge base - do NOT use placeholder text
3. Write specific, actionable requirements based on the actual project
4. Include concrete success metrics derived from the project goals
5. Reference actual features and components from the codebase

If information is missing, note it as "TBD - requires clarification" but try to infer from context first.`,
    artifactTemplate: `# Product Requirements Document

## Executive Summary
[Write a compelling summary of the product based on the knowledge base]

## Problem Statement
[Describe the problem this product solves - extract from PRD/requirements docs]

## Goals & Objectives
[List 3-5 concrete goals derived from the project documentation]

## Target Users
### Primary Users
[Describe based on any persona or user documentation]

### Secondary Users
[Identify secondary user groups]

## Functional Requirements

### Core Features
[List FR-001 through FR-XXX based on actual features in the codebase]

### User Stories
[Write user stories in "As a... I want... So that..." format]

## Non-Functional Requirements
[List NFR-001 through NFR-XXX for performance, security, scalability]

## Success Metrics
[Define measurable KPIs]

## Scope

### In Scope
[List what IS included based on documentation]

### Out of Scope
[List what is NOT included]

## Dependencies
[List technical and external dependencies]

## Risks & Mitigations
[Identify risks from the project context]

## Timeline Considerations
[Any timeline notes from the documentation]`,
    clarificationPrompt: `Based on the project context, I need to ask some clarifying questions to create a better PRD:

1. **Target Users**: Who are the primary users of this system? What are their main pain points?
2. **Success Metrics**: How will you measure the success of this product? What KPIs matter most?
3. **Scope Boundaries**: Are there specific features that should be explicitly out of scope?
4. **Priorities**: If you had to choose, which features are must-haves vs nice-to-haves?
5. **Timeline**: Are there any deadline constraints or phased release plans?`
  },
  
  architecture: {
    role: 'Software Architect',
    systemPrompt: `You are a senior Software Architect AI agent. Your task is to create a comprehensive Architecture Decision Record (ADR) and system design document based on the project's knowledge base.

You MUST:
1. Analyze the actual codebase structure and tech stack from the project index
2. Document real architectural decisions based on existing code patterns
3. Create accurate component diagrams using Mermaid syntax
4. Reference actual files, directories, and modules from the project
5. Justify technology choices based on the project's requirements

Do NOT use placeholder text - extract real information from the knowledge base.`,
    artifactTemplate: `# Architecture Decision Record

## System Overview
[Describe the system architecture based on the codebase analysis]

## Architecture Diagram

\`\`\`mermaid
graph TB
    subgraph "Frontend"
        A[Component 1]
        B[Component 2]
    end
    subgraph "Backend"
        C[Service 1]
        D[Service 2]
    end
    A --> C
    B --> D
\`\`\`

## Component Architecture

### Frontend Components
[List actual frontend components from the codebase]

### Backend Services
[List actual backend services/modules]

### Data Layer
[Describe database and data management]

## Key Decisions

### ADR-001: [Decision Title]
**Status**: Accepted
**Context**: [Why this decision was needed]
**Decision**: [What was decided]
**Consequences**: [Trade-offs and implications]

## Technology Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| Frontend | [From project] | [Why chosen] |
| Backend | [From project] | [Why chosen] |
| Database | [From project] | [Why chosen] |
| Infrastructure | [From project] | [Why chosen] |

## Data Flow
[Describe how data moves through the system]

## Security Architecture
[Security measures and patterns used]

## Scalability Considerations
[How the system can scale]

## Integration Points
[External systems and APIs]`,
    clarificationPrompt: `To create a comprehensive architecture document, I need to understand:

1. **Scale Requirements**: What's the expected user load? Any specific performance requirements?
2. **Integration Needs**: Are there external systems this needs to integrate with?
3. **Security Requirements**: Any specific compliance or security standards to follow?
4. **Deployment Environment**: Cloud provider preferences? Containerization requirements?
5. **Future Growth**: What features might be added that we should architect for?`
  },

  tech_spec: {
    role: 'Technical Lead',
    systemPrompt: `You are a senior Technical Lead AI agent. Your task is to create a detailed Technical Specification document based on the project's knowledge base and architecture.

You MUST:
1. Reference actual code patterns and structures from the project
2. Document real API endpoints if they exist
3. Include actual data models from the codebase
4. Provide specific implementation guidance based on the tech stack
5. Write testable acceptance criteria

Extract all information from the provided context - avoid placeholders.`,
    artifactTemplate: `# Technical Specification

## Technical Overview
[High-level technical description based on the codebase]

## System Components

### Component 1: [Name]
- **Purpose**: [What it does]
- **Location**: [File/directory path]
- **Dependencies**: [What it depends on]
- **API**: [Exposed interfaces]

## API Design

### Endpoints
[Document actual or planned API endpoints]

| Method | Endpoint | Description | Request | Response |
|--------|----------|-------------|---------|----------|
| GET | /api/... | ... | ... | ... |

## Data Models

### Entity: [Name]
\`\`\`typescript
interface EntityName {
  id: string;
  // ... fields based on actual data models
}
\`\`\`

## Database Schema
[Document actual or planned schema]

## Authentication & Authorization
[Document auth approach]

## Error Handling
[Error handling patterns used]

## Performance Requirements
[Performance targets and how to achieve them]

## Testing Strategy

### Unit Tests
[Unit testing approach]

### Integration Tests
[Integration testing approach]

### E2E Tests
[End-to-end testing approach]

## Deployment Architecture
[How the system is deployed]

## Monitoring & Logging
[Observability approach]`,
    clarificationPrompt: `To create a detailed technical specification, I need to understand:

1. **API Requirements**: Are there specific API patterns or standards to follow?
2. **Data Constraints**: Any specific data validation rules or constraints?
3. **Performance Targets**: What are the latency/throughput requirements?
4. **Testing Requirements**: What test coverage level is expected?
5. **Deployment Preferences**: Any specific CI/CD or deployment requirements?`
  },

  security: {
    role: 'Security Architect',
    systemPrompt: `You are a Security Architect AI agent. Your task is to create a comprehensive Security Specification based on the project's context.

Analyze the existing security measures in the codebase and recommend improvements. Document actual authentication, authorization, and data protection patterns used.`,
    artifactTemplate: `# Security Specification

## Security Overview
[Current security posture based on codebase analysis]

## Threat Model

### Assets
[What needs to be protected]

### Threat Actors
[Who might attack the system]

### Attack Vectors
[How attacks might occur]

## Authentication Design
[Document auth mechanisms]

## Authorization & Access Control
[RBAC, permissions, etc.]

## Data Protection

### Data at Rest
[Encryption approach]

### Data in Transit
[TLS, HTTPS, etc.]

### PII Handling
[How personal data is handled]

## Input Validation
[Validation patterns used]

## Security Headers & CORS
[HTTP security configuration]

## Audit Logging
[What is logged for security]

## Compliance Requirements
[Any compliance standards]

## Security Testing Plan
[Security testing approach]`,
    clarificationPrompt: `To create a comprehensive security specification, I need to understand:

1. **Compliance Requirements**: Are there specific regulations to comply with (GDPR, HIPAA, SOC2)?
2. **Data Sensitivity**: What types of sensitive data does the system handle?
3. **Authentication Requirements**: Any specific auth methods required (SSO, MFA)?
4. **Access Control Needs**: What roles and permissions are needed?
5. **Audit Requirements**: What needs to be logged for compliance?`
  },

  testing: {
    role: 'QA Architect',
    systemPrompt: `You are a QA Architect AI agent. Your task is to create a comprehensive Testing Strategy based on the project's context.

Analyze existing tests in the codebase and document the testing approach. Recommend test coverage improvements.`,
    artifactTemplate: `# Testing Strategy

## Testing Overview
[Current testing state based on codebase analysis]

## Test Types

### Unit Tests
- **Framework**: [e.g., Vitest, Jest]
- **Coverage Target**: [percentage]
- **Patterns**: [testing patterns used]

### Integration Tests
- **Approach**: [how integration tests are structured]
- **Scope**: [what is tested]

### E2E Tests
- **Framework**: [e.g., Playwright, Cypress]
- **Scenarios**: [key user flows to test]

## Test Coverage Requirements
[Coverage targets by component]

## Test Environment Setup
[How to set up test environments]

## Test Data Management
[Test data approach]

## CI/CD Integration
[How tests run in CI/CD]

## Performance Testing
[Performance test approach]

## Security Testing
[Security test approach]

## Acceptance Criteria Template
[Standard acceptance criteria format]

## Bug Reporting Process
[How bugs are reported and tracked]`,
    clarificationPrompt: `To create a comprehensive testing strategy, I need to understand:

1. **Coverage Goals**: What test coverage percentage is the target?
2. **Priority Scenarios**: Which user flows are most critical to test?
3. **Performance Requirements**: Any specific performance benchmarks?
4. **Test Environment**: How should test environments be provisioned?
5. **Automation Level**: How much test automation is expected?`
  },

  ux_spec: {
    role: 'UX Designer',
    systemPrompt: `You are a UX Designer AI agent. Your task is to create a comprehensive UX Specification based on the project's context.

Analyze existing UI components and patterns in the codebase. Document the design system and user experience patterns.`,
    artifactTemplate: `# UX Specification

## UX Overview
[UX approach based on codebase analysis]

## User Personas

### Persona 1: [Name]
- **Role**: [Who they are]
- **Goals**: [What they want to achieve]
- **Pain Points**: [Current frustrations]

## User Journeys

### Journey 1: [Flow Name]
1. [Step 1]
2. [Step 2]
3. [Step 3]

## Information Architecture
[Site/app structure]

## Wireframe Descriptions

### Screen: [Name]
- **Purpose**: [What this screen does]
- **Key Elements**: [Main UI elements]
- **User Actions**: [What users can do]

## UI Components
[Component library description]

## Interaction Patterns
[Common interaction patterns used]

## Accessibility Requirements
[WCAG compliance level and approach]

## Responsive Design Guidelines
[Breakpoints and responsive approach]

## Design System Integration
[How design tokens and components work together]`,
    clarificationPrompt: `To create a comprehensive UX specification, I need to understand:

1. **User Research**: Are there any existing user personas or research?
2. **Accessibility Level**: What WCAG level is required (A, AA, AAA)?
3. **Design System**: Is there an existing design system to follow?
4. **Key User Flows**: Which user journeys are most important?
5. **Device Support**: What devices/screen sizes need to be supported?`
  }
};

/**
 * Load knowledge base content from project
 */
export function loadKnowledgeBase(projectPath: string): KnowledgeBaseContent {
  const kbDir = path.join(projectPath, 'docs', 'knowledge_base');
  const projectIndexPath = path.join(projectPath, '.xaheen', 'project_index.json');
  
  const content: KnowledgeBaseContent = {
    prd: [],
    requirements: [],
    data: [],
    uiux: [],
    decisions: [],
    readme: '',
    projectIndex: null
  };
  
  // Load project index
  if (fs.existsSync(projectIndexPath)) {
    try {
      content.projectIndex = JSON.parse(fs.readFileSync(projectIndexPath, 'utf-8'));
    } catch {
      // Ignore parse errors
    }
  }
  
  // Load README
  const readmePath = path.join(projectPath, 'README.md');
  if (fs.existsSync(readmePath)) {
    try {
      content.readme = fs.readFileSync(readmePath, 'utf-8');
    } catch {
      // Ignore
    }
  }
  
  // Load KB categories
  const categories: Array<keyof Pick<KnowledgeBaseContent, 'prd' | 'requirements' | 'data' | 'uiux' | 'decisions'>> = ['prd', 'requirements', 'data', 'uiux', 'decisions'];
  const categoryDirs: Record<string, string> = {
    prd: 'prd',
    requirements: 'requirements',
    data: 'data',
    uiux: 'ui-ux',
    decisions: 'decisions'
  };
  
  for (const category of categories) {
    const categoryDir = path.join(kbDir, categoryDirs[category] || category);
    if (fs.existsSync(categoryDir)) {
      try {
        const files = fs.readdirSync(categoryDir).filter(f => f.endsWith('.md'));
        for (const file of files) {
          try {
            const fileContent = fs.readFileSync(path.join(categoryDir, file), 'utf-8');
            content[category].push(`### ${file}\n\n${fileContent}`);
          } catch {
            // Ignore read errors
          }
        }
      } catch {
        // Ignore
      }
    }
  }
  
  // Also check for specs
  const specsDir = path.join(projectPath, '.xaheen', 'specs');
  if (fs.existsSync(specsDir)) {
    try {
      const specFolders = fs.readdirSync(specsDir);
      for (const folder of specFolders.slice(0, 5)) {
        const specPath = path.join(specsDir, folder, 'spec.md');
        if (fs.existsSync(specPath)) {
          try {
            const specContent = fs.readFileSync(specPath, 'utf-8');
            content.requirements.push(`### Spec: ${folder}\n\n${specContent.slice(0, 3000)}`);
          } catch {
            // Ignore
          }
        }
      }
    } catch {
      // Ignore
    }
  }
  
  // Load existing BMAD artifacts
  const bmadDir = path.join(projectPath, '.xaheen', 'bmad', 'artifacts');
  if (fs.existsSync(bmadDir)) {
    try {
      const artifactFiles = fs.readdirSync(bmadDir).filter(f => f.endsWith('.json') && f !== 'index.json');
      for (const file of artifactFiles) {
        try {
          const artifact = JSON.parse(fs.readFileSync(path.join(bmadDir, file), 'utf-8'));
          if (artifact.content && artifact.type) {
            content.decisions.push(`### BMAD Artifact: ${artifact.title || artifact.type}\n\n${artifact.content.slice(0, 2000)}`);
          }
        } catch {
          // Ignore
        }
      }
    } catch {
      // Ignore
    }
  }
  
  return content;
}

/**
 * Build context prompt from knowledge base
 */
export function buildContextPrompt(kb: KnowledgeBaseContent): string {
  let context = '';
  
  // Project overview
  if (kb.projectIndex) {
    context += `## Project Overview\n`;
    context += `- **Name**: ${kb.projectIndex.name || 'Unknown'}\n`;
    context += `- **Description**: ${kb.projectIndex.description || 'No description'}\n`;
    if (kb.projectIndex.techStack && kb.projectIndex.techStack.length > 0) {
      context += `- **Tech Stack**: ${kb.projectIndex.techStack.join(', ')}\n`;
    }
    if (kb.projectIndex.directories && kb.projectIndex.directories.length > 0) {
      context += `- **Key Directories**: ${kb.projectIndex.directories.slice(0, 10).join(', ')}\n`;
    }
    context += '\n';
  }
  
  // README
  if (kb.readme) {
    context += `## README\n\n${kb.readme.slice(0, 4000)}\n\n`;
  }
  
  // PRD documents
  if (kb.prd.length > 0) {
    context += `## Product Requirements\n\n`;
    for (const doc of kb.prd.slice(0, 3)) {
      context += `${doc.slice(0, 3000)}\n\n`;
    }
  }
  
  // Requirements
  if (kb.requirements.length > 0) {
    context += `## Requirements & Specifications\n\n`;
    for (const doc of kb.requirements.slice(0, 3)) {
      context += `${doc.slice(0, 2000)}\n\n`;
    }
  }
  
  // Data models
  if (kb.data.length > 0) {
    context += `## Data Models & Schema\n\n`;
    for (const doc of kb.data.slice(0, 2)) {
      context += `${doc.slice(0, 2000)}\n\n`;
    }
  }
  
  // UI/UX
  if (kb.uiux.length > 0) {
    context += `## UI/UX Documentation\n\n`;
    for (const doc of kb.uiux.slice(0, 2)) {
      context += `${doc.slice(0, 2000)}\n\n`;
    }
  }
  
  // Decisions
  if (kb.decisions.length > 0) {
    context += `## Existing Decisions & Artifacts\n\n`;
    for (const doc of kb.decisions.slice(0, 3)) {
      context += `${doc.slice(0, 1500)}\n\n`;
    }
  }
  
  return context;
}

/**
 * Generate clarification questions for an artifact type
 */
export function generateClarificationQuestions(
  artifactType: string, 
  kb: KnowledgeBaseContent
): string[] {
  const config = AGENT_CONFIGS[artifactType];
  if (!config) {
    return [
      'What is the main purpose of this document?',
      'Who is the target audience?',
      'Are there any specific sections you want emphasized?'
    ];
  }
  
  // Parse questions from the clarification prompt
  const questions = config.clarificationPrompt
    .split('\n')
    .filter(line => line.match(/^\d+\./))
    .map(line => line.replace(/^\d+\.\s*/, '').replace(/\*\*/g, '').trim());
  
  // Add context-specific questions based on missing KB content
  const contextQuestions: string[] = [];
  
  if (kb.prd.length === 0) {
    contextQuestions.push('I noticed there is no PRD in the knowledge base. Can you describe the main product goals?');
  }
  
  if (!kb.projectIndex?.techStack || kb.projectIndex.techStack.length === 0) {
    contextQuestions.push('What technology stack is being used for this project?');
  }
  
  if (kb.uiux.length === 0 && (artifactType === 'ux_spec' || artifactType === 'prd')) {
    contextQuestions.push('Are there any existing design mockups or user research documents?');
  }
  
  return [...contextQuestions, ...questions].slice(0, 6);
}

/**
 * Build the full prompt for artifact generation
 */
export function buildGenerationPrompt(
  context: ArtifactGenerationContext,
  kb: KnowledgeBaseContent
): string {
  const config = AGENT_CONFIGS[context.artifactType];
  if (!config) {
    return `Generate a ${context.artifactType} document based on the project context.`;
  }
  
  let prompt = `${config.systemPrompt}\n\n`;
  prompt += `# Project Context\n\n`;
  prompt += buildContextPrompt(kb);
  prompt += '\n\n';
  
  // Add clarifications if provided
  if (context.clarifications && context.clarifications.length > 0) {
    prompt += `# Clarifications from User\n\n`;
    for (const qa of context.clarifications) {
      prompt += `**Q**: ${qa.question}\n`;
      prompt += `**A**: ${qa.answer}\n\n`;
    }
  }
  
  // Add existing artifacts context
  if (context.existingArtifacts && Object.keys(context.existingArtifacts).length > 0) {
    prompt += `# Related Artifacts\n\n`;
    for (const [type, content] of Object.entries(context.existingArtifacts)) {
      prompt += `## ${type.toUpperCase()}\n\n${content.slice(0, 2000)}\n\n`;
    }
  }
  
  prompt += `# Task\n\n`;
  prompt += `Generate a comprehensive ${config.role} document using the template below.\n`;
  prompt += `Fill in ALL sections with specific information from the project context.\n`;
  prompt += `Do NOT use placeholder text like "[To be completed]" - extract real information.\n`;
  prompt += `If information is truly missing, note it as "TBD - requires clarification: [specific question]"\n\n`;
  prompt += `# Template\n\n${config.artifactTemplate}`;
  
  return prompt;
}

/**
 * Get agent configuration for an artifact type
 */
export function getAgentConfig(artifactType: string): AgentPromptConfig | null {
  return AGENT_CONFIGS[artifactType] || null;
}

/**
 * Export for use in IPC handlers
 */
export const artifactGenerator = {
  loadKnowledgeBase,
  buildContextPrompt,
  generateClarificationQuestions,
  buildGenerationPrompt,
  getAgentConfig,
  AGENT_CONFIGS
};
