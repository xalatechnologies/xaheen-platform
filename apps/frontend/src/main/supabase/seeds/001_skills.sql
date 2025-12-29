-- ============================================
-- SKILLS SEED DATA
-- Based on https://github.com/anthropics/skills
-- Run this after schema.sql
-- ============================================

-- Note: These skills will be inserted with a NULL project_id
-- They will be copied to each project when provisioned
-- Or you can run this with a specific project_id

-- ============================================
-- CREATIVE & DESIGN SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'algorithmic-art',
  'Create generative art using p5.js with seeded randomness, flow fields, and particle systems',
  '# Algorithmic Art Skill

## Purpose
Create beautiful generative art pieces using p5.js with mathematical algorithms.

## Capabilities
- Generate seeded random art for reproducibility
- Create flow fields and particle systems
- Implement mathematical patterns (Perlin noise, fractals)
- Export high-resolution images

## Guidelines
1. Always use seeded randomness for reproducibility
2. Start with a clear algorithmic philosophy
3. Balance complexity with visual clarity
4. Consider color theory and composition

## Implementation Pattern
```javascript
function setup() {
  createCanvas(800, 800);
  randomSeed(seed);
  noiseSeed(seed);
}

function draw() {
  // Use Perlin noise for organic movement
  let x = noise(frameCount * 0.01) * width;
  let y = noise(frameCount * 0.01 + 1000) * height;
}
```

## Output Format
- Interactive HTML with p5.js
- High-resolution PNG exports
- Configurable parameters',
  'creative-design',
  ARRAY['frontend', 'design'],
  ARRAY['javascript'],
  ARRAY['p5js'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'canvas-design',
  'Design beautiful visual art in PNG and PDF formats using design philosophies',
  '# Canvas Design Skill

## Purpose
Create professional visual designs using HTML Canvas and export to multiple formats.

## Capabilities
- Design logos, banners, and graphics
- Apply design philosophies (minimalism, material design)
- Export to PNG, PDF, SVG
- Implement typography and color systems

## Guidelines
1. Follow design principles (balance, contrast, hierarchy)
2. Use consistent spacing and alignment
3. Apply color theory for harmonious palettes
4. Ensure accessibility with proper contrast ratios

## Design Philosophy Examples
- **Minimalist**: Clean lines, whitespace, limited colors
- **Material**: Depth, shadows, bold colors
- **Brutalist**: Raw, unconventional, high contrast

## Output Format
- PNG for web graphics
- PDF for print materials
- SVG for scalable graphics',
  'creative-design',
  ARRAY['design', 'frontend'],
  ARRAY['javascript', 'typescript'],
  ARRAY['canvas', 'pdf-lib'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'slack-gif-creator',
  'Create animated GIFs optimized for Slack size constraints',
  '# Slack GIF Creator Skill

## Purpose
Create optimized animated GIFs that work well within Slack file size limits.

## Capabilities
- Create animated GIFs under 1MB
- Optimize frame count and dimensions
- Apply dithering for smaller file sizes
- Preview animations before export

## Guidelines
1. Keep dimensions under 400x400px for best results
2. Limit to 10-30 frames for file size
3. Use limited color palettes (64-128 colors)
4. Apply dithering for gradients

## Optimization Tips
- Reduce frame rate to 10-15 fps
- Use solid colors over gradients
- Crop to essential content area
- Consider looping vs non-looping',
  'creative-design',
  ARRAY['design'],
  ARRAY['javascript'],
  ARRAY['gif-encoder', 'canvas'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- ENTERPRISE & COMMUNICATION SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'brand-guidelines',
  'Apply official brand colors and typography to artifacts consistently',
  '# Brand Guidelines Skill

## Purpose
Ensure consistent brand application across all visual outputs.

## Capabilities
- Apply brand color palettes
- Use approved typography
- Maintain logo usage guidelines
- Create brand-compliant templates

## Implementation
```css
:root {
  --brand-primary: #your-primary-color;
  --brand-secondary: #your-secondary-color;
  --brand-accent: #your-accent-color;
  --font-heading: ''Your Heading Font'', sans-serif;
  --font-body: ''Your Body Font'', sans-serif;
}
```

## Guidelines
1. Never alter brand colors
2. Maintain minimum logo clear space
3. Use approved font combinations
4. Follow accessibility standards',
  'enterprise-communication',
  ARRAY['design', 'documentation'],
  ARRAY['css', 'typescript'],
  ARRAY['tailwindcss'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'internal-comms',
  'Write internal communications like status reports, newsletters, and FAQs',
  '# Internal Communications Skill

## Purpose
Create clear, effective internal communications for various purposes.

## Document Types
- **Status Reports**: Project updates, metrics, blockers
- **Newsletters**: Company news, team highlights, announcements
- **FAQs**: Common questions with clear answers
- **Memos**: Policy updates, procedural changes
- **Meeting Notes**: Action items, decisions, attendees

## Guidelines
1. Lead with the most important information
2. Use bullet points for scanability
3. Include clear action items with owners
4. Keep tone professional but approachable

## Status Report Template
```markdown
# [Project Name] Status Report - [Date]

## Summary
[2-3 sentence executive summary]

## Progress This Week
- [Accomplishment 1]
- [Accomplishment 2]

## Blockers
- [Blocker 1] - Owner: [Name]

## Next Week
- [Priority 1]
- [Priority 2]
```',
  'enterprise-communication',
  ARRAY['documentation', 'general'],
  ARRAY['markdown'],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'theme-factory',
  'Style artifacts with preset professional themes or generate custom themes',
  '# Theme Factory Skill

## Purpose
Apply professional themes to any artifact or generate custom themes on-the-fly.

## Preset Themes
1. **Corporate Blue**: Professional, trustworthy
2. **Startup Fresh**: Modern, energetic
3. **Tech Dark**: Developer-friendly dark mode
4. **Nature Green**: Organic, sustainable
5. **Luxury Gold**: Premium, elegant
6. **Healthcare Blue**: Clinical, clean
7. **Education Warm**: Friendly, approachable
8. **Finance Navy**: Serious, secure
9. **Creative Vibrant**: Bold, artistic
10. **Minimal Mono**: Clean, focused

## Theme Structure
```typescript
interface Theme {
  name: string;
  colors: {
    primary: string;
    secondary: string;
    background: string;
    surface: string;
    text: string;
    muted: string;
  };
  typography: {
    heading: string;
    body: string;
    mono: string;
  };
  spacing: ''compact'' | ''comfortable'' | ''spacious'';
  borderRadius: ''none'' | ''sm'' | ''md'' | ''lg'' | ''full'';
}
```

## Usage
Apply theme by specifying name or generating custom based on:
- Industry/domain
- Brand colors
- Target audience
- Mood/tone',
  'enterprise-communication',
  ARRAY['design', 'frontend'],
  ARRAY['css', 'typescript'],
  ARRAY['tailwindcss'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- DEVELOPMENT & TECHNICAL SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'code-review',
  'Perform thorough code reviews following best practices',
  '# Code Review Skill

## Purpose
Conduct comprehensive code reviews that improve code quality and team knowledge.

## Review Checklist
1. **Correctness**: Does the code do what it is supposed to?
2. **Security**: Are there any vulnerabilities?
3. **Performance**: Are there efficiency concerns?
4. **Readability**: Is the code easy to understand?
5. **Maintainability**: Will this be easy to modify later?
6. **Testing**: Is there adequate test coverage?
7. **Documentation**: Are complex parts explained?

## Review Format
```markdown
## Summary
[Overall assessment]

## Critical Issues
- [Issue with file:line reference]

## Suggestions
- [Improvement suggestion]

## Praise
- [What was done well]

## Questions
- [Clarification needed]
```

## Guidelines
1. Be constructive, not critical
2. Explain the "why" behind suggestions
3. Acknowledge good patterns
4. Suggest alternatives when rejecting code',
  'development-technical',
  ARRAY['general'],
  ARRAY['typescript', 'javascript', 'python'],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'api-design',
  'Design RESTful APIs following industry best practices',
  '# API Design Skill

## Purpose
Design consistent, intuitive, and scalable REST APIs.

## Principles
1. Use nouns for resources, verbs for actions
2. Use proper HTTP methods (GET, POST, PUT, PATCH, DELETE)
3. Return appropriate status codes
4. Version your APIs
5. Implement pagination for lists

## URL Structure
```
GET    /api/v1/users          # List users
POST   /api/v1/users          # Create user
GET    /api/v1/users/:id      # Get user
PATCH  /api/v1/users/:id      # Update user
DELETE /api/v1/users/:id      # Delete user
GET    /api/v1/users/:id/posts # Get user posts
```

## Response Format
```typescript
interface ApiResponse<T> {
  data: T;
  meta?: {
    page: number;
    perPage: number;
    total: number;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}
```

## Status Codes
- 200: Success
- 201: Created
- 204: No Content
- 400: Bad Request
- 401: Unauthorized
- 403: Forbidden
- 404: Not Found
- 422: Validation Error
- 500: Server Error',
  'development-technical',
  ARRAY['backend'],
  ARRAY['typescript', 'python'],
  ARRAY['express', 'nestjs', 'fastapi'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'database-schema',
  'Design normalized database schemas with proper relationships',
  '# Database Schema Design Skill

## Purpose
Design efficient, normalized database schemas with proper relationships.

## Normalization Guidelines
1. **1NF**: Eliminate repeating groups
2. **2NF**: Remove partial dependencies
3. **3NF**: Remove transitive dependencies

## Common Patterns
```sql
-- User table with timestamps
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- One-to-Many relationship
CREATE TABLE posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Many-to-Many relationship
CREATE TABLE post_tags (
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  tag_id UUID REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (post_id, tag_id)
);
```

## Best Practices
1. Use UUIDs for primary keys
2. Add timestamps for auditing
3. Use foreign key constraints
4. Create indexes for frequently queried columns
5. Consider soft deletes for important data',
  'development-technical',
  ARRAY['database', 'backend'],
  ARRAY['sql', 'typescript'],
  ARRAY['prisma', 'typeorm', 'supabase'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'testing-strategies',
  'Implement comprehensive testing strategies with unit, integration, and E2E tests',
  '# Testing Strategies Skill

## Purpose
Implement comprehensive testing at all levels of the testing pyramid.

## Testing Pyramid
1. **Unit Tests** (70%): Fast, isolated, test single functions
2. **Integration Tests** (20%): Test component interactions
3. **E2E Tests** (10%): Test full user workflows

## Unit Test Pattern
```typescript
describe(''UserService'', () => {
  describe(''createUser'', () => {
    it(''should create user with valid data'', async () => {
      const user = await userService.createUser({
        email: ''test@example.com'',
        name: ''Test User''
      });
      
      expect(user.id).toBeDefined();
      expect(user.email).toBe(''test@example.com'');
    });
    
    it(''should throw on duplicate email'', async () => {
      await expect(
        userService.createUser({ email: ''existing@example.com'', name: ''Test'' })
      ).rejects.toThrow(''Email already exists'');
    });
  });
});
```

## E2E Test Pattern
```typescript
test(''user can complete checkout'', async ({ page }) => {
  await page.goto(''/products'');
  await page.click(''[data-testid="add-to-cart"]'');
  await page.click(''[data-testid="checkout"]'');
  await page.fill(''[name="email"]'', ''test@example.com'');
  await page.click(''[data-testid="submit"]'');
  await expect(page.locator(''.success'')).toBeVisible();
});
```

## Guidelines
1. Test behavior, not implementation
2. Use meaningful test names
3. Follow AAA pattern (Arrange, Act, Assert)
4. Mock external dependencies
5. Keep tests independent',
  'development-technical',
  ARRAY['testing'],
  ARRAY['typescript', 'javascript'],
  ARRAY['jest', 'vitest', 'playwright', 'cypress'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'git-workflow',
  'Follow Git best practices for branching, commits, and pull requests',
  '# Git Workflow Skill

## Purpose
Maintain clean Git history with meaningful commits and proper branching.

## Branch Naming
```
feature/ABC-123-add-user-auth
bugfix/ABC-124-fix-login-redirect
hotfix/ABC-125-security-patch
chore/update-dependencies
docs/update-readme
```

## Commit Message Format
```
type(scope): subject

body (optional)

footer (optional)
```

## Commit Types
- **feat**: New feature
- **fix**: Bug fix
- **docs**: Documentation
- **style**: Formatting
- **refactor**: Code restructuring
- **test**: Adding tests
- **chore**: Maintenance

## Pull Request Template
```markdown
## Description
[What does this PR do?]

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change

## Testing
- [ ] Unit tests added
- [ ] E2E tests added

## Checklist
- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Documentation updated
```',
  'development-technical',
  ARRAY['devops', 'general'],
  ARRAY['bash'],
  ARRAY['git'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'performance-optimization',
  'Optimize application performance for web and backend systems',
  '# Performance Optimization Skill

## Purpose
Identify and resolve performance bottlenecks in web applications.

## Frontend Optimizations
1. **Code Splitting**: Lazy load routes and components
2. **Image Optimization**: Use WebP, lazy loading, proper sizing
3. **Bundle Size**: Tree shaking, dynamic imports
4. **Caching**: Service workers, HTTP caching
5. **Rendering**: Virtual scrolling, memo, useMemo

## React Patterns
```typescript
// Memoize expensive components
const ExpensiveComponent = memo(({ data }) => {
  // ...
});

// Memoize expensive calculations
const processedData = useMemo(() => 
  expensiveCalculation(data), 
  [data]
);

// Memoize callbacks
const handleClick = useCallback(() => {
  doSomething(id);
}, [id]);
```

## Backend Optimizations
1. **Database**: Indexes, query optimization, connection pooling
2. **Caching**: Redis, in-memory caching
3. **API**: Pagination, field selection, compression
4. **Async**: Non-blocking operations, queues

## Metrics to Monitor
- Time to First Byte (TTFB)
- First Contentful Paint (FCP)
- Largest Contentful Paint (LCP)
- Cumulative Layout Shift (CLS)
- Time to Interactive (TTI)',
  'development-technical',
  ARRAY['frontend', 'backend'],
  ARRAY['typescript', 'javascript'],
  ARRAY['react', 'nextjs'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'security-best-practices',
  'Implement security best practices for web applications',
  '# Security Best Practices Skill

## Purpose
Protect applications from common security vulnerabilities.

## OWASP Top 10 Prevention
1. **Injection**: Use parameterized queries
2. **Broken Auth**: Implement MFA, secure sessions
3. **Sensitive Data**: Encrypt at rest and in transit
4. **XXE**: Disable external entities
5. **Broken Access Control**: Implement RBAC
6. **Misconfiguration**: Secure defaults
7. **XSS**: Sanitize input, CSP headers
8. **Deserialization**: Validate input
9. **Vulnerable Components**: Keep deps updated
10. **Logging**: Log security events

## Implementation Examples
```typescript
// Parameterized queries (prevents SQL injection)
const user = await db.query(
  ''SELECT * FROM users WHERE id = $1'',
  [userId]
);

// Input sanitization
import DOMPurify from ''dompurify'';
const clean = DOMPurify.sanitize(userInput);

// Password hashing
import bcrypt from ''bcrypt'';
const hash = await bcrypt.hash(password, 12);

// JWT with expiration
const token = jwt.sign(
  { userId },
  SECRET,
  { expiresIn: ''1h'' }
);
```

## Security Headers
```typescript
// Helmet.js configuration
app.use(helmet({
  contentSecurityPolicy: true,
  crossOriginEmbedderPolicy: true,
  crossOriginOpenerPolicy: true,
  crossOriginResourcePolicy: true,
  hsts: true,
  noSniff: true,
  xssFilter: true
}));
```',
  'development-technical',
  ARRAY['security', 'backend', 'frontend'],
  ARRAY['typescript'],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- DOCUMENT SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'technical-writing',
  'Write clear technical documentation for various audiences',
  '# Technical Writing Skill

## Purpose
Create clear, comprehensive technical documentation.

## Document Types
1. **README**: Project overview and quick start
2. **API Docs**: Endpoint reference with examples
3. **Guides**: Step-by-step tutorials
4. **Architecture**: System design documentation
5. **Runbooks**: Operational procedures

## README Template
```markdown
# Project Name

Brief description of what this project does.

## Features
- Feature 1
- Feature 2

## Quick Start
npm install
npm run dev

## Documentation
- [Getting Started](./docs/getting-started.md)
- [API Reference](./docs/api.md)

## Contributing
See [CONTRIBUTING.md](./CONTRIBUTING.md)

## License
MIT
```

## Guidelines
1. Start with the user goal
2. Use consistent terminology
3. Include code examples
4. Test all instructions
5. Keep up to date',
  'document-skills',
  ARRAY['documentation'],
  ARRAY['markdown'],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'prd-creation',
  'Create comprehensive Product Requirements Documents',
  '# PRD Creation Skill

## Purpose
Create comprehensive Product Requirements Documents that align teams.

## PRD Structure
1. **Executive Summary**: What and why
2. **Problem Statement**: Pain points being solved
3. **Goals & Success Metrics**: Measurable outcomes
4. **User Stories**: Who benefits and how
5. **Requirements**: Functional and non-functional
6. **Design**: Wireframes and flows
7. **Technical Considerations**: Constraints
8. **Timeline**: Milestones and phases
9. **Risks**: Known risks and mitigations

## Requirements Format
```markdown
### FR-001: User Authentication
**Priority**: P0 (Must Have)
**Description**: Users must be able to log in with email/password
**Acceptance Criteria**:
- [ ] User can enter email and password
- [ ] Invalid credentials show error message
- [ ] Successful login redirects to dashboard
- [ ] Session persists for 7 days
```

## Success Metrics Template
| Metric | Current | Target | Timeline |
|--------|---------|--------|----------|
| User Signups | 100/day | 500/day | 3 months |
| Conversion | 2% | 5% | 6 months |',
  'document-skills',
  ARRAY['documentation', 'general'],
  ARRAY['markdown'],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'architecture-docs',
  'Document system architecture with diagrams and decision records',
  '# Architecture Documentation Skill

## Purpose
Document system architecture for understanding and decision-making.

## Document Types
1. **System Overview**: High-level architecture
2. **Component Design**: Individual service details
3. **ADRs**: Architecture Decision Records
4. **Sequence Diagrams**: Interaction flows

## ADR Template
```markdown
# ADR-001: Use PostgreSQL for Primary Database

## Status
Accepted

## Context
We need a primary database for storing user and application data.

## Decision
Use PostgreSQL with Supabase as our primary database.

## Consequences
**Positive**:
- Strong consistency guarantees
- Rich query capabilities
- pgvector for embeddings

**Negative**:
- Requires more ops knowledge than NoSQL
- Vertical scaling limitations
```

## Mermaid Diagrams
```mermaid
graph TD
    A[Client] --> B[API Gateway]
    B --> C[Auth Service]
    B --> D[User Service]
    D --> E[(PostgreSQL)]
    D --> F[(Redis Cache)]
```',
  'document-skills',
  ARRAY['documentation', 'backend'],
  ARRAY['markdown', 'mermaid'],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- DATA ANALYSIS SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'data-visualization',
  'Create effective data visualizations and charts',
  '# Data Visualization Skill

## Purpose
Create clear, informative data visualizations.

## Chart Selection Guide
- **Comparison**: Bar charts, grouped bars
- **Trend**: Line charts, area charts
- **Composition**: Pie charts, stacked bars
- **Distribution**: Histograms, box plots
- **Relationship**: Scatter plots, bubble charts

## Best Practices
1. Choose the right chart type
2. Use clear labels and legends
3. Apply consistent colors
4. Avoid chartjunk
5. Make it accessible

## React Implementation
```typescript
import { LineChart, Line, XAxis, YAxis, Tooltip } from ''recharts'';

const Chart = ({ data }) => (
  <LineChart width={600} height={300} data={data}>
    <XAxis dataKey="date" />
    <YAxis />
    <Tooltip />
    <Line type="monotone" dataKey="value" stroke="#8884d8" />
  </LineChart>
);
```

## Color Guidelines
- Use colorblind-friendly palettes
- Limit to 5-7 colors
- Use sequential colors for ordered data
- Use diverging colors for data with midpoint',
  'data-analysis',
  ARRAY['frontend', 'design'],
  ARRAY['typescript', 'javascript'],
  ARRAY['d3', 'recharts', 'chart-js'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'data-analysis',
  'Analyze data sets to extract insights and patterns',
  '# Data Analysis Skill

## Purpose
Extract meaningful insights from data through systematic analysis.

## Analysis Process
1. **Define Questions**: What are we trying to learn?
2. **Collect Data**: Gather relevant data sources
3. **Clean Data**: Handle missing values, outliers
4. **Explore**: Descriptive statistics, visualizations
5. **Analyze**: Statistical tests, correlations
6. **Interpret**: Draw conclusions
7. **Communicate**: Present findings

## Common Analyses
```python
import pandas as pd
import numpy as np

# Load and explore
df = pd.read_csv(''data.csv'')
df.describe()
df.info()

# Clean
df = df.dropna()
df = df[df[''value''] > 0]

# Analyze
correlation = df[''x''].corr(df[''y''])
grouped = df.groupby(''category'').mean()

# Statistical tests
from scipy import stats
t_stat, p_value = stats.ttest_ind(group1, group2)
```

## Reporting Template
```markdown
## Key Findings
1. [Finding 1 with supporting data]
2. [Finding 2 with supporting data]

## Recommendations
1. [Action based on findings]

## Limitations
- [Data limitations]
- [Methodology limitations]
```',
  'data-analysis',
  ARRAY['general'],
  ARRAY['python', 'sql'],
  ARRAY['pandas', 'numpy'],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- META SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'skill-creator',
  'Guide for creating effective skills that extend Claude capabilities',
  '# Skill Creator Skill

## Purpose
Create effective skills that extend Claude capabilities.

## What Skills Provide
1. Specialized workflows - Multi-step procedures
2. Tool integrations - Working with specific formats/APIs
3. Domain expertise - Company-specific knowledge
4. Bundled resources - Scripts and references

## Core Principles

### Concise is Key
The context window is a public good. Only add what Claude does not already know.
- Challenge each piece: "Does Claude need this?"
- Prefer examples over explanations

### Degrees of Freedom
- **High freedom**: Text instructions for flexible tasks
- **Medium freedom**: Pseudocode for preferred patterns
- **Low freedom**: Specific scripts for fragile operations

## Skill Structure
```markdown
---
name: my-skill-name
description: What this skill does and when to use it
---

# My Skill Name

[Instructions Claude will follow]

## Examples
- Example 1
- Example 2

## Guidelines
- Guideline 1
- Guideline 2
```

## Creation Process
1. Understand with concrete examples
2. Plan reusable contents
3. Initialize the skill
4. Edit and refine
5. Package for distribution
6. Iterate based on feedback',
  'meta-skills',
  ARRAY['general'],
  ARRAY['markdown'],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'prompt-engineering',
  'Craft effective prompts for AI assistants',
  '# Prompt Engineering Skill

## Purpose
Create effective prompts that get the best results from AI assistants.

## Principles
1. **Be Specific**: Clear, unambiguous instructions
2. **Provide Context**: Background information needed
3. **Show Examples**: Few-shot learning
4. **Set Constraints**: Format, length, style
5. **Iterate**: Refine based on outputs

## Prompt Structure
```markdown
[Context/Role]
You are an expert [domain] assistant.

[Task]
Your task is to [specific task].

[Constraints]
- Output format: [format]
- Length: [constraint]
- Style: [style]

[Examples]
Input: [example input]
Output: [example output]

[Input]
[Actual user input]
```

## Techniques
- **Chain of Thought**: "Think step by step..."
- **Role Playing**: "You are a senior engineer..."
- **Few-Shot**: Provide 2-3 examples
- **Negative Examples**: "Do NOT..."
- **Output Format**: JSON, markdown, etc.

## Anti-patterns
- Vague instructions
- Missing context
- No examples
- Conflicting constraints',
  'meta-skills',
  ARRAY['general'],
  ARRAY[]::text[],
  ARRAY[]::text[],
  'anthropic-skills',
  '1.0',
  '{"official": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- Log seed completion
-- ============================================
DO $$
BEGIN
  RAISE NOTICE 'Skills seed completed. Inserted 18 Anthropic skills.';
END $$;
