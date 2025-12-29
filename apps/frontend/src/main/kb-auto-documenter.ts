/**
 * Knowledge Base Auto-Documenter
 *
 * Automatically generates documentation from code:
 * - React/Vue component documentation
 * - API endpoint documentation
 * - Database schema documentation
 * - Environment variables documentation
 * - Function/class API reference
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from 'fs';
import path from 'path';

export interface ComponentDoc {
  name: string;
  filePath: string;
  description: string;
  props: Array<{
    name: string;
    type: string;
    required: boolean;
    description?: string;
    defaultValue?: string;
  }>;
  examples: string[];
}

export interface APIEndpointDoc {
  method: string;
  path: string;
  handler: string;
  description: string;
  parameters: Array<{
    name: string;
    type: string;
    location: 'path' | 'query' | 'body';
    required: boolean;
    description?: string;
  }>;
  responses: Array<{
    status: number;
    description: string;
    schema?: string;
  }>;
}

export interface DatabaseSchemaDoc {
  models: Array<{
    name: string;
    fields: Array<{
      name: string;
      type: string;
      required: boolean;
      unique?: boolean;
      default?: string;
      relation?: string;
    }>;
    relations: Array<{
      field: string;
      relatedModel: string;
      type: 'one-to-one' | 'one-to-many' | 'many-to-many';
    }>;
  }>;
}

export interface EnvVarDoc {
  name: string;
  description: string;
  required: boolean;
  defaultValue?: string;
  example?: string;
}

export interface FunctionDoc {
  name: string;
  signature: string;
  description: string;
  parameters: Array<{
    name: string;
    type: string;
    description?: string;
  }>;
  returns?: {
    type: string;
    description?: string;
  };
  filePath: string;
}

export interface AutoDocumentationResult {
  components: ComponentDoc[];
  apiEndpoints: APIEndpointDoc[];
  databaseSchema?: DatabaseSchemaDoc;
  envVars: EnvVarDoc[];
  functions: FunctionDoc[];
  filesProcessed: number;
  docsGenerated: number;
}

export class KBAutoDocumenter {
  private projectPath: string;
  private kbPath: string;
  private excludeDirs = [
    'node_modules',
    '.git',
    'dist',
    'build',
    'out',
    '.next',
    'coverage',
    '.xaheen',
    'docs/knowledge_base',
  ];

  constructor(projectPath: string) {
    this.projectPath = projectPath;
    this.kbPath = path.join(projectPath, 'docs', 'knowledge_base');
  }

  /**
   * Generate all documentation
   */
  async generateDocumentation(): Promise<AutoDocumentationResult> {
    const result: AutoDocumentationResult = {
      components: [],
      apiEndpoints: [],
      envVars: [],
      functions: [],
      filesProcessed: 0,
      docsGenerated: 0,
    };

    // 1. Extract component documentation
    result.components = await this.extractComponentDocs();
    if (result.components.length > 0) {
      await this.saveComponentDocs(result.components);
      result.docsGenerated++;
    }

    // 2. Extract API endpoint documentation
    result.apiEndpoints = await this.extractAPIEndpoints();
    if (result.apiEndpoints.length > 0) {
      await this.saveAPIEndpointDocs(result.apiEndpoints);
      result.docsGenerated++;
    }

    // 3. Extract database schema
    result.databaseSchema = await this.extractDatabaseSchema();
    if (result.databaseSchema) {
      await this.saveDatabaseSchemaDocs(result.databaseSchema);
      result.docsGenerated++;
    }

    // 4. Extract environment variables
    result.envVars = await this.extractEnvVars();
    if (result.envVars.length > 0) {
      await this.saveEnvVarDocs(result.envVars);
      result.docsGenerated++;
    }

    // 5. Extract function/class documentation
    result.functions = await this.extractFunctionDocs();
    if (result.functions.length > 0) {
      await this.saveFunctionDocs(result.functions);
      result.docsGenerated++;
    }

    return result;
  }

  /**
   * Extract React/Vue component documentation
   */
  private async extractComponentDocs(): Promise<ComponentDoc[]> {
    const components: ComponentDoc[] = [];
    const componentFiles = this.findFiles(this.projectPath, /\.(tsx|jsx|vue)$/);

    for (const filePath of componentFiles) {
      const content = readFileSync(filePath, 'utf-8');
      const componentDoc = this.parseComponent(content, filePath);
      if (componentDoc) {
        components.push(componentDoc);
      }
    }

    return components;
  }

  /**
   * Parse a component file and extract documentation
   */
  private parseComponent(content: string, filePath: string): ComponentDoc | null {
    // Extract component name from filename or export
    const fileName = path.basename(filePath, path.extname(filePath));
    
    // Try to find component definition
    const componentMatch = content.match(/(?:export\s+(?:default\s+)?)?(?:function|const)\s+([A-Z]\w+)/);
    const componentName = componentMatch ? componentMatch[1] : fileName;

    // Extract JSDoc description
    const jsdocMatch = content.match(/\/\*\*\s*\n([^*]|\*(?!\/))*\*\//);
    const description = jsdocMatch
      ? jsdocMatch[0]
          .replace(/\/\*\*|\*\//g, '')
          .replace(/^\s*\*\s?/gm, '')
          .trim()
      : '';

    // Extract props from TypeScript interface
    const props = this.extractProps(content);

    // Extract usage examples from comments
    const examples = this.extractExamples(content);

    if (!componentName || componentName.toLowerCase() === 'index') {
      return null;
    }

    return {
      name: componentName,
      filePath: path.relative(this.projectPath, filePath),
      description,
      props,
      examples,
    };
  }

  /**
   * Extract props from TypeScript interface or PropTypes
   */
  private extractProps(content: string): ComponentDoc['props'] {
    const props: ComponentDoc['props'] = [];

    // Try to find interface definition (e.g., interface MyComponentProps)
    const interfaceMatch = content.match(/interface\s+\w+Props\s*\{([^}]+)\}/s);
    if (interfaceMatch) {
      const propsBlock = interfaceMatch[1];
      const propLines = propsBlock.split('\n').filter(line => line.trim());

      for (const line of propLines) {
        // Match: propName?: type; or propName: type;
        const propMatch = line.match(/^\s*(\w+)(\?)?:\s*([^;]+);?\s*(?:\/\/\s*(.+))?$/);
        if (propMatch) {
          const [, name, optional, type, description] = propMatch;
          props.push({
            name,
            type: type.trim(),
            required: !optional,
            description: description?.trim(),
          });
        }
      }
    }

    // Try to find type definition (e.g., type MyComponentProps = {...})
    const typeMatch = content.match(/type\s+\w+Props\s*=\s*\{([^}]+)\}/s);
    if (typeMatch && props.length === 0) {
      const propsBlock = typeMatch[1];
      const propLines = propsBlock.split('\n').filter(line => line.trim());

      for (const line of propLines) {
        const propMatch = line.match(/^\s*(\w+)(\?)?:\s*([^;]+);?\s*(?:\/\/\s*(.+))?$/);
        if (propMatch) {
          const [, name, optional, type, description] = propMatch;
          props.push({
            name,
            type: type.trim(),
            required: !optional,
            description: description?.trim(),
          });
        }
      }
    }

    return props;
  }

  /**
   * Extract usage examples from @example JSDoc tags
   */
  private extractExamples(content: string): string[] {
    const examples: string[] = [];
    const exampleMatches = content.matchAll(/@example\s*\n([^@]*?)(?=@|\*\/)/gs);

    for (const match of exampleMatches) {
      const example = match[1].replace(/^\s*\*\s?/gm, '').trim();
      if (example) {
        examples.push(example);
      }
    }

    return examples;
  }

  /**
   * Extract API endpoint documentation from route handlers
   */
  private async extractAPIEndpoints(): Promise<APIEndpointDoc[]> {
    const endpoints: APIEndpointDoc[] = [];
    const routeFiles = this.findFiles(this.projectPath, /\.(ts|js)$/, ['routes', 'api', 'controllers']);

    for (const filePath of routeFiles) {
      const content = readFileSync(filePath, 'utf-8');
      const fileEndpoints = this.parseAPIEndpoints(content, filePath);
      endpoints.push(...fileEndpoints);
    }

    return endpoints;
  }

  /**
   * Parse route handlers from Express/Hono/Fastify/Next.js API routes
   */
  private parseAPIEndpoints(content: string, filePath: string): APIEndpointDoc[] {
    const endpoints: APIEndpointDoc[] = [];

    // Match Express/Hono style: router.get('/path', handler)
    const routeMatches = content.matchAll(/(?:router|app)\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]/g);
    
    for (const match of routeMatches) {
      const [, method, pathStr] = match;
      
      // Try to find JSDoc before this route
      const beforeRoute = content.substring(0, match.index);
      const jsdocMatch = beforeRoute.match(/\/\*\*\s*\n([^*]|\*(?!\/))*\*\/\s*$/);
      const description = jsdocMatch
        ? jsdocMatch[0]
            .replace(/\/\*\*|\*\//g, '')
            .replace(/^\s*\*\s?/gm, '')
            .trim()
        : '';

      endpoints.push({
        method: method.toUpperCase(),
        path: pathStr,
        handler: path.relative(this.projectPath, filePath),
        description,
        parameters: this.extractRouteParameters(pathStr, content, match.index || 0),
        responses: [],
      });
    }

    // Match Next.js API routes: export async function GET(request: Request)
    const nextMatches = content.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g);
    
    for (const match of nextMatches) {
      const [, method] = match;
      const routePath = this.inferNextJSRoutePath(filePath);

      const beforeRoute = content.substring(0, match.index);
      const jsdocMatch = beforeRoute.match(/\/\*\*\s*\n([^*]|\*(?!\/))*\*\/\s*$/);
      const description = jsdocMatch
        ? jsdocMatch[0]
            .replace(/\/\*\*|\*\//g, '')
            .replace(/^\s*\*\s?/gm, '')
            .trim()
        : '';

      endpoints.push({
        method,
        path: routePath,
        handler: path.relative(this.projectPath, filePath),
        description,
        parameters: [],
        responses: [],
      });
    }

    return endpoints;
  }

  /**
   * Infer Next.js API route path from file path
   */
  private inferNextJSRoutePath(filePath: string): string {
    // Convert: app/api/users/[id]/route.ts → /api/users/:id
    const apiMatch = filePath.match(/\/api\/(.+?)\/route\.(ts|js)$/);
    if (apiMatch) {
      return '/api/' + apiMatch[1].replace(/\[(\w+)\]/g, ':$1');
    }
    
    // Convert: pages/api/users/[id].ts → /api/users/:id
    const pagesMatch = filePath.match(/\/pages\/api\/(.+?)\.(ts|js)$/);
    if (pagesMatch) {
      const pathPart = pagesMatch[1].replace(/\[(\w+)\]/g, ':$1');
      return '/api/' + pathPart;
    }

    return '/unknown';
  }

  /**
   * Extract route parameters from path and handler code
   */
  private extractRouteParameters(
    pathStr: string,
    content: string,
    routeIndex: number
  ): APIEndpointDoc['parameters'] {
    const parameters: APIEndpointDoc['parameters'] = [];

    // Extract path parameters (e.g., /users/:id)
    const pathParams = pathStr.matchAll(/:(\w+)/g);
    for (const match of pathParams) {
      parameters.push({
        name: match[1],
        type: 'string',
        location: 'path',
        required: true,
      });
    }

    return parameters;
  }

  /**
   * Extract database schema from Prisma/Mongoose/TypeORM
   */
  private async extractDatabaseSchema(): Promise<DatabaseSchemaDoc | undefined> {
    // Try Prisma schema
    const prismaSchema = path.join(this.projectPath, 'prisma', 'schema.prisma');
    if (existsSync(prismaSchema)) {
      const content = readFileSync(prismaSchema, 'utf-8');
      return this.parsePrismaSchema(content);
    }

    return undefined;
  }

  /**
   * Parse Prisma schema file
   */
  private parsePrismaSchema(content: string): DatabaseSchemaDoc {
    const models: DatabaseSchemaDoc['models'] = [];
    const modelMatches = content.matchAll(/model\s+(\w+)\s*\{([^}]+)\}/gs);

    for (const match of modelMatches) {
      const [, modelName, fieldsBlock] = match;
      const fields: DatabaseSchemaDoc['models'][0]['fields'] = [];
      const relations: DatabaseSchemaDoc['models'][0]['relations'] = [];

      const fieldLines = fieldsBlock.split('\n').filter(line => line.trim() && !line.trim().startsWith('//'));

      for (const line of fieldLines) {
        // Match: fieldName Type @attributes
        const fieldMatch = line.match(/^\s*(\w+)\s+(\w+)(\[\])?\s*(.*)?$/);
        if (fieldMatch) {
          const [, name, type, isArray, attributes] = fieldMatch;
          const isOptional = attributes?.includes('?') || false;
          const isUnique = attributes?.includes('@unique') || false;
          const defaultMatch = attributes?.match(/@default\(([^)]+)\)/);
          const relationMatch = attributes?.match(/@relation/);

          fields.push({
            name,
            type: isArray ? `${type}[]` : type,
            required: !isOptional,
            unique: isUnique,
            default: defaultMatch ? defaultMatch[1] : undefined,
            relation: relationMatch ? type : undefined,
          });

          // Track relations
          if (relationMatch) {
            relations.push({
              field: name,
              relatedModel: type,
              type: isArray ? 'one-to-many' : 'one-to-one',
            });
          }
        }
      }

      models.push({
        name: modelName,
        fields,
        relations,
      });
    }

    return { models };
  }

  /**
   * Extract environment variables from .env.example
   */
  private async extractEnvVars(): Promise<EnvVarDoc[]> {
    const envVars: EnvVarDoc[] = [];
    const envExample = path.join(this.projectPath, '.env.example');

    if (!existsSync(envExample)) {
      return envVars;
    }

    const content = readFileSync(envExample, 'utf-8');
    const lines = content.split('\n');

    let currentComment = '';

    for (const line of lines) {
      const trimmed = line.trim();

      // Collect comments
      if (trimmed.startsWith('#')) {
        currentComment += trimmed.substring(1).trim() + ' ';
        continue;
      }

      // Parse env var
      const varMatch = trimmed.match(/^(\w+)=(.*)$/);
      if (varMatch) {
        const [, name, value] = varMatch;
        envVars.push({
          name,
          description: currentComment.trim() || `Environment variable: ${name}`,
          required: !value || value.startsWith('<'),
          example: value && !value.startsWith('<') ? value : undefined,
        });
        currentComment = '';
      }
    }

    return envVars;
  }

  /**
   * Extract function/class documentation from JSDoc
   */
  private async extractFunctionDocs(): Promise<FunctionDoc[]> {
    const functions: FunctionDoc[] = [];
    const codeFiles = this.findFiles(this.projectPath, /\.(ts|js)$/, ['src', 'lib', 'utils']);

    for (const filePath of codeFiles) {
      const content = readFileSync(filePath, 'utf-8');
      const fileFunctions = this.parseFunctionDocs(content, filePath);
      functions.push(...fileFunctions);
    }

    return functions;
  }

  /**
   * Parse function documentation from JSDoc comments
   */
  private parseFunctionDocs(content: string, filePath: string): FunctionDoc[] {
    const functions: FunctionDoc[] = [];

    // Match JSDoc + function declaration
    const functionMatches = content.matchAll(
      /\/\*\*\s*\n([^*]|\*(?!\/))*\*\/\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/gs
    );

    for (const match of functionMatches) {
      const [fullMatch, , funcName, params] = match;
      
      // Extract JSDoc content
      const jsdocMatch = fullMatch.match(/\/\*\*\s*\n([^*]|\*(?!\/))*\*\//);
      if (!jsdocMatch) continue;

      const jsdoc = jsdocMatch[0];
      const description = this.extractJSDocDescription(jsdoc);
      const parameters = this.extractJSDocParams(jsdoc);
      const returns = this.extractJSDocReturns(jsdoc);

      functions.push({
        name: funcName,
        signature: `function ${funcName}(${params})`,
        description,
        parameters,
        returns,
        filePath: path.relative(this.projectPath, filePath),
      });
    }

    return functions;
  }

  /**
   * Extract description from JSDoc
   */
  private extractJSDocDescription(jsdoc: string): string {
    const lines = jsdoc
      .replace(/\/\*\*|\*\//g, '')
      .replace(/^\s*\*\s?/gm, '')
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('@'));

    return lines.join(' ').trim();
  }

  /**
   * Extract @param tags from JSDoc
   */
  private extractJSDocParams(jsdoc: string): FunctionDoc['parameters'] {
    const params: FunctionDoc['parameters'] = [];
    const paramMatches = jsdoc.matchAll(/@param\s+\{([^}]+)\}\s+(\w+)\s*-?\s*(.+)?/g);

    for (const match of paramMatches) {
      const [, type, name, description] = match;
      params.push({
        name,
        type: type.trim(),
        description: description?.trim(),
      });
    }

    return params;
  }

  /**
   * Extract @returns tag from JSDoc
   */
  private extractJSDocReturns(jsdoc: string): FunctionDoc['returns'] {
    const returnMatch = jsdoc.match(/@returns?\s+\{([^}]+)\}\s*(.+)?/);
    if (returnMatch) {
      return {
        type: returnMatch[1].trim(),
        description: returnMatch[2]?.trim(),
      };
    }
    return undefined;
  }

  /**
   * Find files matching pattern in project
   */
  private findFiles(
    dir: string,
    pattern: RegExp,
    targetDirs?: string[],
    maxDepth: number = 10,
    currentDepth: number = 0
  ): string[] {
    if (currentDepth > maxDepth) return [];

    const files: string[] = [];
    const entries = readdirSync(dir);

    for (const entry of entries) {
      // Skip excluded directories
      if (this.excludeDirs.includes(entry)) {
        continue;
      }

      const fullPath = path.join(dir, entry);
      const stat = statSync(fullPath);

      if (stat.isDirectory()) {
        // If targetDirs specified, only search in those directories
        if (targetDirs && !targetDirs.some(target => fullPath.includes(target))) {
          continue;
        }
        files.push(...this.findFiles(fullPath, pattern, targetDirs, maxDepth, currentDepth + 1));
      } else if (stat.isFile() && pattern.test(entry)) {
        files.push(fullPath);
      }
    }

    return files;
  }

  /**
   * Save component documentation to KB
   */
  private async saveComponentDocs(components: ComponentDoc[]): Promise<void> {
    const uiUxDir = path.join(this.kbPath, 'ui-ux');
    if (!existsSync(uiUxDir)) {
      mkdirSync(uiUxDir, { recursive: true });
    }

    const markdown = this.generateComponentMarkdown(components);
    const filePath = path.join(uiUxDir, 'COMPONENT_LIBRARY.md');
    writeFileSync(filePath, markdown, 'utf-8');
  }

  /**
   * Generate markdown for component documentation
   */
  private generateComponentMarkdown(components: ComponentDoc[]): string {
    const lines: string[] = [];

    lines.push('# Component Library');
    lines.push('');
    lines.push('Auto-generated documentation of React/Vue components.');
    lines.push('');
    lines.push(`**Total Components:** ${components.length}`);
    lines.push(`**Generated:** ${new Date().toLocaleString()}`);
    lines.push('');

    for (const component of components) {
      lines.push(`## ${component.name}`);
      lines.push('');
      
      if (component.description) {
        lines.push(component.description);
        lines.push('');
      }

      lines.push(`**File:** \`${component.filePath}\``);
      lines.push('');

      if (component.props.length > 0) {
        lines.push('### Props');
        lines.push('');
        lines.push('| Prop | Type | Required | Description |');
        lines.push('|------|------|----------|-------------|');
        
        for (const prop of component.props) {
          const required = prop.required ? '✓' : '-';
          const description = prop.description || '-';
          lines.push(`| ${prop.name} | \`${prop.type}\` | ${required} | ${description} |`);
        }
        lines.push('');
      }

      if (component.examples.length > 0) {
        lines.push('### Examples');
        lines.push('');
        for (const example of component.examples) {
          lines.push('```tsx');
          lines.push(example);
          lines.push('```');
          lines.push('');
        }
      }

      lines.push('---');
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Save API endpoint documentation to KB
   */
  private async saveAPIEndpointDocs(endpoints: APIEndpointDoc[]): Promise<void> {
    const dataDir = path.join(this.kbPath, 'data');
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }

    const markdown = this.generateAPIMarkdown(endpoints);
    const filePath = path.join(dataDir, 'API_REFERENCE.md');
    writeFileSync(filePath, markdown, 'utf-8');
  }

  /**
   * Generate markdown for API documentation
   */
  private generateAPIMarkdown(endpoints: APIEndpointDoc[]): string {
    const lines: string[] = [];

    lines.push('# API Reference');
    lines.push('');
    lines.push('Auto-generated API endpoint documentation.');
    lines.push('');
    lines.push(`**Total Endpoints:** ${endpoints.length}`);
    lines.push(`**Generated:** ${new Date().toLocaleString()}`);
    lines.push('');

    // Group by method
    const byMethod = endpoints.reduce((acc, endpoint) => {
      if (!acc[endpoint.method]) acc[endpoint.method] = [];
      acc[endpoint.method].push(endpoint);
      return acc;
    }, {} as Record<string, APIEndpointDoc[]>);

    for (const [method, methodEndpoints] of Object.entries(byMethod)) {
      lines.push(`## ${method} Endpoints`);
      lines.push('');

      for (const endpoint of methodEndpoints) {
        lines.push(`### ${method} ${endpoint.path}`);
        lines.push('');

        if (endpoint.description) {
          lines.push(endpoint.description);
          lines.push('');
        }

        lines.push(`**Handler:** \`${endpoint.handler}\``);
        lines.push('');

        if (endpoint.parameters.length > 0) {
          lines.push('**Parameters:**');
          lines.push('');
          lines.push('| Name | Type | Location | Required | Description |');
          lines.push('|------|------|----------|----------|-------------|');
          
          for (const param of endpoint.parameters) {
            const required = param.required ? '✓' : '-';
            const description = param.description || '-';
            lines.push(`| ${param.name} | \`${param.type}\` | ${param.location} | ${required} | ${description} |`);
          }
          lines.push('');
        }

        lines.push('---');
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  /**
   * Save database schema documentation to KB
   */
  private async saveDatabaseSchemaDocs(schema: DatabaseSchemaDoc): Promise<void> {
    const dataDir = path.join(this.kbPath, 'data');
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }

    const markdown = this.generateSchemaMarkdown(schema);
    const filePath = path.join(dataDir, 'DATABASE_SCHEMA.md');
    writeFileSync(filePath, markdown, 'utf-8');
  }

  /**
   * Generate markdown for database schema
   */
  private generateSchemaMarkdown(schema: DatabaseSchemaDoc): string {
    const lines: string[] = [];

    lines.push('# Database Schema');
    lines.push('');
    lines.push('Auto-generated database schema documentation.');
    lines.push('');
    lines.push(`**Total Models:** ${schema.models.length}`);
    lines.push(`**Generated:** ${new Date().toLocaleString()}`);
    lines.push('');

    for (const model of schema.models) {
      lines.push(`## ${model.name}`);
      lines.push('');

      lines.push('### Fields');
      lines.push('');
      lines.push('| Field | Type | Required | Unique | Default | Relation |');
      lines.push('|-------|------|----------|--------|---------|----------|');

      for (const field of model.fields) {
        const required = field.required ? '✓' : '-';
        const unique = field.unique ? '✓' : '-';
        const defaultVal = field.default || '-';
        const relation = field.relation || '-';
        lines.push(`| ${field.name} | \`${field.type}\` | ${required} | ${unique} | ${defaultVal} | ${relation} |`);
      }
      lines.push('');

      if (model.relations.length > 0) {
        lines.push('### Relations');
        lines.push('');
        lines.push('| Field | Related Model | Type |');
        lines.push('|-------|---------------|------|');
        
        for (const relation of model.relations) {
          lines.push(`| ${relation.field} | ${relation.relatedModel} | ${relation.type} |`);
        }
        lines.push('');
      }

      lines.push('---');
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Save environment variable documentation to KB
   */
  private async saveEnvVarDocs(envVars: EnvVarDoc[]): Promise<void> {
    const requirementsDir = path.join(this.kbPath, 'requirements');
    if (!existsSync(requirementsDir)) {
      mkdirSync(requirementsDir, { recursive: true });
    }

    const markdown = this.generateEnvVarsMarkdown(envVars);
    const filePath = path.join(requirementsDir, 'ENVIRONMENT_VARIABLES.md');
    writeFileSync(filePath, markdown, 'utf-8');
  }

  /**
   * Generate markdown for environment variables
   */
  private generateEnvVarsMarkdown(envVars: EnvVarDoc[]): string {
    const lines: string[] = [];

    lines.push('# Environment Variables');
    lines.push('');
    lines.push('Auto-generated environment variable documentation from `.env.example`.');
    lines.push('');
    lines.push(`**Total Variables:** ${envVars.length}`);
    lines.push(`**Generated:** ${new Date().toLocaleString()}`);
    lines.push('');

    // Split into required and optional
    const required = envVars.filter(v => v.required);
    const optional = envVars.filter(v => !v.required);

    if (required.length > 0) {
      lines.push('## Required Variables');
      lines.push('');
      lines.push('| Variable | Description | Example |');
      lines.push('|----------|-------------|---------|');

      for (const envVar of required) {
        const example = envVar.example || '-';
        lines.push(`| \`${envVar.name}\` | ${envVar.description} | ${example} |`);
      }
      lines.push('');
    }

    if (optional.length > 0) {
      lines.push('## Optional Variables');
      lines.push('');
      lines.push('| Variable | Description | Default |');
      lines.push('|----------|-------------|---------|');

      for (const envVar of optional) {
        const defaultVal = envVar.example || '-';
        lines.push(`| \`${envVar.name}\` | ${envVar.description} | ${defaultVal} |`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * Save function documentation to KB
   */
  private async saveFunctionDocs(functions: FunctionDoc[]): Promise<void> {
    const dataDir = path.join(this.kbPath, 'data');
    if (!existsSync(dataDir)) {
      mkdirSync(dataDir, { recursive: true });
    }

    const markdown = this.generateFunctionMarkdown(functions);
    const filePath = path.join(dataDir, 'API_FUNCTIONS.md');
    writeFileSync(filePath, markdown, 'utf-8');
  }

  /**
   * Generate markdown for function documentation
   */
  private generateFunctionMarkdown(functions: FunctionDoc[]): string {
    const lines: string[] = [];

    lines.push('# API Functions');
    lines.push('');
    lines.push('Auto-generated function/method documentation from JSDoc.');
    lines.push('');
    lines.push(`**Total Functions:** ${functions.length}`);
    lines.push(`**Generated:** ${new Date().toLocaleString()}`);
    lines.push('');

    for (const func of functions) {
      lines.push(`## ${func.name}`);
      lines.push('');

      if (func.description) {
        lines.push(func.description);
        lines.push('');
      }

      lines.push('**Signature:**');
      lines.push('');
      lines.push('```typescript');
      lines.push(func.signature);
      lines.push('```');
      lines.push('');

      lines.push(`**File:** \`${func.filePath}\``);
      lines.push('');

      if (func.parameters.length > 0) {
        lines.push('**Parameters:**');
        lines.push('');
        lines.push('| Name | Type | Description |');
        lines.push('|------|------|-------------|');
        
        for (const param of func.parameters) {
          const description = param.description || '-';
          lines.push(`| ${param.name} | \`${param.type}\` | ${description} |`);
        }
        lines.push('');
      }

      if (func.returns) {
        lines.push('**Returns:**');
        lines.push('');
        lines.push(`\`${func.returns.type}\` - ${func.returns.description || ''}`);
        lines.push('');
      }

      lines.push('---');
      lines.push('');
    }

    return lines.join('\n');
  }
}

/**
 * Generate documentation for all code
 */
export async function autoGenerateDocumentation(projectPath: string): Promise<AutoDocumentationResult> {
  const documenter = new KBAutoDocumenter(projectPath);
  return await documenter.generateDocumentation();
}
