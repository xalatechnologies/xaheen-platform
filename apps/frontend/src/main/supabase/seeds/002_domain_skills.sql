-- ============================================
-- DOMAIN-SPECIFIC SKILLS SEED DATA
-- Project-specific skills for different tech stacks
-- Run this after 001_skills.sql
-- ============================================

-- ============================================
-- FRONTEND SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'react-component-development',
  'Build React components with hooks, state management, and best practices',
  '# React Component Development Skill

## Capabilities
- Create functional components with TypeScript
- Use React hooks (useState, useEffect, useMemo, useCallback)
- Implement custom hooks for reusable logic
- Handle component lifecycle and side effects
- Apply SOLID principles to component design
- Use TailwindCSS for styling with class-variance-authority
- Implement accessible components with proper ARIA attributes

## Component Pattern
```typescript
interface ButtonProps {
  variant?: ''primary'' | ''secondary'';
  size?: ''sm'' | ''md'' | ''lg'';
  children: React.ReactNode;
  onClick?: () => void;
}

export function Button({ 
  variant = ''primary'', 
  size = ''md'', 
  children, 
  onClick 
}: ButtonProps): React.ReactElement {
  return (
    <button
      className={cn(
        ''rounded-md font-medium transition-colors'',
        variants[variant],
        sizes[size]
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
```

## Guidelines
1. Always define explicit TypeScript interfaces for props
2. Use React.ReactElement as return type
3. Implement proper error boundaries
4. Use memo() for expensive renders
5. Extract reusable logic into custom hooks',
  'coding',
  ARRAY['frontend'],
  ARRAY['typescript', 'javascript'],
  ARRAY['react', 'nextjs'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'nextjs-development',
  'Build Next.js applications with App Router, SSR, and API routes',
  '# Next.js Development Skill

## Capabilities
- Use App Router for file-based routing
- Implement Server Components and Client Components
- Create API routes and server actions
- Handle data fetching with proper caching
- Implement middleware for auth and redirects
- Optimize images and fonts
- Configure next.config.js properly

## App Router Structure
```
app/
├── layout.tsx          # Root layout
├── page.tsx            # Home page
├── loading.tsx         # Loading UI
├── error.tsx           # Error UI
├── (auth)/
│   ├── login/page.tsx
│   └── register/page.tsx
├── dashboard/
│   ├── layout.tsx
│   └── page.tsx
└── api/
    └── users/route.ts
```

## Server vs Client Components
```typescript
// Server Component (default)
async function UserProfile({ id }: { id: string }) {
  const user = await db.user.findUnique({ where: { id } });
  return <div>{user.name}</div>;
}

// Client Component
''use client'';
function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(c => c + 1)}>{count}</button>;
}
```

## Guidelines
1. Prefer Server Components by default
2. Use ''use client'' only when needed (interactivity, hooks)
3. Implement proper loading and error states
4. Use generateStaticParams for static generation
5. Configure proper caching strategies',
  'coding',
  ARRAY['frontend'],
  ARRAY['typescript'],
  ARRAY['nextjs', 'react'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'ui-ux-implementation',
  'Implement beautiful, accessible user interfaces',
  '# UI/UX Implementation Skill

## Capabilities
- Use TailwindCSS utility classes effectively
- Implement responsive designs (mobile-first)
- Create animations with Framer Motion
- Use shadcn/ui component patterns
- Implement dark/light theme support
- Follow accessibility guidelines (WCAG)
- Use Lucide icons consistently

## TailwindCSS Patterns
```typescript
// Responsive design
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

// Dark mode
<div className="bg-white dark:bg-gray-900 text-gray-900 dark:text-white">

// Interactive states
<button className="hover:bg-primary/90 focus:ring-2 active:scale-95">

// Animations
<div className="transition-all duration-200 ease-in-out">
```

## Accessibility Checklist
1. Use semantic HTML elements
2. Add ARIA labels where needed
3. Ensure keyboard navigation
4. Maintain color contrast ratios (4.5:1)
5. Provide focus indicators
6. Support screen readers

## Guidelines
1. Never hardcode colors - use design tokens
2. Always implement responsive breakpoints
3. Test with keyboard navigation
4. Use Lucide icons from lucide-react
5. Follow shadcn/ui patterns for consistency',
  'coding',
  ARRAY['frontend', 'design'],
  ARRAY['typescript', 'css'],
  ARRAY['tailwindcss', 'react'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- BACKEND SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'nestjs-development',
  'Build scalable backend services with NestJS',
  '# NestJS Development Skill

## Capabilities
- Create modules, controllers, and services
- Implement dependency injection
- Use decorators for routing and validation
- Handle authentication with guards
- Implement interceptors and pipes
- Create custom exceptions and filters
- Use TypeORM or Prisma for database access

## Module Structure
```typescript
// user.module.ts
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  controllers: [UserController],
  providers: [UserService],
  exports: [UserService],
})
export class UserModule {}

// user.controller.ts
@Controller(''users'')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  findAll(): Promise<User[]> {
    return this.userService.findAll();
  }

  @Post()
  @UsePipes(new ValidationPipe())
  create(@Body() createUserDto: CreateUserDto): Promise<User> {
    return this.userService.create(createUserDto);
  }
}
```

## Guidelines
1. Follow single responsibility principle per module
2. Use DTOs with class-validator for input validation
3. Implement proper exception handling
4. Use guards for authentication/authorization
5. Write unit tests for services',
  'coding',
  ARRAY['backend'],
  ARRAY['typescript'],
  ARRAY['nestjs'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'supabase-integration',
  'Use Supabase for database, auth, and storage',
  '# Supabase Integration Skill

## Capabilities
- Create and query Supabase tables
- Use pgvector for embeddings
- Implement Row Level Security (RLS)
- Handle file uploads to Storage
- Use Supabase Auth for authentication
- Create database functions and triggers
- Implement real-time subscriptions

## Client Setup
```typescript
import { createClient } from ''@supabase/supabase-js'';

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_ANON_KEY!
);
```

## Common Operations
```typescript
// Query with filters
const { data, error } = await supabase
  .from(''users'')
  .select(''*'')
  .eq(''status'', ''active'')
  .order(''created_at'', { ascending: false });

// Insert with returning
const { data, error } = await supabase
  .from(''posts'')
  .insert({ title, content, user_id })
  .select()
  .single();

// Vector search
const { data } = await supabase.rpc(''match_documents'', {
  query_embedding: embedding,
  match_threshold: 0.7,
  match_count: 10
});

// File upload
const { data, error } = await supabase.storage
  .from(''images'')
  .upload(`${userId}/${filename}`, file);
```

## RLS Policy Example
```sql
CREATE POLICY "Users can view own data"
  ON users FOR SELECT
  USING (auth.uid() = id);
```',
  'coding',
  ARRAY['database', 'backend'],
  ARRAY['typescript', 'sql'],
  ARRAY['supabase'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- TESTING SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'unit-testing',
  'Write comprehensive unit tests',
  '# Unit Testing Skill

## Capabilities
- Write tests with Jest or Vitest
- Use describe/it blocks for organization
- Mock dependencies with vi.mock or jest.mock
- Test async functions properly
- Achieve high code coverage
- Test edge cases and error conditions
- Use snapshot testing when appropriate

## Test Structure
```typescript
import { describe, it, expect, vi, beforeEach } from ''vitest'';
import { UserService } from ''./user.service'';

describe(''UserService'', () => {
  let service: UserService;
  let mockDb: MockDatabase;

  beforeEach(() => {
    mockDb = createMockDatabase();
    service = new UserService(mockDb);
  });

  describe(''createUser'', () => {
    it(''should create user with valid data'', async () => {
      const input = { email: ''test@example.com'', name: ''Test'' };
      
      const result = await service.createUser(input);
      
      expect(result.id).toBeDefined();
      expect(result.email).toBe(input.email);
      expect(mockDb.insert).toHaveBeenCalledWith(''users'', input);
    });

    it(''should throw on invalid email'', async () => {
      const input = { email: ''invalid'', name: ''Test'' };
      
      await expect(service.createUser(input))
        .rejects.toThrow(''Invalid email format'');
    });
  });
});
```

## Mocking Patterns
```typescript
// Mock module
vi.mock(''./database'', () => ({
  query: vi.fn(),
}));

// Mock implementation
mockFn.mockResolvedValue({ id: 1 });
mockFn.mockRejectedValue(new Error(''Failed''));
```',
  'testing',
  ARRAY['testing'],
  ARRAY['typescript', 'javascript'],
  ARRAY['jest', 'vitest'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'e2e-testing',
  'Write end-to-end tests with Playwright',
  '# E2E Testing Skill

## Capabilities
- Write Playwright test scenarios
- Use page objects for maintainability
- Handle authentication in tests
- Test across multiple browsers
- Capture screenshots on failure
- Test responsive designs
- Implement visual regression tests

## Test Example
```typescript
import { test, expect } from ''@playwright/test'';

test.describe(''Authentication'', () => {
  test(''user can login with valid credentials'', async ({ page }) => {
    await page.goto(''/login'');
    
    await page.fill(''[data-testid="email"]'', ''user@example.com'');
    await page.fill(''[data-testid="password"]'', ''password123'');
    await page.click(''[data-testid="submit"]'');
    
    await expect(page).toHaveURL(''/dashboard'');
    await expect(page.locator(''h1'')).toContainText(''Welcome'');
  });

  test(''shows error for invalid credentials'', async ({ page }) => {
    await page.goto(''/login'');
    
    await page.fill(''[data-testid="email"]'', ''wrong@example.com'');
    await page.fill(''[data-testid="password"]'', ''wrongpass'');
    await page.click(''[data-testid="submit"]'');
    
    await expect(page.locator(''.error'')).toBeVisible();
  });
});
```

## Page Object Pattern
```typescript
class LoginPage {
  constructor(private page: Page) {}

  async login(email: string, password: string) {
    await this.page.fill(''[data-testid="email"]'', email);
    await this.page.fill(''[data-testid="password"]'', password);
    await this.page.click(''[data-testid="submit"]'');
  }
}
```',
  'testing',
  ARRAY['testing', 'frontend'],
  ARRAY['typescript'],
  ARRAY['playwright', 'cypress'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- DEVOPS SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'cicd-pipeline',
  'Create and maintain CI/CD pipelines',
  '# CI/CD Pipeline Skill

## Capabilities
- Write GitHub Actions workflows
- Configure build and test jobs
- Implement deployment automation
- Handle environment secrets
- Create reusable workflow templates
- Implement caching for faster builds
- Set up branch protection rules

## GitHub Actions Workflow
```yaml
name: CI/CD

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - uses: pnpm/action-setup@v2
        with:
          version: 8
          
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: ''pnpm''
          
      - run: pnpm install
      - run: pnpm test
      - run: pnpm build

  deploy:
    needs: test
    if: github.ref == ''refs/heads/main''
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to Production
        env:
          DEPLOY_TOKEN: ${{ secrets.DEPLOY_TOKEN }}
        run: ./scripts/deploy.sh
```

## Guidelines
1. Run tests before any deployment
2. Use environment secrets for sensitive data
3. Implement caching for dependencies
4. Add status badges to README
5. Set up notifications for failures',
  'devops',
  ARRAY['devops'],
  ARRAY['yaml', 'bash'],
  ARRAY['github-actions'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'anthropic',
  'docker-containers',
  'Containerize applications with Docker',
  '# Docker & Containers Skill

## Capabilities
- Write optimized Dockerfiles
- Use multi-stage builds
- Create docker-compose configurations
- Handle environment variables
- Implement health checks
- Optimize image size
- Set up container networking

## Optimized Dockerfile
```dockerfile
# Build stage
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json pnpm-lock.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Production stage
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

EXPOSE 3000
HEALTHCHECK CMD wget -q --spider http://localhost:3000/health || exit 1

CMD ["node", "dist/main.js"]
```

## Docker Compose
```yaml
version: ''3.8''

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgres://db:5432/app
    depends_on:
      - db

  db:
    image: postgres:15-alpine
    volumes:
      - postgres_data:/var/lib/postgresql/data
    environment:
      - POSTGRES_PASSWORD=secret

volumes:
  postgres_data:
```',
  'devops',
  ARRAY['devops'],
  ARRAY['dockerfile', 'yaml'],
  ARRAY['docker', 'kubernetes'],
  'domain-skills',
  '1.0',
  '{"project_specific": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- TOOL SKILLS
-- ============================================

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'tool',
  'file-operations',
  'Read, write, and manage files in the project',
  '# File Operations Skill

## Capabilities
- Read file contents
- Write and create files
- Edit existing files with precision
- Search files by name or content
- Navigate directory structures

## Common Operations
- Read file to understand existing code
- Create new files for components/modules
- Edit specific sections without rewriting entire file
- Search for usage patterns across codebase
- Check file existence before operations

## Guidelines
1. Always read before editing
2. Preserve existing formatting and comments
3. Create parent directories if needed
4. Use appropriate file extensions
5. Follow project naming conventions',
  'tools',
  ARRAY['general'],
  ARRAY[]::text[],
  ARRAY[]::text[],
  'claude-agent-sdk',
  '1.0',
  '{"tool": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'tool',
  'terminal-commands',
  'Execute shell commands and scripts',
  '# Terminal Commands Skill

## Capabilities
- Run shell commands
- Execute build scripts
- Run tests
- Manage git operations
- Install dependencies

## Common Commands
```bash
# Package management
pnpm install
pnpm add <package>
pnpm remove <package>

# Development
pnpm dev
pnpm build
pnpm test

# Git operations
git status
git add -A
git commit -m "message"
git push origin branch

# File operations
ls -la
cat filename
grep -r "pattern" .
```

## Guidelines
1. Check command safety before running
2. Use non-destructive commands when exploring
3. Prefer package manager scripts over raw commands
4. Always verify destructive operations
5. Use git status before commits',
  'tools',
  ARRAY['general'],
  ARRAY['bash'],
  ARRAY[]::text[],
  'claude-agent-sdk',
  '1.0',
  '{"tool": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

INSERT INTO skills (type, name, description, content, category, domain, languages, frameworks, source, version, metadata)
VALUES (
  'mcp',
  'web-search',
  'Search the web for information using Perplexity',
  '# Web Search Skill

## Capabilities
- Search for documentation
- Find code examples
- Research technologies
- Get current information
- Verify facts

## When to Use
- Looking up library documentation
- Finding implementation examples
- Researching best practices
- Checking compatibility information
- Verifying current versions

## Guidelines
1. Use specific, targeted queries
2. Verify information from multiple sources
3. Check dates for time-sensitive info
4. Prefer official documentation
5. Cross-reference with codebase context',
  'research',
  ARRAY['general'],
  ARRAY[]::text[],
  ARRAY[]::text[],
  'perplexity-mcp',
  '1.0',
  '{"mcp": true}'::jsonb
)
ON CONFLICT (project_id, name) WHERE project_id IS NOT NULL DO UPDATE SET
  content = EXCLUDED.content,
  updated_at = NOW();

-- ============================================
-- Log seed completion
-- ============================================
DO $$
BEGIN
  RAISE NOTICE 'Domain skills seed completed. Inserted 13 domain-specific skills.';
END $$;
