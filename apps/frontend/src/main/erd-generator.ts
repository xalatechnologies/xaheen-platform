/**
 * ERD Generator Service
 * Uses Claude AI to parse markdown ERD files and convert them to ERD canvas JSON format
 */

import path from 'path';
import { existsSync, readFileSync } from 'fs';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { app } from 'electron';

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import { detectRateLimit, createSDKRateLimitInfo, getProfileEnv } from './rate-limit-detector';
import { findPythonCommand, parsePythonCommand } from './python-detector';

const DEBUG = process.env.DEBUG === 'true' || process.env.NODE_ENV === 'development';

function debug(...args: unknown[]): void {
  if (DEBUG) {
    console.warn('[ERDGenerator]', ...args);
  }
}

interface ERDField {
  id: string;
  name: string;
  type: string;
  attributes: {
    isId: boolean;
    isUnique: boolean;
    isOptional: boolean;
    isArray: boolean;
    defaultValue?: string;
  };
}

interface ERDEntity {
  id: string;
  name: string;
  fields: ERDField[];
  color?: string;
}

interface ERDRelationship {
  id: string;
  name: string;
  sourceEntityId: string;
  targetEntityId: string;
  cardinality: 'one-to-one' | 'one-to-many' | 'many-to-many';
}

interface ERDCanvasState {
  version: number;
  entities: ERDEntity[];
  relationships: ERDRelationship[];
  layout: {
    nodes: Array<{ id: string; x: number; y: number }>;
    viewport: { x: number; y: number; zoom: number };
  };
}

const ENTITY_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'
];

/**
 * Service for generating ERD canvas from markdown files using Claude AI
 */
export class ERDGenerator extends EventEmitter {
  private pythonPath: string = findPythonCommand() || 'python';
  private autoBuildSourcePath: string = '';

  constructor() {
    super();
    debug('ERDGenerator initialized');
  }

  configure(pythonPath?: string, autoBuildSourcePath?: string): void {
    if (pythonPath) {
      this.pythonPath = pythonPath;
    }
    if (autoBuildSourcePath) {
      this.autoBuildSourcePath = autoBuildSourcePath;
    }
  }

  private getAutoBuildSourcePath(): string | null {
    if (this.autoBuildSourcePath && existsSync(this.autoBuildSourcePath)) {
      return this.autoBuildSourcePath;
    }

    const possiblePaths = [
      path.resolve(__dirname, '..', '..', '..', 'backend'),
      path.resolve(app.getAppPath(), '..', 'backend'),
      path.resolve(process.cwd(), 'apps', 'backend'),
      path.resolve(__dirname, '..', '..', '..', 'xaheen'),
      path.resolve(app.getAppPath(), '..', 'xaheen'),
      path.resolve(process.cwd(), 'xaheen')
    ];

    for (const p of possiblePaths) {
      if (existsSync(p) && existsSync(path.join(p, 'requirements.txt'))) {
        return p;
      }
    }
    return null;
  }

  private loadAutoBuildEnv(): Record<string, string> {
    const autoBuildSource = this.getAutoBuildSourcePath();
    if (!autoBuildSource) return {};

    const envPath = path.join(autoBuildSource, '.env');
    if (!existsSync(envPath)) return {};

    try {
      const envContent = readFileSync(envPath, 'utf-8');
      const envVars: Record<string, string> = {};

      for (const line of envContent.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const eqIndex = trimmed.indexOf('=');
        if (eqIndex > 0) {
          const key = trimmed.substring(0, eqIndex).trim();
          let value = trimmed.substring(eqIndex + 1).trim();

          if ((value.startsWith('"') && value.endsWith('"')) ||
              (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
          }

          envVars[key] = value;
        }
      }

      return envVars;
    } catch {
      return {};
    }
  }

  /**
   * Find markdown files that might contain ERD definitions
   */
  findERDSources(projectPath: string): string[] {
    const possiblePaths = [
      path.join(projectPath, 'docs', 'knowledge_base', 'data', 'ERD.md'),
      path.join(projectPath, 'docs', 'ERD.md'),
      path.join(projectPath, 'docs', 'database.md'),
      path.join(projectPath, 'docs', 'schema.md'),
      path.join(projectPath, 'README.md'),
      path.join(projectPath, 'SCHEMA.md'),
      path.join(projectPath, 'prisma', 'schema.prisma')
    ];

    return possiblePaths.filter(p => existsSync(p));
  }

  /**
   * Generate ERD canvas from markdown content using Claude AI
   */
  async generateFromMarkdown(
    markdownContent: string,
    projectContext?: string
  ): Promise<ERDCanvasState | null> {
    const autoBuildSource = this.getAutoBuildSourcePath();

    if (!autoBuildSource) {
      debug('Auto-claude source path not found');
      return null;
    }

    const prompt = this.createERDPrompt(markdownContent, projectContext);
    const script = this.createGenerationScript(prompt);

    debug('Generating ERD from markdown content:', markdownContent.substring(0, 200) + '...');

    const autoBuildEnv = this.loadAutoBuildEnv();
    const profileEnv = getProfileEnv();

    return new Promise((resolve) => {
      const [pythonCommand, pythonBaseArgs] = parsePythonCommand(this.pythonPath);
      const childProcess = spawn(pythonCommand, [...pythonBaseArgs, '-c', script], {
        cwd: autoBuildSource,
        env: {
          ...process.env,
          ...autoBuildEnv,
          ...profileEnv,
          PYTHONUNBUFFERED: '1',
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1'
        }
      });

      let output = '';
      let errorOutput = '';
      const timeout = setTimeout(() => {
        console.warn('[ERDGenerator] ERD generation timed out after 120s');
        childProcess.kill();
        resolve(null);
      }, 120000);

      childProcess.stdout?.on('data', (data: Buffer) => {
        output += data.toString();
      });

      childProcess.stderr?.on('data', (data: Buffer) => {
        errorOutput += data.toString();
      });

      childProcess.on('exit', (code: number | null) => {
        clearTimeout(timeout);

        if (code === 0 && output.trim()) {
          try {
            const result = this.parseAndEnhanceResult(output.trim());
            debug('Generated ERD with', result.entities.length, 'entities');
            resolve(result);
          } catch (parseError) {
            console.warn('[ERDGenerator] Failed to parse result:', parseError);
            resolve(null);
          }
        } else {
          const combinedOutput = `${output}\n${errorOutput}`;
          const rateLimitDetection = detectRateLimit(combinedOutput);
          if (rateLimitDetection.isRateLimited) {
            console.warn('[ERDGenerator] Rate limit detected');
            const rateLimitInfo = createSDKRateLimitInfo('other', rateLimitDetection);
            this.emit('sdk-rate-limit', rateLimitInfo);
          }

          console.warn('[ERDGenerator] ERD generation failed', {
            code,
            errorOutput: errorOutput.substring(0, 500),
            output: output.substring(0, 200)
          });
          resolve(null);
        }
      });

      childProcess.on('error', (err) => {
        clearTimeout(timeout);
        console.warn('[ERDGenerator] Process error:', err.message);
        resolve(null);
      });
    });
  }

  /**
   * Generate ERD from a file path
   */
  async generateFromFile(filePath: string, projectContext?: string): Promise<ERDCanvasState | null> {
    if (!existsSync(filePath)) {
      debug('File not found:', filePath);
      return null;
    }

    try {
      const content = readFileSync(filePath, 'utf-8');
      return this.generateFromMarkdown(content, projectContext);
    } catch (err) {
      console.warn('[ERDGenerator] Failed to read file:', err);
      return null;
    }
  }

  private createERDPrompt(markdownContent: string, projectContext?: string): string {
    const contextSection = projectContext
      ? `Project context: ${projectContext}\n\n`
      : '';

    return `${contextSection}Analyze the following document and extract all database entities, fields, and relationships. Output a JSON object representing the ERD.

Document content:
${markdownContent}

Output a valid JSON object with this exact structure:
{
  "entities": [
    {
      "name": "EntityName",
      "fields": [
        {
          "name": "fieldName",
          "type": "String|Int|BigInt|Float|Decimal|Boolean|DateTime|Json|Bytes",
          "isId": true/false,
          "isUnique": true/false,
          "isOptional": true/false,
          "isArray": true/false,
          "defaultValue": "optional default"
        }
      ]
    }
  ],
  "relationships": [
    {
      "name": "relationshipName",
      "sourceEntity": "EntityName",
      "targetEntity": "OtherEntityName",
      "cardinality": "one-to-one|one-to-many|many-to-many"
    }
  ]
}

Rules:
- Extract ALL entities/tables/models mentioned in the document
- Infer field types from context (e.g., "email" -> String, "age" -> Int, "createdAt" -> DateTime)
- Every entity should have at least an "id" field marked as isId: true
- Identify relationships from foreign keys, references, or textual descriptions
- Use PascalCase for entity names and camelCase for field names
- Output ONLY the JSON object, no explanation or markdown code blocks`;
  }

  private createGenerationScript(prompt: string): string {
    const escapedPrompt = JSON.stringify(prompt);

    return `
import asyncio
import sys
import json

async def generate_erd():
    try:
        from claude_agent_sdk import ClaudeAgentOptions, ClaudeSDKClient

        prompt = ${escapedPrompt}

        client = ClaudeSDKClient(
            options=ClaudeAgentOptions(
                model="claude-sonnet-4-20250514",
                system_prompt="You are an expert database architect. You analyze documents and extract database schema information. Output ONLY valid JSON with no markdown formatting, no code blocks, no explanation.",
                max_turns=1,
            )
        )

        async with client:
            await client.query(prompt)

            response_text = ""
            async for msg in client.receive_response():
                msg_type = type(msg).__name__
                if msg_type == "AssistantMessage" and hasattr(msg, "content"):
                    for block in msg.content:
                        block_type = type(block).__name__
                        if block_type == "TextBlock" and hasattr(block, "text"):
                            response_text += block.text

            if response_text:
                # Clean up - remove markdown code blocks if present
                text = response_text.strip()
                if text.startswith('\`\`\`json'):
                    text = text[7:]
                if text.startswith('\`\`\`'):
                    text = text[3:]
                if text.endswith('\`\`\`'):
                    text = text[:-3]
                text = text.strip()
                
                # Validate it's valid JSON
                parsed = json.loads(text)
                print(json.dumps(parsed))
                sys.exit(0)

        sys.exit(1)

    except ImportError as e:
        print(f"Import error: {e}", file=sys.stderr)
        sys.exit(1)
    except json.JSONDecodeError as e:
        print(f"JSON parse error: {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)

asyncio.run(generate_erd())
`;
  }

  private parseAndEnhanceResult(jsonOutput: string): ERDCanvasState {
    const parsed = JSON.parse(jsonOutput) as {
      entities?: Array<{
        name: string;
        fields?: Array<{
          name: string;
          type?: string;
          isId?: boolean;
          isUnique?: boolean;
          isOptional?: boolean;
          isArray?: boolean;
          defaultValue?: string;
        }>;
      }>;
      relationships?: Array<{
        name: string;
        sourceEntity: string;
        targetEntity: string;
        cardinality?: string;
      }>;
    };

    const entities: ERDEntity[] = (parsed.entities || []).map(
      (entity, index: number) => {
        const entityId = uuidv4();
        const fields: ERDField[] = (entity.fields || []).map(
          (field) => ({
            id: uuidv4(),
            name: field.name,
            type: field.type || 'String',
            attributes: {
              isId: field.isId || false,
              isUnique: field.isUnique || field.isId || false,
              isOptional: field.isOptional || false,
              isArray: field.isArray || false,
              defaultValue: field.defaultValue
            }
          })
        );

        // Ensure entity has an ID field
        const hasId = fields.some(f => f.attributes.isId);
        if (!hasId && fields.length > 0) {
          fields.unshift({
            id: uuidv4(),
            name: 'id',
            type: 'String',
            attributes: {
              isId: true,
              isUnique: true,
              isOptional: false,
              isArray: false,
              defaultValue: 'cuid()'
            }
          });
        }

        return {
          id: entityId,
          name: entity.name,
          fields,
          color: ENTITY_COLORS[index % ENTITY_COLORS.length]
        };
      }
    );

    // Create entity name to ID map
    const entityNameToId = new Map<string, string>();
    entities.forEach(e => entityNameToId.set(e.name, e.id));

    const relationships: ERDRelationship[] = (parsed.relationships || [])
      .filter((rel) => {
        const sourceId = entityNameToId.get(rel.sourceEntity);
        const targetId = entityNameToId.get(rel.targetEntity);
        return sourceId && targetId;
      })
      .map((rel) => ({
        id: uuidv4(),
        name: rel.name,
        sourceEntityId: entityNameToId.get(rel.sourceEntity)!,
        targetEntityId: entityNameToId.get(rel.targetEntity)!,
        cardinality: (rel.cardinality as 'one-to-one' | 'one-to-many' | 'many-to-many') || 'one-to-many'
      }));

    // Generate layout - arrange entities in a grid
    const nodeLayout = entities.map((entity, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      return {
        id: entity.id,
        x: 100 + col * 350,
        y: 100 + row * 300
      };
    });

    return {
      version: 1,
      entities,
      relationships,
      layout: {
        nodes: nodeLayout,
        viewport: { x: 0, y: 0, zoom: 1 }
      }
    };
  }
}

export const erdGenerator = new ERDGenerator();
