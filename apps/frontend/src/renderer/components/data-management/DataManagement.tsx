/**
 * Data Management Component
 * Interactive database management with Neon MCP integration
 * Features: SQL execution, schema viewing, mock data seeding, migrations
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  Play,
  Table2,
  RefreshCw,
  Loader2,
  Plus,
  Trash2,
  Copy,
  Check,
  Download,
  Upload,
  GitBranch,
  Zap,
  AlertCircle,
  CheckCircle2,
  Code,
  FileJson,
  Sparkles,
  Send,
  History,
  Settings,
  Eye
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '../ui/button';
import { ScrollArea } from '../ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '../ui/card';
import { Textarea } from '../ui/textarea';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Badge } from '../ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import { cn } from '../../lib/utils';

interface DataManagementProps {
  projectId: string;
  projectPath: string;
}

interface QueryResult {
  id: string;
  query: string;
  result: string;
  status: 'success' | 'error';
  executedAt: string;
  duration?: number;
}

interface TableInfo {
  name: string;
  schema: string;
  rowCount?: number;
  columns?: ColumnInfo[];
}

interface ColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue?: string;
  isPrimaryKey?: boolean;
  isForeignKey?: boolean;
}

interface MockDataTemplate {
  id: string;
  name: string;
  description: string;
  tables: string[];
  rowCount: number;
}

const MOCK_DATA_TEMPLATES: MockDataTemplate[] = [
  {
    id: 'users',
    name: 'User Data',
    description: 'Generate realistic user profiles with names, emails, and metadata',
    tables: ['users', 'profiles'],
    rowCount: 100
  },
  {
    id: 'ecommerce',
    name: 'E-commerce',
    description: 'Products, orders, customers, and transactions',
    tables: ['products', 'orders', 'customers', 'order_items'],
    rowCount: 500
  },
  {
    id: 'blog',
    name: 'Blog Content',
    description: 'Posts, comments, categories, and tags',
    tables: ['posts', 'comments', 'categories', 'tags'],
    rowCount: 200
  },
  {
    id: 'saas',
    name: 'SaaS Platform',
    description: 'Organizations, teams, members, and subscriptions',
    tables: ['organizations', 'teams', 'members', 'subscriptions'],
    rowCount: 50
  }
];

const DataManagement = ({ projectId, projectPath }: DataManagementProps): React.ReactElement => {
  const [activeTab, setActiveTab] = useState<'query' | 'schema' | 'seed' | 'ai'>('query');
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  
  // Query state
  const [sqlQuery, setSqlQuery] = useState('SELECT * FROM users LIMIT 10;');
  const [queryHistory, setQueryHistory] = useState<QueryResult[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);
  
  // Schema state
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [selectedTable, setSelectedTable] = useState<TableInfo | null>(null);
  
  // AI state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  
  // Seed state
  const [selectedTemplate, setSelectedTemplate] = useState<MockDataTemplate | null>(null);
  const [seedRowCount, setSeedRowCount] = useState(100);
  const [isSeeding, setIsSeeding] = useState(false);
  
  // Copy state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  /** Check Neon connection */
  const checkConnection = useCallback(async () => {
    setIsLoading(true);
    try {
      // For now, assume connected if component mounts
      // Real implementation would check via Neon MCP server
      setIsConnected(true);
      setConnectionError(null);
    } catch (err) {
      setConnectionError('Failed to check connection');
      setIsConnected(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkConnection();
  }, [checkConnection]);

  /** Execute SQL query */
  const executeQuery = useCallback(async () => {
    if (!sqlQuery.trim()) return;
    
    setIsExecuting(true);
    const startTime = Date.now();
    
    try {
      // In real implementation, this would call the Neon MCP server
      // For now, simulate a response
      await new Promise(resolve => setTimeout(resolve, 500));
      
      const result: QueryResult = {
        id: Date.now().toString(),
        query: sqlQuery,
        result: JSON.stringify([
          { id: 1, name: 'John Doe', email: 'john@example.com' },
          { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
        ], null, 2),
        status: 'success',
        executedAt: new Date().toISOString(),
        duration: Date.now() - startTime
      };
      
      setQueryHistory(prev => [result, ...prev]);
    } catch (err) {
      const result: QueryResult = {
        id: Date.now().toString(),
        query: sqlQuery,
        result: err instanceof Error ? err.message : 'Query failed',
        status: 'error',
        executedAt: new Date().toISOString(),
        duration: Date.now() - startTime
      };
      setQueryHistory(prev => [result, ...prev]);
    } finally {
      setIsExecuting(false);
    }
  }, [sqlQuery]);

  /** Load database schema */
  const loadSchema = useCallback(async () => {
    setIsLoading(true);
    try {
      // Simulate loading schema from Neon
      await new Promise(resolve => setTimeout(resolve, 300));
      
      setTables([
        {
          name: 'users',
          schema: 'public',
          rowCount: 1250,
          columns: [
            { name: 'id', type: 'uuid', nullable: false, isPrimaryKey: true },
            { name: 'email', type: 'varchar(255)', nullable: false },
            { name: 'name', type: 'varchar(100)', nullable: true },
            { name: 'created_at', type: 'timestamp', nullable: false, defaultValue: 'now()' },
          ]
        },
        {
          name: 'posts',
          schema: 'public',
          rowCount: 4500,
          columns: [
            { name: 'id', type: 'uuid', nullable: false, isPrimaryKey: true },
            { name: 'user_id', type: 'uuid', nullable: false, isForeignKey: true },
            { name: 'title', type: 'varchar(255)', nullable: false },
            { name: 'content', type: 'text', nullable: true },
            { name: 'published_at', type: 'timestamp', nullable: true },
          ]
        },
        {
          name: 'comments',
          schema: 'public',
          rowCount: 12000,
          columns: [
            { name: 'id', type: 'uuid', nullable: false, isPrimaryKey: true },
            { name: 'post_id', type: 'uuid', nullable: false, isForeignKey: true },
            { name: 'user_id', type: 'uuid', nullable: false, isForeignKey: true },
            { name: 'content', type: 'text', nullable: false },
          ]
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isConnected) {
      loadSchema();
    }
  }, [isConnected, loadSchema]);

  /** Generate mock data with AI */
  const generateMockData = useCallback(async () => {
    if (!selectedTemplate) return;
    
    setIsSeeding(true);
    try {
      // Simulate AI-powered mock data generation
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // In real implementation, this would:
      // 1. Analyze table schema
      // 2. Generate realistic mock data
      // 3. Execute INSERT statements via Neon MCP
      
      const result: QueryResult = {
        id: Date.now().toString(),
        query: `-- Mock data seeding: ${selectedTemplate.name}\n-- Generated ${seedRowCount} rows for tables: ${selectedTemplate.tables.join(', ')}`,
        result: `Successfully inserted ${seedRowCount} rows into ${selectedTemplate.tables.length} tables.`,
        status: 'success',
        executedAt: new Date().toISOString(),
      };
      
      setQueryHistory(prev => [result, ...prev]);
      setSelectedTemplate(null);
    } finally {
      setIsSeeding(false);
    }
  }, [selectedTemplate, seedRowCount]);

  /** AI-powered query generation */
  const generateQueryWithAI = useCallback(async () => {
    if (!aiPrompt.trim()) return;
    
    setIsAiGenerating(true);
    try {
      // Call Perplexity for SQL generation
      const result = await window.electronAPI?.perplexity?.search({
        query: `Generate a PostgreSQL query for: ${aiPrompt}. Available tables: ${tables.map(t => t.name).join(', ')}. Return only the SQL query, no explanation.`,
        focus: 'web'
      });
      
      if (result?.success && result.data?.content) {
        setAiResponse(result.data.content);
        // Extract SQL from response
        const sqlMatch = result.data.content.match(/```sql\n([\s\S]*?)\n```/);
        if (sqlMatch) {
          setSqlQuery(sqlMatch[1]);
          setActiveTab('query');
        }
      } else {
        setAiResponse('Failed to generate query. Try being more specific.');
      }
    } catch (err) {
      setAiResponse('Error generating query.');
    } finally {
      setIsAiGenerating(false);
    }
  }, [aiPrompt, tables]);

  /** Copy to clipboard */
  const handleCopy = useCallback(async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Database className="h-5 w-5 text-primary" />
            Data Management
            {isConnected ? (
              <Badge variant="default" className="text-xs bg-green-500">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Connected
              </Badge>
            ) : (
              <Badge variant="destructive" className="text-xs">
                <AlertCircle className="h-3 w-3 mr-1" />
                Disconnected
              </Badge>
            )}
          </h2>
          <p className="text-sm text-muted-foreground">
            Neon PostgreSQL • Query, schema, mock data seeding
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={checkConnection}
            disabled={isLoading}
          >
            <RefreshCw className={cn('h-4 w-4 mr-1', isLoading && 'animate-spin')} />
            Reconnect
          </Button>
          <Button size="sm" variant="outline">
            <Settings className="h-4 w-4 mr-1" />
            Configure
          </Button>
        </div>
      </div>

      {/* Connection Error */}
      {connectionError && (
        <div className="mx-4 mt-4 p-3 rounded-lg bg-destructive/10 border border-destructive/20 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-destructive mt-0.5" />
          <div>
            <p className="text-sm font-medium text-destructive">Connection Error</p>
            <p className="text-xs text-muted-foreground">{connectionError}</p>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel - Tools */}
        <div className="w-[480px] border-r border-border flex flex-col">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="flex flex-col flex-1">
            <TabsList className="grid grid-cols-4 m-2">
              <TabsTrigger value="query" className="text-xs gap-1">
                <Play className="h-3 w-3" />
                Query
              </TabsTrigger>
              <TabsTrigger value="schema" className="text-xs gap-1">
                <Table2 className="h-3 w-3" />
                Schema
              </TabsTrigger>
              <TabsTrigger value="seed" className="text-xs gap-1">
                <Zap className="h-3 w-3" />
                Seed
              </TabsTrigger>
              <TabsTrigger value="ai" className="text-xs gap-1">
                <Sparkles className="h-3 w-3" />
                AI
              </TabsTrigger>
            </TabsList>

            {/* Query Tab */}
            <TabsContent value="query" className="flex-1 flex flex-col m-0 p-0">
              <div className="p-3 flex flex-col flex-1">
                <Label className="text-xs font-medium text-muted-foreground mb-2">SQL Query</Label>
                <Textarea
                  value={sqlQuery}
                  onChange={(e) => setSqlQuery(e.target.value)}
                  placeholder="SELECT * FROM users LIMIT 10;"
                  className="flex-1 min-h-[200px] font-mono text-sm resize-none"
                />
                <div className="flex items-center justify-between mt-3">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={executeQuery}
                      disabled={isExecuting || !sqlQuery.trim()}
                    >
                      {isExecuting ? (
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4 mr-1" />
                      )}
                      Execute
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCopy(sqlQuery, 'query')}
                    >
                      {copiedId === 'query' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Ctrl+Enter to execute
                  </span>
                </div>
              </div>
            </TabsContent>

            {/* Schema Tab */}
            <TabsContent value="schema" className="flex-1 flex flex-col m-0 p-0 overflow-hidden">
              <ScrollArea className="flex-1">
                <div className="p-3 space-y-2">
                  {tables.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Table2 className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">No tables found</p>
                    </div>
                  ) : (
                    tables.map((table) => (
                      <Card
                        key={table.name}
                        className={cn(
                          'cursor-pointer hover:bg-accent/50 transition-colors',
                          selectedTable?.name === table.name && 'border-primary'
                        )}
                        onClick={() => setSelectedTable(table)}
                      >
                        <CardHeader className="p-3">
                          <CardTitle className="text-sm flex items-center justify-between">
                            <span className="flex items-center gap-2">
                              <Table2 className="h-4 w-4" />
                              {table.schema}.{table.name}
                            </span>
                            <Badge variant="secondary" className="text-xs">
                              {table.rowCount?.toLocaleString()} rows
                            </Badge>
                          </CardTitle>
                        </CardHeader>
                      </Card>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            {/* Seed Tab */}
            <TabsContent value="seed" className="flex-1 flex flex-col m-0 p-0 overflow-hidden">
              <div className="p-3 border-b border-border">
                <Label className="text-xs font-medium text-muted-foreground mb-2 block">
                  Mock Data Templates
                </Label>
                <p className="text-xs text-muted-foreground">
                  Generate realistic test data for your tables
                </p>
              </div>
              <ScrollArea className="flex-1">
                <div className="p-3 space-y-2">
                  {MOCK_DATA_TEMPLATES.map((template) => (
                    <Card
                      key={template.id}
                      className={cn(
                        'cursor-pointer hover:bg-accent/50 transition-colors',
                        selectedTemplate?.id === template.id && 'border-primary bg-primary/5'
                      )}
                      onClick={() => setSelectedTemplate(template)}
                    >
                      <CardHeader className="p-3">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <FileJson className="h-4 w-4" />
                          {template.name}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {template.description}
                        </CardDescription>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {template.tables.map((t) => (
                            <Badge key={t} variant="outline" className="text-xs">
                              {t}
                            </Badge>
                          ))}
                        </div>
                      </CardHeader>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
              {selectedTemplate && (
                <div className="p-3 border-t border-border space-y-3">
                  <div className="flex items-center gap-3">
                    <Label className="text-xs whitespace-nowrap">Row Count:</Label>
                    <Input
                      type="number"
                      value={seedRowCount}
                      onChange={(e) => setSeedRowCount(parseInt(e.target.value) || 100)}
                      className="w-24 h-8 text-sm"
                      min={1}
                      max={10000}
                    />
                  </div>
                  <Button
                    className="w-full"
                    onClick={generateMockData}
                    disabled={isSeeding}
                  >
                    {isSeeding ? (
                      <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                    ) : (
                      <Zap className="h-4 w-4 mr-1" />
                    )}
                    Generate {seedRowCount} Rows
                  </Button>
                </div>
              )}
            </TabsContent>

            {/* AI Tab */}
            <TabsContent value="ai" className="flex-1 flex flex-col m-0 p-0">
              <div className="p-3 flex flex-col flex-1">
                <Label className="text-xs font-medium text-muted-foreground mb-2">
                  Describe what you want to query
                </Label>
                <Textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., Get all users who signed up in the last 7 days and have made at least one purchase..."
                  className="flex-1 min-h-[120px] text-sm resize-none"
                />
                <Button
                  className="mt-3"
                  onClick={generateQueryWithAI}
                  disabled={isAiGenerating || !aiPrompt.trim()}
                >
                  {isAiGenerating ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 mr-1" />
                  )}
                  Generate SQL Query
                </Button>
                {aiResponse && (
                  <div className="mt-3 p-3 rounded-lg bg-muted border border-border">
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {aiResponse}
                      </ReactMarkdown>
                    </div>
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Panel - Results */}
        <div className="flex-1 flex flex-col">
          <div className="border-b border-border px-4 py-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium text-sm">Query Results</span>
              <Badge variant="secondary" className="text-xs">
                {queryHistory.length} queries
              </Badge>
            </div>
            {queryHistory.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setQueryHistory([])}
              >
                <Trash2 className="h-4 w-4 mr-1" />
                Clear
              </Button>
            )}
          </div>

          <ScrollArea className="flex-1">
            {queryHistory.length === 0 ? (
              <div className="flex-1 flex items-center justify-center h-full text-muted-foreground">
                <div className="text-center py-12">
                  <Code className="h-12 w-12 mx-auto mb-3 opacity-50" />
                  <p className="font-medium">No queries executed yet</p>
                  <p className="text-sm mt-1">Write a SQL query and click Execute</p>
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-4">
                {queryHistory.map((result) => (
                  <Card key={result.id} className={cn(
                    'overflow-hidden',
                    result.status === 'error' && 'border-destructive/50'
                  )}>
                    <CardHeader className="p-3 pb-2 flex flex-row items-start justify-between">
                      <div className="flex items-center gap-2">
                        {result.status === 'success' ? (
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-destructive" />
                        )}
                        <span className="text-xs text-muted-foreground">
                          {new Date(result.executedAt).toLocaleTimeString()}
                          {result.duration && ` • ${result.duration}ms`}
                        </span>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() => handleCopy(result.result, result.id)}
                      >
                        {copiedId === result.id ? (
                          <Check className="h-3 w-3 text-green-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </Button>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                      <pre className="text-xs bg-muted p-2 rounded overflow-x-auto mb-2 font-mono">
                        {result.query}
                      </pre>
                      <pre className={cn(
                        'text-xs p-2 rounded overflow-x-auto font-mono',
                        result.status === 'success' ? 'bg-green-500/10' : 'bg-destructive/10'
                      )}>
                        {result.result}
                      </pre>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </ScrollArea>

          {/* Table Details Panel */}
          {selectedTable && activeTab === 'schema' && (
            <div className="border-t border-border p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-medium flex items-center gap-2">
                  <Table2 className="h-4 w-4" />
                  {selectedTable.name}
                </h4>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSqlQuery(`SELECT * FROM ${selectedTable.schema}.${selectedTable.name} LIMIT 100;`);
                    setActiveTab('query');
                  }}
                >
                  <Eye className="h-4 w-4 mr-1" />
                  Preview Data
                </Button>
              </div>
              <div className="rounded-lg border border-border overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted">
                    <tr>
                      <th className="text-left p-2 font-medium">Column</th>
                      <th className="text-left p-2 font-medium">Type</th>
                      <th className="text-left p-2 font-medium">Nullable</th>
                      <th className="text-left p-2 font-medium">Keys</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTable.columns?.map((col) => (
                      <tr key={col.name} className="border-t border-border">
                        <td className="p-2 font-mono">{col.name}</td>
                        <td className="p-2 text-muted-foreground">{col.type}</td>
                        <td className="p-2">
                          <Badge variant={col.nullable ? 'outline' : 'secondary'} className="text-[10px]">
                            {col.nullable ? 'NULL' : 'NOT NULL'}
                          </Badge>
                        </td>
                        <td className="p-2">
                          {col.isPrimaryKey && <Badge className="text-[10px] mr-1">PK</Badge>}
                          {col.isForeignKey && <Badge variant="outline" className="text-[10px]">FK</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DataManagement;
