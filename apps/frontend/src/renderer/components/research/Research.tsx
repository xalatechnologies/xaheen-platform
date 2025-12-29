/**
 * Research Component
 * Interactive AI-powered research hub with project context
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Globe,
  BookOpen,
  Newspaper,
  Youtube,
  MessageSquare,
  PenTool,
  Send,
  Loader2,
  ExternalLink,
  AlertCircle,
  Settings,
  Sparkles,
  Copy,
  Check,
  TrendingUp,
  Users,
  Target,
  Lightbulb,
  BarChart3,
  Zap,
  FileText,
  Save,
  RefreshCw,
  Building2,
  Code2,
  Layers
} from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { ScrollArea } from '../ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '../ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '../ui/dialog';
import { Label } from '../ui/label';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

type SearchFocus = 'web' | 'academic' | 'news' | 'youtube' | 'reddit' | 'writing';
type ResearchDepth = 'quick' | 'standard' | 'deep';

interface Citation {
  url: string;
  title?: string;
  snippet?: string;
}

interface SearchResult {
  id: string;
  query: string;
  content: string;
  citations: Citation[];
  timestamp: Date;
  focus: SearchFocus;
  isResearch: boolean;
}

interface ResearchProps {
  projectId: string;
  projectPath: string;
}

const FOCUS_OPTIONS: { value: SearchFocus; label: string; icon: typeof Globe; description: string }[] = [
  { value: 'web', label: 'Web', icon: Globe, description: 'General web search' },
  { value: 'academic', label: 'Academic', icon: BookOpen, description: 'Research papers & publications' },
  { value: 'news', label: 'News', icon: Newspaper, description: 'Recent news & articles' },
  { value: 'youtube', label: 'YouTube', icon: Youtube, description: 'Video content' },
  { value: 'reddit', label: 'Reddit', icon: MessageSquare, description: 'Community discussions' },
  { value: 'writing', label: 'Writing', icon: PenTool, description: 'Writing assistance' }
];

/** Quick research categories for project insights */
interface QuickResearchCategory {
  id: string;
  label: string;
  icon: typeof Globe;
  color: string;
  promptTemplate: string;
  focus: SearchFocus;
}

const QUICK_RESEARCH_CATEGORIES: QuickResearchCategory[] = [
  {
    id: 'competitors',
    label: 'Competitors',
    icon: Building2,
    color: 'text-red-500',
    promptTemplate: 'Analyze top competitors in the {industry} space. Include their strengths, weaknesses, pricing models, and market positioning. Focus on: {context}',
    focus: 'web'
  },
  {
    id: 'market-trends',
    label: 'Market Trends',
    icon: TrendingUp,
    color: 'text-green-500',
    promptTemplate: 'What are the latest market trends and growth opportunities in {industry}? Include statistics, forecasts, and emerging technologies. Context: {context}',
    focus: 'news'
  },
  {
    id: 'target-audience',
    label: 'Target Audience',
    icon: Users,
    color: 'text-blue-500',
    promptTemplate: 'Research target audience demographics, behaviors, and pain points for {industry}. Include user personas and market segmentation. Focus on: {context}',
    focus: 'web'
  },
  {
    id: 'tech-stack',
    label: 'Tech Stack',
    icon: Code2,
    color: 'text-purple-500',
    promptTemplate: 'What are the best technology choices and architecture patterns for building {context}? Include pros/cons, scalability considerations, and industry standards.',
    focus: 'web'
  },
  {
    id: 'best-practices',
    label: 'Best Practices',
    icon: Lightbulb,
    color: 'text-yellow-500',
    promptTemplate: 'What are the industry best practices and design patterns for {context}? Include UX guidelines, security considerations, and performance optimizations.',
    focus: 'web'
  },
  {
    id: 'pricing-models',
    label: 'Pricing Models',
    icon: BarChart3,
    color: 'text-orange-500',
    promptTemplate: 'Research effective pricing strategies and monetization models for {industry}. Include freemium, subscription, and usage-based models. Context: {context}',
    focus: 'web'
  }
];

export function Research({ projectId, projectPath }: ResearchProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<SearchFocus>('web');
  const [depth, setDepth] = useState<ResearchDepth>('standard');
  const [isSearching, setIsSearching] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedResult, setSelectedResult] = useState<SearchResult | null>(null);
  const [apiKeyValid, setApiKeyValid] = useState<boolean | null>(null);
  const [apiKey, setApiKey] = useState('');
  
  // Project context state
  const [projectContext, setProjectContext] = useState('');
  const [industry, setIndustry] = useState('');
  const [activeTab, setActiveTab] = useState<'search' | 'quick'>('quick');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Check API key on mount
  useEffect(() => {
    checkApiKey();
  }, []);

  // Setup streaming listeners
  useEffect(() => {
    const unsubChunk = window.electronAPI.perplexity.onStreamChunk((chunk) => {
      if (chunk.delta) {
        setStreamingContent(prev => prev + chunk.delta);
      }
    });

    const unsubComplete = window.electronAPI.perplexity.onStreamComplete((chunk) => {
      setIsSearching(false);
      if (chunk.citations) {
        // Update the last result with citations
        setResults(prev => {
          if (prev.length === 0) return prev;
          const updated = [...prev];
          updated[0] = { ...updated[0], citations: chunk.citations || [] };
          return updated;
        });
      }
    });

    const unsubError = window.electronAPI.perplexity.onStreamError((err) => {
      setIsSearching(false);
      setError(err.error);
    });

    return () => {
      unsubChunk();
      unsubComplete();
      unsubError();
    };
  }, []);

  // Auto-scroll during streaming
  useEffect(() => {
    if (scrollRef.current && streamingContent) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [streamingContent]);

  const checkApiKey = useCallback(async (key?: string): Promise<void> => {
    try {
      const result = await window.electronAPI.perplexity.checkApiKey(key);
      if (result.success && result.data) {
        setApiKeyValid(result.data.valid);
        if (!result.data.valid && result.data.error) {
          setError(result.data.error);
        }
      }
    } catch (err) {
      setApiKeyValid(false);
    }
  }, []);

  const handleSearch = useCallback(async (): Promise<void> => {
    if (!query.trim() || isSearching) return;

    setIsSearching(true);
    setError(null);
    setStreamingContent('');

    try {
      const result = await window.electronAPI.perplexity.search({
        query: query.trim(),
        focus,
        returnCitations: true
      });

      if (result.success && result.data) {
        const newResult: SearchResult = {
          id: result.data.id,
          query: query.trim(),
          content: result.data.content,
          citations: result.data.citations,
          timestamp: new Date(),
          focus,
          isResearch: false
        };
        setResults(prev => [newResult, ...prev]);
        setSelectedResult(newResult);
        setQuery('');
      } else {
        setError(result.error || 'Search failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setIsSearching(false);
    }
  }, [query, focus, isSearching]);

  const handleResearch = useCallback(async (): Promise<void> => {
    if (!query.trim() || isSearching) return;

    setIsSearching(true);
    setError(null);
    setStreamingContent('');

    // Create placeholder result for streaming
    const placeholderId = crypto.randomUUID();
    const placeholderResult: SearchResult = {
      id: placeholderId,
      query: query.trim(),
      content: '',
      citations: [],
      timestamp: new Date(),
      focus,
      isResearch: true
    };
    setResults(prev => [placeholderResult, ...prev]);
    setSelectedResult(placeholderResult);

    try {
      const result = await window.electronAPI.perplexity.research({
        topic: query.trim(),
        depth,
        focus
      }, true);

      if (result.success && result.data) {
        // Update the placeholder with final content
        const data = result.data;
        setResults(prev => {
          const updated = prev.map(r =>
            r.id === placeholderId
              ? { ...r, id: data.id, content: data.content, citations: data.citations }
              : r
          );
          return updated;
        });
        setSelectedResult(prev =>
          prev?.id === placeholderId
            ? { ...prev, id: data.id, content: data.content, citations: data.citations }
            : prev
        );
        setQuery('');
      } else {
        setError(result.error || 'Research failed');
        setResults(prev => prev.filter(r => r.id !== placeholderId));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research failed');
      setResults(prev => prev.filter(r => r.id !== placeholderId));
    } finally {
      setStreamingContent('');
    }
  }, [query, depth, focus, isSearching]);

  const handleCopy = useCallback(async (content: string, id: string): Promise<void> => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  const handleSaveApiKey = useCallback(async (): Promise<void> => {
    if (apiKey.trim()) {
      await checkApiKey(apiKey.trim());
      setIsSettingsOpen(false);
    }
  }, [apiKey, checkApiKey]);

  /** Handle quick research category click */
  const handleQuickResearch = useCallback(async (category: QuickResearchCategory): Promise<void> => {
    if (isSearching) return;
    
    // Build the research prompt from template
    const prompt = category.promptTemplate
      .replace('{industry}', industry || 'software/technology')
      .replace('{context}', projectContext || 'a modern software application');
    
    setQuery(prompt);
    setFocus(category.focus);
    setDepth('deep');
    setIsSearching(true);
    setError(null);
    setStreamingContent('');

    // Create placeholder result for streaming
    const placeholderId = crypto.randomUUID();
    const placeholderResult: SearchResult = {
      id: placeholderId,
      query: `${category.label}: ${projectContext || industry || 'Project Research'}`,
      content: '',
      citations: [],
      timestamp: new Date(),
      focus: category.focus,
      isResearch: true
    };
    setResults(prev => [placeholderResult, ...prev]);
    setSelectedResult(placeholderResult);

    try {
      const result = await window.electronAPI.perplexity.research({
        topic: prompt,
        depth: 'deep',
        focus: category.focus
      }, true);

      if (result.success && result.data) {
        const data = result.data;
        setResults(prev => {
          const updated = prev.map(r =>
            r.id === placeholderId
              ? { ...r, id: data.id, content: data.content, citations: data.citations }
              : r
          );
          return updated;
        });
        setSelectedResult(prev =>
          prev?.id === placeholderId
            ? { ...prev, id: data.id, content: data.content, citations: data.citations }
            : prev
        );
      } else {
        setError(result.error || 'Research failed');
        setResults(prev => prev.filter(r => r.id !== placeholderId));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Research failed');
      setResults(prev => prev.filter(r => r.id !== placeholderId));
    } finally {
      setStreamingContent('');
      setIsSearching(false);
    }
  }, [industry, projectContext, isSearching]);

  /** Save research to Knowledge Base */
  const handleSaveToKB = useCallback(async (): Promise<void> => {
    if (!selectedResult || !projectPath) return;
    
    const filename = `research-${selectedResult.id.slice(0, 8)}.md`;
    const content = `# ${selectedResult.query}\n\n${selectedResult.content}\n\n## Sources\n\n${selectedResult.citations.map(c => `- [${c.title || c.url}](${c.url})`).join('\n')}`;
    
    try {
      await window.electronAPI.kb.writeFile(projectPath, `decisions/${filename}`, content);
      setCopiedId('saved');
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      setError('Failed to save to Knowledge Base');
    }
  }, [selectedResult, projectPath]);

  const displayContent = selectedResult?.content || streamingContent;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Research
          </h2>
          <p className="text-sm text-muted-foreground">
            AI-powered web search and deep research
          </p>
        </div>
        <div className="flex items-center gap-2">
          {apiKeyValid === false && (
            <Badge variant="destructive" className="gap-1">
              <AlertCircle className="h-3 w-3" />
              API Key Required
            </Badge>
          )}
          <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
            <DialogTrigger asChild>
              <Button size="icon" variant="ghost">
                <Settings className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Perplexity Settings</DialogTitle>
                <DialogDescription>
                  Configure your Perplexity API key for web search and research.
                </DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="api-key">API Key</Label>
                  <Input
                    id="api-key"
                    type="password"
                    placeholder="pplx-..."
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Get your API key from{' '}
                    <a
                      href="https://www.perplexity.ai/settings/api"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline"
                    >
                      perplexity.ai/settings/api
                    </a>
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsSettingsOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleSaveApiKey}>Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Search Panel */}
        <div className="w-[420px] border-r border-border flex flex-col">
          {/* Tabs for Quick Research vs Custom Search */}
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'search' | 'quick')} className="flex flex-col flex-1">
            <TabsList className="grid grid-cols-2 m-2">
              <TabsTrigger value="quick" className="text-xs">
                <Zap className="h-3 w-3 mr-1" />
                Quick Insights
              </TabsTrigger>
              <TabsTrigger value="search" className="text-xs">
                <Search className="h-3 w-3 mr-1" />
                Custom Search
              </TabsTrigger>
            </TabsList>

            {/* Quick Research Tab */}
            <TabsContent value="quick" className="flex-1 flex flex-col m-0">
              {/* Project Context */}
              <div className="p-3 space-y-3 border-b border-border bg-muted/30">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Industry / Domain</Label>
                  <Input
                    placeholder="e.g., SaaS, E-commerce, Healthcare..."
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Project Context</Label>
                  <Input
                    placeholder="e.g., Project management tool for remote teams..."
                    value={projectContext}
                    onChange={(e) => setProjectContext(e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
              </div>

              {/* Quick Research Cards */}
              <ScrollArea className="flex-1">
                <div className="p-3 grid grid-cols-2 gap-2">
                  {QUICK_RESEARCH_CATEGORIES.map((category) => (
                    <Card
                      key={category.id}
                      className={cn(
                        'cursor-pointer hover:bg-accent/50 hover:border-primary/50 transition-all',
                        isSearching && 'opacity-50 pointer-events-none'
                      )}
                      onClick={() => handleQuickResearch(category)}
                    >
                      <CardHeader className="p-3">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <category.icon className={cn('h-4 w-4', category.color)} />
                          {category.label}
                        </CardTitle>
                      </CardHeader>
                    </Card>
                  ))}
                </div>

                {/* Research History */}
                {results.length > 0 && (
                  <div className="p-3 pt-0">
                    <h4 className="text-xs font-medium text-muted-foreground mb-2">Recent Research</h4>
                    <div className="space-y-2">
                      {results.slice(0, 5).map((result) => (
                        <Card
                          key={result.id}
                          className={cn(
                            'cursor-pointer hover:bg-accent/50 transition-colors',
                            selectedResult?.id === result.id && 'bg-accent border-primary'
                          )}
                          onClick={() => setSelectedResult(result)}
                        >
                          <CardHeader className="p-2">
                            <CardTitle className="text-xs line-clamp-1">
                              {result.query}
                            </CardTitle>
                            <CardDescription className="flex items-center gap-1 text-xs">
                              <Badge variant="outline" className="text-[10px] px-1">
                                {result.focus}
                              </Badge>
                              {result.citations.length > 0 && (
                                <span className="text-[10px]">{result.citations.length} sources</span>
                              )}
                            </CardDescription>
                          </CardHeader>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            {/* Custom Search Tab */}
            <TabsContent value="search" className="flex-1 flex flex-col m-0">
              {/* Search Input */}
              <div className="p-3 space-y-3 border-b border-border">
                <Textarea
                  placeholder="What would you like to research?"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="min-h-[80px] resize-none text-sm"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSearch();
                    }
                  }}
                />

                <div className="flex items-center gap-2">
                  <Select value={focus} onValueChange={(v) => setFocus(v as SearchFocus)}>
                    <SelectTrigger className="flex-1 h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FOCUS_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          <div className="flex items-center gap-2">
                            <opt.icon className="h-3 w-3" />
                            {opt.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={depth} onValueChange={(v) => setDepth(v as ResearchDepth)}>
                    <SelectTrigger className="w-24 h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="quick">Quick</SelectItem>
                      <SelectItem value="standard">Standard</SelectItem>
                      <SelectItem value="deep">Deep</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    size="sm"
                    variant="outline"
                    onClick={handleSearch}
                    disabled={!query.trim() || isSearching || apiKeyValid === false}
                  >
                    {isSearching ? (
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    ) : (
                      <Search className="h-3 w-3 mr-1" />
                    )}
                    Search
                  </Button>
                  <Button
                    className="flex-1"
                    size="sm"
                    onClick={handleResearch}
                    disabled={!query.trim() || isSearching || apiKeyValid === false}
                  >
                    {isSearching ? (
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    ) : (
                      <Sparkles className="h-3 w-3 mr-1" />
                    )}
                    Deep Research
                  </Button>
                </div>
              </div>

              {/* Results List */}
              <ScrollArea className="flex-1">
                <div className="p-2 space-y-2">
                  {results.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Search className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">No searches yet</p>
                      <p className="text-xs mt-1">Enter a query or use Quick Insights</p>
                    </div>
                  ) : (
                    results.map((result) => (
                      <Card
                        key={result.id}
                        className={cn(
                          'cursor-pointer hover:bg-accent/50 transition-colors',
                          selectedResult?.id === result.id && 'bg-accent'
                        )}
                        onClick={() => setSelectedResult(result)}
                      >
                        <CardHeader className="p-3">
                          <CardTitle className="text-sm line-clamp-2">
                            {result.query}
                          </CardTitle>
                          <CardDescription className="flex items-center gap-2 text-xs">
                            <Badge variant="secondary" className="text-xs">
                              {result.isResearch ? 'Research' : 'Search'}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {result.focus}
                            </Badge>
                            {result.citations.length > 0 && (
                              <span>{result.citations.length} sources</span>
                            )}
                          </CardDescription>
                        </CardHeader>
                      </Card>
                    ))
                  )}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>

        {/* Result Display */}
        <div className="flex-1 flex flex-col">
          {error && (
            <div className="m-4 p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {displayContent ? (
            <>
              <div className="flex items-center justify-between border-b border-border px-4 py-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="font-medium text-sm line-clamp-1">
                    {selectedResult?.query || 'Searching...'}
                  </span>
                  {isSearching && (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleSaveToKB}
                    disabled={!selectedResult?.content}
                    title="Save to Knowledge Base"
                  >
                    {copiedId === 'saved' ? (
                      <Check className="h-4 w-4 mr-1 text-green-500" />
                    ) : (
                      <Save className="h-4 w-4 mr-1" />
                    )}
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleCopy(displayContent, selectedResult?.id || 'current')}
                  >
                    {copiedId === (selectedResult?.id || 'current') ? (
                      <Check className="h-4 w-4 mr-1" />
                    ) : (
                      <Copy className="h-4 w-4 mr-1" />
                    )}
                    Copy
                  </Button>
                </div>
              </div>

              <ScrollArea className="flex-1" ref={scrollRef}>
                <div className="p-4 prose prose-sm dark:prose-invert max-w-none prose-headings:text-foreground prose-p:text-foreground prose-strong:text-foreground prose-li:text-foreground prose-a:text-primary">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {displayContent}
                  </ReactMarkdown>

                  {selectedResult?.citations && selectedResult.citations.length > 0 && (
                    <div className="mt-6 pt-4 border-t border-border">
                      <h4 className="text-sm font-medium mb-3">Sources ({selectedResult.citations.length})</h4>
                      <div className="space-y-2">
                        {selectedResult.citations.map((citation, idx) => (
                          <a
                            key={idx}
                            href={citation.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-start gap-2 p-2 rounded-md hover:bg-accent transition-colors no-underline"
                          >
                            <ExternalLink className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">
                                {citation.title || citation.url}
                              </p>
                              {citation.snippet && (
                                <p className="text-xs text-muted-foreground line-clamp-2">
                                  {citation.snippet}
                                </p>
                              )}
                            </div>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center">
                <Sparkles className="h-12 w-12 mx-auto mb-3 opacity-50" />
                <p>Enter a query and click Search or Research</p>
                <p className="text-sm mt-1">
                  <strong>Search</strong> for quick answers, <strong>Research</strong> for deep analysis
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
