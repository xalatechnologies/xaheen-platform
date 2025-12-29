/**
 * Knowledge Base Management Component
 * Interactive AI-powered documentation hub with brainstorming capabilities
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  FileText,
  Upload,
  Plus,
  Trash2,
  Save,
  FolderOpen,
  RefreshCw,
  Database,
  Layout,
  CheckSquare,
  FileCode,
  Lightbulb,
  Search,
  Loader2,
  Sparkles,
  X,
  Zap,
  MessageSquare,
  Send,
  Target,
  Users,
  Shield,
  Gauge,
  GitBranch,
  BookOpen,
  Wand2,
  Copy,
  Check,
  ArrowRight,
  Edit2,
  RotateCw,
  ThumbsUp,
  ThumbsDown,
  Download,
  Eraser,
  Workflow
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '../ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import { Textarea } from '../ui/textarea';
import { Input } from '../ui/input';
import { Checkbox } from '../ui/checkbox';
import { Label } from '../ui/label';
import { Progress } from '../ui/progress';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';
import { ContextualActionsPanel } from './ContextualActionsPanel';
import { AISummaryCard } from './AISummaryCard';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';

type KBCategory = 'prd' | 'requirements' | 'data' | 'ui-ux' | 'decisions' | 'tasks' | 'bmad';

interface DocumentSummary {
  summary?: string;
  keyPoints?: string[];
  actionItems?: string[];
  tags?: string[];
  relatedConcepts?: string[];
  generated_at?: string;
}

interface KBFile {
  name: string;
  path: string;
  relativePath: string;
  category: KBCategory;
  size: number;
  modifiedAt: string;
  isTemplate: boolean;
}

interface KnowledgeBaseProps {
  projectId: string;
  projectPath: string;
}

const CATEGORY_CONFIG: Record<KBCategory, { label: string; icon: typeof FileText; description: string }> = {
  prd: {
    label: 'Product Requirements',
    icon: Target,
    description: 'PRD, scope, users, success metrics'
  },
  requirements: {
    label: 'Software Requirements',
    icon: FileCode,
    description: 'SRSD, functional & non-functional requirements'
  },
  data: {
    label: 'Data & ERD',
    icon: Database,
    description: 'Data model, ERD, schema definitions'
  },
  'ui-ux': {
    label: 'UI/UX Design',
    icon: Layout,
    description: 'UX flows, IA, component specs'
  },
  decisions: {
    label: 'Architecture Decisions',
    icon: Lightbulb,
    description: 'ADRs, technical decisions'
  },
  tasks: {
    label: 'Task Lists',
    icon: CheckSquare,
    description: 'Backlogs, task tracking'
  },
  bmad: {
    label: 'BMAD Artifacts',
    icon: Workflow,
    description: 'PRDs, architecture, specs from BMAD agents'
  }
};

interface KBSearchResult {
  chunk: {
    id: string;
    documentId: string;
    content: string;
    metadata: {
      category: KBCategory;
      filename: string;
      section?: string;
      position: number;
    };
  };
  score: number;
}

interface ProcessingProgress {
  stage: string;
  message: string;
  progress?: number;
}

/** Quick generation actions for KB documents */
interface QuickAction {
  id: string;
  label: string;
  icon: typeof FileText;
  color: string;
  category: KBCategory;
  promptTemplate: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    id: 'generate-prd',
    label: 'Generate PRD',
    icon: Target,
    color: 'text-blue-500',
    category: 'prd',
    promptTemplate: 'Generate a comprehensive Product Requirements Document (PRD) for: {context}. Include: Executive Summary, Problem Statement, Goals & Objectives, Target Users, User Stories, Success Metrics, Scope (in/out), Timeline, and Risks.'
  },
  {
    id: 'generate-srsd',
    label: 'Generate SRSD',
    icon: FileCode,
    color: 'text-green-500',
    category: 'requirements',
    promptTemplate: 'Generate a Software Requirements Specification Document (SRSD) for: {context}. Include: Functional Requirements (with IDs like REQ-001), Non-Functional Requirements (performance, security, scalability), System Architecture Overview, API Requirements, Data Requirements, and Integration Points.'
  },
  {
    id: 'generate-erd',
    label: 'Design Data Model',
    icon: Database,
    color: 'text-purple-500',
    category: 'data',
    promptTemplate: 'Design a comprehensive data model and ERD for: {context}. Include: Entity definitions with attributes and types, Primary/Foreign keys, Relationships with cardinality, Indexes, and sample data. Format as markdown with Mermaid ERD diagram.'
  },
  {
    id: 'generate-ux',
    label: 'Design UX Flows',
    icon: Layout,
    color: 'text-orange-500',
    category: 'ui-ux',
    promptTemplate: 'Design UX flows and user journeys for: {context}. Include: User Personas, Key User Flows (step-by-step), Information Architecture, Wireframe descriptions, Component specifications, and Accessibility considerations.'
  },
  {
    id: 'generate-adr',
    label: 'Write ADR',
    icon: Lightbulb,
    color: 'text-yellow-500',
    category: 'decisions',
    promptTemplate: 'Write an Architecture Decision Record (ADR) for: {context}. Use format: Title, Status, Context, Decision, Consequences (positive/negative), Alternatives Considered, and References.'
  },
  {
    id: 'generate-security',
    label: 'Security Review',
    icon: Shield,
    color: 'text-red-500',
    category: 'requirements',
    promptTemplate: 'Conduct a security requirements analysis for: {context}. Include: Threat Model, Authentication/Authorization requirements, Data protection requirements, Compliance considerations (GDPR, etc.), Security controls, and Audit logging requirements.'
  }
];

/** AI Chat message */
interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export function KnowledgeBase({ projectId, projectPath }: KnowledgeBaseProps): React.ReactElement {
  const [files, setFiles] = useState<KBFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<KBFile | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [originalContent, setOriginalContent] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeCategory, setActiveCategory] = useState<KBCategory>('prd');
  const [uploadCategory, setUploadCategory] = useState<KBCategory>('prd');
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [isNewFileDialogOpen, setIsNewFileDialogOpen] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<KBSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState<ProcessingProgress | null>(null);
  const [convertOnUpload, setConvertOnUpload] = useState(true);
  const [indexedCount, setIndexedCount] = useState(0);

  // AI Chat/Brainstorm state
  const [activeTab, setActiveTab] = useState<'files' | 'ai'>('ai');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [projectContext, setProjectContext] = useState('');
  const [generatedContent, setGeneratedContent] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [messageFeedback, setMessageFeedback] = useState<Record<string, 'up' | 'down'>>({});

  // Document summary state
  const [documentSummary, setDocumentSummary] = useState<DocumentSummary | undefined>();

  const loadFiles = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const result = await window.electronAPI.kb.listFiles(projectPath);
      if (result.success && result.data) {
        setFiles(result.data);
      }
    } catch (err) {
      console.error('Failed to load KB files:', err);
    } finally {
      setIsLoading(false);
    }
  }, [projectPath]);

  const loadIndex = useCallback(async (): Promise<void> => {
    try {
      const result = await window.electronAPI.kb.getIndex(projectPath);
      if (result.success && result.data) {
        setIndexedCount(result.data.documents.length);
      }
    } catch (err) {
      console.error('Failed to load KB index:', err);
    }
  }, [projectPath]);

  const handleSearch = useCallback(async (): Promise<void> => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const result = await window.electronAPI.kb.search(projectPath, searchQuery.trim(), 10);
      if (result.success && result.data) {
        setSearchResults(result.data);
      }
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setIsSearching(false);
    }
  }, [projectPath, searchQuery]);

  /**
   * Parse YAML frontmatter from markdown content
   */
  const parseFrontmatter = useCallback((content: string): DocumentSummary | undefined => {
    const frontmatterRegex = /^---\n([\s\S]*?)\n---/;
    const match = content.match(frontmatterRegex);

    if (!match) return undefined;

    try {
      const frontmatter = match[1];
      const lines = frontmatter.split('\n');
      const summary: Partial<DocumentSummary> = {};

      let currentKey: string | null = null;
      let currentArray: string[] = [];

      for (const line of lines) {
        if (line.startsWith('summary:')) {
          summary.summary = line.replace('summary:', '').trim().replace(/^["']|["']$/g, '');
        } else if (line.startsWith('generated_at:')) {
          summary.generated_at = line.replace('generated_at:', '').trim().replace(/^["']|["']$/g, '');
        } else if (line.startsWith('key_points:') || line.startsWith('keyPoints:')) {
          currentKey = 'keyPoints';
          currentArray = [];
        } else if (line.startsWith('action_items:') || line.startsWith('actionItems:')) {
          currentKey = 'actionItems';
          currentArray = [];
        } else if (line.startsWith('tags:')) {
          currentKey = 'tags';
          currentArray = [];
        } else if (line.startsWith('related_concepts:') || line.startsWith('relatedConcepts:')) {
          currentKey = 'relatedConcepts';
          currentArray = [];
        } else if (line.trim().startsWith('-') && currentKey) {
          const item = line.trim().substring(1).trim().replace(/^["']|["']$/g, '');
          currentArray.push(item);

          if (currentKey === 'keyPoints') summary.keyPoints = currentArray;
          else if (currentKey === 'actionItems') summary.actionItems = currentArray;
          else if (currentKey === 'tags') summary.tags = currentArray;
          else if (currentKey === 'relatedConcepts') summary.relatedConcepts = currentArray;
        }
      }

      return summary as DocumentSummary;
    } catch (err) {
      console.error('Failed to parse frontmatter:', err);
      return undefined;
    }
  }, []);

  const loadFileContent = useCallback(async (file: KBFile): Promise<void> => {
    try {
      const result = await window.electronAPI.kb.readFile(projectPath, file.relativePath);
      if (result.success && result.data) {
        setFileContent(result.data.content);
        setOriginalContent(result.data.content);
        setSelectedFile(file);

        // Extract AI summary from frontmatter
        const summary = parseFrontmatter(result.data.content);
        setDocumentSummary(summary);
      }
    } catch (err) {
      console.error('Failed to load file content:', err);
    }
  }, [projectPath, parseFrontmatter]);

  const saveFile = useCallback(async (): Promise<void> => {
    if (!selectedFile) return;

    setIsSaving(true);
    try {
      const result = await window.electronAPI.kb.writeFile(
        projectPath,
        selectedFile.relativePath,
        fileContent
      );
      if (result.success) {
        setOriginalContent(fileContent);
        await loadFiles();
      }
    } catch (err) {
      console.error('Failed to save file:', err);
    } finally {
      setIsSaving(false);
    }
  }, [projectPath, selectedFile, fileContent, loadFiles]);

  const deleteFile = useCallback(async (file: KBFile): Promise<void> => {
    try {
      const result = await window.electronAPI.kb.deleteFile(projectPath, file.relativePath);
      if (result.success) {
        if (selectedFile?.relativePath === file.relativePath) {
          setSelectedFile(null);
          setFileContent('');
          setOriginalContent('');
        }
        await loadFiles();
      }
    } catch (err) {
      console.error('Failed to delete file:', err);
    }
  }, [projectPath, selectedFile, loadFiles]);

  /** Handle quick action - generate document using AI */
  const handleQuickAction = useCallback(async (action: QuickAction): Promise<void> => {
    if (isGenerating || !projectContext.trim()) return;

    const prompt = action.promptTemplate.replace('{context}', projectContext);
    
    setIsGenerating(true);
    setGeneratedContent('');

    try {
      const result = await window.electronAPI.perplexity.research({
        topic: prompt,
        depth: 'deep',
        focus: 'web'
      }, false);

      if (result.success && result.data) {
        const content = result.data.content;
        setGeneratedContent(content);
        
        // Add to chat history
        setChatMessages(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'user',
            content: `Generate ${action.label} for: ${projectContext}`,
            timestamp: new Date()
          },
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: content,
            timestamp: new Date()
          }
        ]);
      }
    } catch (err) {
      console.error('AI generation failed:', err);
    } finally {
      setIsGenerating(false);
    }
  }, [projectContext, isGenerating]);

  /** Handle chat message send - Context Aware */
  const handleSendMessage = useCallback(async (): Promise<void> => {
    if (isGenerating || !chatInput.trim()) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: chatInput.trim(),
      timestamp: new Date()
    };

    setChatMessages(prev => [...prev, userMessage]);
    setChatInput('');
    setIsGenerating(true);

    try {
      // Build rich context
      let contextMessage = '';
      
      // Add project context
      if (projectContext.trim()) {
        contextMessage += `Project Context: ${projectContext}\n\n`;
      }

      // Add current document context
      if (selectedFile && fileContent) {
        contextMessage += `Currently editing: ${selectedFile.name} (${CATEGORY_CONFIG[activeCategory]?.label})\n`;
        contextMessage += `Document content:\n\`\`\`\n${fileContent.substring(0, 2000)}${fileContent.length > 2000 ? '...' : ''}\n\`\`\`\n\n`;
      } else {
        const currentCategoryFiles = files.filter(f => f.category === activeCategory);
        contextMessage += `Active category: ${CATEGORY_CONFIG[activeCategory]?.label}\\n`;
        contextMessage += `Available documents: ${currentCategoryFiles.map(f => f.name).join(', ') || 'None'}\\n\\n`;
      }

      // Add conversation history context (last 3 messages)
      if (chatMessages.length > 0) {
        const recentMessages = chatMessages.slice(-3);
        contextMessage += `Recent conversation:\n${recentMessages.map(m => `${m.role}: ${m.content.substring(0, 200)}`).join('\n')}\n\n`;
      }

      const fullPrompt = `${contextMessage}User request: ${chatInput.trim()}\n\nPlease provide a helpful response. If the user asks to edit or improve the current document, provide the updated content in markdown format.`;

      const result = await window.electronAPI.perplexity.research({
        topic: fullPrompt,
        depth: 'standard',
        focus: 'web'
      }, false);

      if (result.success && result.data) {
        const responseContent = result.data.content;
        
        const newMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: responseContent,
          timestamp: new Date()
        };

        setChatMessages(prev => [...prev, newMessage]);
        setGeneratedContent(responseContent);

        // Auto-apply to document if user asked to edit/improve
        const lowerInput = chatInput.toLowerCase();
        if (selectedFile && (
          lowerInput.includes('edit') || 
          lowerInput.includes('improve') || 
          lowerInput.includes('update') ||
          lowerInput.includes('add') ||
          lowerInput.includes('change')
        )) {
          // Extract code blocks from response
          const codeBlockMatch = responseContent.match(/```(?:markdown|md)?\n([\s\S]*?)```/);
          if (codeBlockMatch) {
            setFileContent(codeBlockMatch[1].trim());
          }
        }
      }
    } catch (err) {
      console.error('Chat failed:', err);
      setChatMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'Sorry, I encountered an error. Please check your API key configuration.',
          timestamp: new Date()
        }
      ]);
    } finally {
      setIsGenerating(false);
    }
  }, [chatInput, isGenerating, projectContext, files, selectedFile, fileContent, activeCategory, chatMessages]);

  /** Save generated content to KB */
  const handleSaveGenerated = useCallback(async (category: KBCategory): Promise<void> => {
    if (!generatedContent) return;

    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `${category}-${timestamp}.md`;

    try {
      await window.electronAPI.kb.writeFile(projectPath, `${category}/${filename}`, generatedContent);
      setCopiedId('saved');
      setTimeout(() => setCopiedId(null), 2000);
      await loadFiles();
    } catch (err) {
      console.error('Failed to save generated content:', err);
    }
  }, [generatedContent, projectPath, loadFiles]);

  /** Copy content to clipboard */
  const handleCopy = useCallback(async (content: string): Promise<void> => {
    await navigator.clipboard.writeText(content);
    setCopiedId('copied');
    setTimeout(() => setCopiedId(null), 2000);
  }, []);

  /** Delete a message */
  const handleDeleteMessage = useCallback((messageId: string): void => {
    setChatMessages(prev => prev.filter(msg => msg.id !== messageId));
  }, []);

  /** Start editing a message */
  const handleStartEdit = useCallback((messageId: string, content: string): void => {
    setEditingMessageId(messageId);
    setEditingContent(content);
  }, []);

  /** Save edited message */
  const handleSaveEdit = useCallback(async (): Promise<void> => {
    if (!editingMessageId || !editingContent.trim()) return;

    // Update the user message
    setChatMessages(prev => prev.map(msg => 
      msg.id === editingMessageId ? { ...msg, content: editingContent.trim() } : msg
    ));

    // Find the index of edited message
    const editedIndex = chatMessages.findIndex(msg => msg.id === editingMessageId);
    
    // Remove all messages after the edited one
    setChatMessages(prev => prev.slice(0, editedIndex + 1));

    // Regenerate response
    setEditingMessageId(null);
    setEditingContent('');
    setIsGenerating(true);

    try {
      const result = await window.electronAPI.perplexity.research({
        topic: editingContent.trim(),
        depth: 'standard',
        focus: 'web'
      }, false);

      if (result.success && result.data?.content) {
        const responseContent = result.data.content;
        setChatMessages(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: responseContent,
            timestamp: new Date()
          }
        ]);
      }
    } catch (err) {
      console.error('Failed to regenerate response:', err);
    } finally {
      setIsGenerating(false);
    }
  }, [editingMessageId, editingContent, chatMessages]);

  /** Cancel editing */
  const handleCancelEdit = useCallback((): void => {
    setEditingMessageId(null);
    setEditingContent('');
  }, []);

  /** Regenerate last AI response */
  const handleRegenerate = useCallback(async (messageId: string): Promise<void> => {
    const messageIndex = chatMessages.findIndex(msg => msg.id === messageId);
    if (messageIndex === -1 || messageIndex === 0) return;

    const userMessage = chatMessages[messageIndex - 1];
    if (userMessage.role !== 'user') return;

    // Remove the AI message to regenerate
    setChatMessages(prev => prev.filter(msg => msg.id !== messageId));

    setIsGenerating(true);
    try {
      const result = await window.electronAPI.perplexity.research({
        topic: userMessage.content,
        depth: 'standard',
        focus: 'web'
      }, false);

      if (result.success && result.data?.content) {
        const responseContent = result.data.content;
        setChatMessages(prev => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: responseContent,
            timestamp: new Date()
          }
        ]);
      }
    } catch (err) {
      console.error('Failed to regenerate response:', err);
    } finally {
      setIsGenerating(false);
    }
  }, [chatMessages]);

  /** Clear all messages */
  const handleClearChat = useCallback((): void => {
    if (confirm('Clear all chat messages?')) {
      setChatMessages([]);
      setMessageFeedback({});
    }
  }, []);

  /** Export conversation */
  const handleExportChat = useCallback(async (): Promise<void> => {
    const markdown = chatMessages.map(msg => 
      `### ${msg.role === 'user' ? 'You' : 'AI Assistant'}\n\n${msg.content}\n\n---\n\n`
    ).join('');

    await navigator.clipboard.writeText(markdown);
    setCopiedId('exported');
    setTimeout(() => setCopiedId(null), 2000);
  }, [chatMessages]);

  /** Provide feedback on message */
  const handleFeedback = useCallback((messageId: string, feedback: 'up' | 'down'): void => {
    setMessageFeedback(prev => ({
      ...prev,
      [messageId]: prev[messageId] === feedback ? undefined as any : feedback
    }));
  }, []);

  /** Handle contextual action */
  const handleContextualAction = useCallback(async (actionId: string): Promise<void> => {
    if (!selectedFile || isGenerating) return;

    console.log('[KB] Contextual action:', actionId, 'for file:', selectedFile.name);

    // TODO: Implement specific action handlers
    // For now, we'll use the Perplexity research API as a fallback
    setIsGenerating(true);

    try {
      const actionPrompts: Record<string, string> = {
        'summarize': `Provide a concise summary of this document:\n\n${fileContent}`,
        'extract-goals': `Extract and list all product goals from this PRD:\n\n${fileContent}`,
        'find-stakeholders': `Identify all stakeholders mentioned in this document:\n\n${fileContent}`,
        'generate-tasks': `Break down this document into actionable tasks:\n\n${fileContent}`,
        'improve-content': `Suggest improvements for this document:\n\n${fileContent}`,
        'find-related': `Based on this document's content, suggest related documents or topics to explore:\n\n${fileContent.substring(0, 500)}`,
        // Add more action-specific prompts as needed
      };

      const prompt = actionPrompts[actionId] || `Analyze this document and ${actionId.replace(/-/g, ' ')}:\n\n${fileContent}`;

      const result = await window.electronAPI.perplexity.research({
        topic: prompt,
        depth: 'standard',
        focus: 'web'
      }, false);

      if (result.success && result.data) {
        setGeneratedContent(result.data.content);
      }
    } catch (err) {
      console.error(`[KB] Action ${actionId} failed:`, err);
    } finally {
      setIsGenerating(false);
    }
  }, [selectedFile, fileContent, isGenerating]);

  const handleUpload = useCallback(async (): Promise<void> => {
    try {
      const result = await window.electronAPI.kb.selectUpload(projectPath, uploadCategory);
      if (result.success && result.data) {
        setIsUploadDialogOpen(false);
        
        if (convertOnUpload) {
          // Process and convert the document
          setIsProcessing(true);
          const filename = result.data.relativePath.split('/').pop() || 'document.md';
          
          const processResult = await window.electronAPI.kb.processDocument(
            projectPath,
            result.data.content,
            uploadCategory,
            filename,
            true
          );

          setIsProcessing(false);
          setProcessingProgress(null);

          if (processResult.success && processResult.data) {
            // Save the converted content
            await window.electronAPI.kb.writeFile(
              projectPath,
              result.data.relativePath,
              processResult.data.convertedContent
            );
          }
        }

        await loadFiles();
        await loadIndex();
        
        const newFile: KBFile = {
          name: result.data.relativePath.split('/').pop() || '',
          path: result.data.path,
          relativePath: result.data.relativePath,
          category: result.data.category,
          size: result.data.content.length,
          modifiedAt: new Date().toISOString(),
          isTemplate: false
        };
        await loadFileContent(newFile);
        setActiveCategory(result.data.category);
      }
    } catch (err) {
      console.error('Failed to upload file:', err);
      setIsProcessing(false);
      setProcessingProgress(null);
    }
  }, [projectPath, uploadCategory, convertOnUpload, loadFiles, loadFileContent, loadIndex]);

  const createFromTemplate = useCallback(async (category: KBCategory): Promise<void> => {
    try {
      const result = await window.electronAPI.kb.createFromTemplate(projectPath, category);
      if (result.success && result.data) {
        setIsNewFileDialogOpen(false);
        await loadFiles();
        const newFile: KBFile = {
          name: result.data.relativePath.split('/').pop() || '',
          path: result.data.path,
          relativePath: result.data.relativePath,
          category: result.data.category,
          size: result.data.content.length,
          modifiedAt: new Date().toISOString(),
          isTemplate: false
        };
        await loadFileContent(newFile);
        setActiveCategory(result.data.category);
      }
    } catch (err) {
      console.error('Failed to create from template:', err);
    }
  }, [projectPath, loadFiles, loadFileContent]);

  useEffect(() => {
    loadFiles();
    loadIndex();
  }, [loadFiles, loadIndex]);

  // Auto-refresh files every 5 seconds when window is focused
  useEffect(() => {
    let intervalId: NodeJS.Timeout | null = null;
    
    const startAutoRefresh = (): void => {
      intervalId = setInterval(() => {
        if (document.hasFocus() && !isProcessing && !isSaving) {
          loadFiles();
        }
      }, 5000);
    };

    const handleFocus = (): void => {
      loadFiles();
      loadIndex();
    };

    window.addEventListener('focus', handleFocus);
    startAutoRefresh();

    return () => {
      if (intervalId) clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [loadFiles, loadIndex, isProcessing, isSaving]);

  // Listen for processing progress
  useEffect(() => {
    const unsubscribe = window.electronAPI.kb.onProcessingProgress((progress) => {
      setProcessingProgress(progress);
    });
    return () => unsubscribe();
  }, []);

  /** Get file count per category for badges */
  const getFileCounts = useCallback((): Record<KBCategory, number> => {
    const counts: Record<KBCategory, number> = {
      prd: 0,
      requirements: 0,
      data: 0,
      'ui-ux': 0,
      decisions: 0,
      tasks: 0,
      bmad: 0
    };
    files.forEach(f => {
      counts[f.category]++;
    });
    return counts;
  }, [files]);

  const fileCounts = getFileCounts();
  const totalFiles = files.length;

  const hasUnsavedChanges = fileContent !== originalContent;
  const categoryFiles = files.filter(f => f.category === activeCategory);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="flex h-full flex-col">
      {/* Processing Progress */}
      {isProcessing && processingProgress && (
        <div className="border-b border-border px-4 py-2 bg-muted/50">
          <div className="flex items-center gap-2 text-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{processingProgress.message}</span>
          </div>
          {processingProgress.progress !== undefined && (
            <Progress value={processingProgress.progress} className="mt-2 h-1" />
          )}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Knowledge Base
            {isLoading && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            AI-powered documentation • {totalFiles} docs{indexedCount > 0 && ` • ${indexedCount} indexed`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => { loadFiles(); loadIndex(); }}
            disabled={isLoading}
          >
            <RefreshCw className={cn('h-4 w-4 mr-1', isLoading && 'animate-spin')} />
            Refresh
          </Button>

          <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Upload className="h-4 w-4 mr-1" />
                Upload
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Upload Document</DialogTitle>
                <DialogDescription>
                  Select a category and upload a markdown file to the knowledge base.
                </DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div>
                  <Label className="text-sm font-medium">Category</Label>
                  <Select value={uploadCategory} onValueChange={(v) => setUploadCategory(v as KBCategory)}>
                    <SelectTrigger className="mt-2">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CATEGORY_CONFIG).map(([key, config]) => (
                        <SelectItem key={key} value={key}>
                          <div className="flex items-center gap-2">
                            <config.icon className="h-4 w-4" />
                            {config.label}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="convert"
                    checked={convertOnUpload}
                    onCheckedChange={(checked) => setConvertOnUpload(checked === true)}
                  />
                  <Label htmlFor="convert" className="text-sm cursor-pointer">
                    <span className="flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      AI Convert & Index
                    </span>
                    <span className="text-xs text-muted-foreground block">
                      Convert to proper format and create vector embeddings
                    </span>
                  </Label>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsUploadDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleUpload} disabled={isProcessing}>
                  {isProcessing ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <FolderOpen className="h-4 w-4 mr-1" />
                  )}
                  {isProcessing ? 'Processing...' : 'Select File'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={isNewFileDialogOpen} onOpenChange={setIsNewFileDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4 mr-1" />
                New Document
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Create New Document</DialogTitle>
                <DialogDescription>
                  Create a new document from a template.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3 py-4">
                {Object.entries(CATEGORY_CONFIG).map(([key, config]) => (
                  <Card
                    key={key}
                    className="cursor-pointer hover:bg-accent transition-colors"
                    onClick={() => createFromTemplate(key as KBCategory)}
                  >
                    <CardHeader className="p-4">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <config.icon className="h-4 w-4" />
                        {config.label}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {config.description}
                      </CardDescription>
                    </CardHeader>
                  </Card>
                ))}
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Main Content - Three-Column Layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* LEFT PANEL - Document List */}
        <div className="w-96 border-r border-border flex flex-col bg-muted/20">
          {/* Document Category Tabs */}
          <div className="border-b border-border px-2 py-2 bg-muted/30">
            <Tabs value={activeCategory} onValueChange={(v) => setActiveCategory(v as KBCategory)}>
              <TabsList className="w-full h-auto flex flex-col gap-2 p-2 bg-transparent">
                <TabsTrigger
                  value="prd"
                  className="w-full justify-start text-xs gap-2 px-3 h-10 border-2 rounded-lg transition-all hover:bg-accent/50 hover:border-primary/30 data-[state=active]:bg-primary/10 data-[state=active]:border-primary data-[state=active]:shadow-sm"
                >
                  <Target className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left font-semibold">PRD</span>
                  {fileCounts.prd > 0 && <Badge variant="secondary" className="h-5 px-2 text-[10px]">{fileCounts.prd}</Badge>}
                </TabsTrigger>
                <TabsTrigger
                  value="requirements"
                  className="w-full justify-start text-xs gap-2 px-3 h-10 border-2 rounded-lg transition-all hover:bg-accent/50 hover:border-primary/30 data-[state=active]:bg-primary/10 data-[state=active]:border-primary data-[state=active]:shadow-sm"
                >
                  <FileCode className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left font-semibold">SRSD</span>
                  {fileCounts.requirements > 0 && <Badge variant="secondary" className="h-5 px-2 text-[10px]">{fileCounts.requirements}</Badge>}
                </TabsTrigger>
                <TabsTrigger
                  value="data"
                  className="w-full justify-start text-xs gap-2 px-3 h-10 border-2 rounded-lg transition-all hover:bg-accent/50 hover:border-primary/30 data-[state=active]:bg-primary/10 data-[state=active]:border-primary data-[state=active]:shadow-sm"
                >
                  <Database className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left font-semibold">Data</span>
                  {fileCounts.data > 0 && <Badge variant="secondary" className="h-5 px-2 text-[10px]">{fileCounts.data}</Badge>}
                </TabsTrigger>
                <TabsTrigger
                  value="ui-ux"
                  className="w-full justify-start text-xs gap-2 px-3 h-10 border-2 rounded-lg transition-all hover:bg-accent/50 hover:border-primary/30 data-[state=active]:bg-primary/10 data-[state=active]:border-primary data-[state=active]:shadow-sm"
                >
                  <Layout className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left font-semibold">UI/UX</span>
                  {fileCounts['ui-ux'] > 0 && <Badge variant="secondary" className="h-5 px-2 text-[10px]">{fileCounts['ui-ux']}</Badge>}
                </TabsTrigger>
                <TabsTrigger
                  value="decisions"
                  className="w-full justify-start text-xs gap-2 px-3 h-10 border-2 rounded-lg transition-all hover:bg-accent/50 hover:border-primary/30 data-[state=active]:bg-primary/10 data-[state=active]:border-primary data-[state=active]:shadow-sm"
                >
                  <Lightbulb className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left font-semibold">ADRs</span>
                  {fileCounts.decisions > 0 && <Badge variant="secondary" className="h-5 px-2 text-[10px]">{fileCounts.decisions}</Badge>}
                </TabsTrigger>
                <TabsTrigger
                  value="tasks"
                  className="w-full justify-start text-xs gap-2 px-3 h-10 border-2 rounded-lg transition-all hover:bg-accent/50 hover:border-primary/30 data-[state=active]:bg-primary/10 data-[state=active]:border-primary data-[state=active]:shadow-sm"
                >
                  <CheckSquare className="h-4 w-4 shrink-0" />
                  <span className="flex-1 text-left font-semibold">Tasks</span>
                  {fileCounts.tasks > 0 && <Badge variant="secondary" className="h-5 px-2 text-[10px]">{fileCounts.tasks}</Badge>}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* File List */}
          <div className="flex flex-col flex-1 overflow-hidden">
                <div className="p-2 border-b border-border bg-background/50">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full text-xs justify-start gap-2 hover:bg-primary/10 hover:text-primary hover:border-primary/50 transition-all"
                    onClick={() => createFromTemplate(activeCategory)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New {CATEGORY_CONFIG[activeCategory]?.label.split(' ')[0]}
                  </Button>
                </div>
                <ScrollArea className="flex-1">
                  <div className="p-2 space-y-1">
                    {categoryFiles.length === 0 ? (
                      <div className="text-center py-8 px-3 text-muted-foreground">
                        <div className="h-12 w-12 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-3">
                          <FileText className="h-6 w-6 opacity-50" />
                        </div>
                        <p className="text-xs font-medium mb-1">No Documents</p>
                        <p className="text-[10px] text-muted-foreground/80">
                          Create your first {CATEGORY_CONFIG[activeCategory]?.label.toLowerCase()}
                        </p>
                      </div>
                    ) : (
                      categoryFiles.map((file) => {
                        const CategoryIcon = CATEGORY_CONFIG[activeCategory]?.icon || FileText;
                        return (
                          <button
                            key={file.relativePath}
                            type="button"
                            className={cn(
                              'w-full text-left p-3 rounded-lg cursor-pointer hover:bg-accent/80 hover:shadow-md transition-all group border',
                              selectedFile?.relativePath === file.relativePath
                                ? 'bg-accent border-primary/30 shadow-md ring-1 ring-primary/20'
                                : 'border-transparent hover:border-border focus-visible:ring-2 focus-visible:ring-primary'
                            )}
                            onClick={() => loadFileContent(file)}
                            aria-label={`Open ${file.name.replace('.md', '')}`}
                            aria-pressed={selectedFile?.relativePath === file.relativePath}
                          >
                            {/* Header with icon and delete */}
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                <div className={cn(
                                  "h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors",
                                  selectedFile?.relativePath === file.relativePath
                                    ? "bg-primary/20 text-primary"
                                    : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
                                )}>
                                  <CategoryIcon className="h-4 w-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <h4 className={cn(
                                    "font-semibold text-sm truncate leading-tight",
                                    selectedFile?.relativePath === file.relativePath && "text-primary"
                                  )}>
                                    {file.name.replace('.md', '')}
                                  </h4>
                                  <p className="text-[10px] text-muted-foreground mt-0.5">
                                    {CATEGORY_CONFIG[activeCategory]?.label}
                                  </p>
                                </div>
                              </div>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-6 w-6 opacity-0 group-hover:opacity-100 shrink-0 hover:bg-destructive/10 hover:text-destructive transition-opacity"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteFile(file);
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>

                            {/* Metadata */}
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <FileText className="h-3 w-3" />
                                {formatFileSize(file.size)}
                              </span>
                              <span>•</span>
                              <span className="truncate">{formatDate(file.modifiedAt)}</span>
                            </div>

                            {/* Preview indicator */}
                            {selectedFile?.relativePath === file.relativePath && (
                              <div className="mt-2 pt-2 border-t border-primary/20">
                                <div className="flex items-center gap-1.5 text-[10px] text-primary font-medium">
                                  <div className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                                  Currently viewing
                                </div>
                              </div>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </ScrollArea>
          </div>
        </div>

        {/* CENTER PANEL - Document Editor / Preview */}
        <div className="flex-1 flex flex-col border-r border-border">
                {generatedContent ? (
                  <>
                    {/* Generated Content Header */}
                    <div className="flex items-center justify-between border-b border-border px-4 py-2 bg-primary/5">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-primary" />
                        <span className="font-medium text-sm">AI Generated Content</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Select onValueChange={(v) => handleSaveGenerated(v as KBCategory)}>
                          <SelectTrigger className="w-36 h-8 text-xs">
                            <SelectValue placeholder="Save to..." />
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(CATEGORY_CONFIG).map(([key, config]) => (
                              <SelectItem key={key} value={key} className="text-xs">
                                <div className="flex items-center gap-2">
                                  <config.icon className="h-3 w-3" />
                                  {config.label}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button size="sm" variant="ghost" onClick={() => setGeneratedContent('')}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {/* Generated Content Preview */}
                    <ScrollArea className="flex-1">
                      <div className="p-6 prose prose-sm dark:prose-invert max-w-none prose-headings:text-foreground prose-headings:font-semibold prose-headings:border-b prose-headings:pb-2 prose-headings:mb-4 prose-h1:text-2xl prose-h2:text-xl prose-h3:text-lg prose-p:my-3 prose-ul:my-3 prose-li:my-1 prose-table:border prose-th:bg-muted prose-th:p-2 prose-td:p-2 prose-td:border prose-code:text-primary prose-pre:bg-muted prose-pre:border">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {generatedContent}
                        </ReactMarkdown>
                      </div>
                    </ScrollArea>
                  </>
                ) : selectedFile ? (
                  <>
                    {/* File Editor Header */}
                    <div className="flex items-center justify-between border-b border-border px-4 py-2 bg-background/50">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium text-sm">{selectedFile.name}</span>
                        {hasUnsavedChanges && (
                          <Badge variant="outline" className="text-xs text-orange-500 border-orange-500/50">
                            Unsaved
                          </Badge>
                        )}
                      </div>
                      <Button
                        size="sm"
                        onClick={saveFile}
                        disabled={!hasUnsavedChanges || isSaving}
                      >
                        <Save className="h-4 w-4 mr-1" />
                        {isSaving ? 'Saving...' : 'Save'}
                      </Button>
                    </div>

                    <div className="flex-1 flex flex-col overflow-hidden">
                      {/* AI Summary Card */}
                      {documentSummary && (
                        <div className="border-b border-border p-4 bg-background/50">
                          <AISummaryCard
                            summary={documentSummary}
                            documentName={selectedFile.name}
                          />
                        </div>
                      )}

                      {/* Document Content Editor - Full Height */}
                      <div className="flex-1 flex flex-col overflow-hidden">
                        <Textarea
                          value={fileContent}
                          onChange={(e) => setFileContent(e.target.value)}
                          className="flex-1 h-full resize-none border-0 font-mono text-sm focus-visible:ring-0 p-4"
                          placeholder="Start writing your document..."
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-muted-foreground p-8">
                    <div className="text-center max-w-md">
                      <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-muted to-muted/50 flex items-center justify-center mx-auto mb-4 ring-4 ring-muted/50">
                        <BookOpen className="h-10 w-10 opacity-60" />
                      </div>
                      <h4 className="font-semibold mb-2 text-base">No Document Selected</h4>
                      <p className="text-sm text-muted-foreground mb-6">
                        Choose a file from the sidebar, create from a template, or use the AI assistant to generate new documentation.
                      </p>
                      
                      <div className="flex items-center justify-center gap-2 mb-6">
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => createFromTemplate(activeCategory)}
                        >
                          <Plus className="h-4 w-4 mr-1" />
                          Create {CATEGORY_CONFIG[activeCategory]?.label}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setIsNewFileDialogOpen(true)}
                        >
                          <FileText className="h-4 w-4 mr-1" />
                          Browse Templates
                        </Button>
                      </div>

                      {/* Feature Highlights */}
                      <div className="bg-muted/50 rounded-lg p-4 text-left space-y-2">
                        <p className="text-xs font-semibold text-foreground mb-3">Available Document Types</p>
                        <div className="grid grid-cols-2 gap-2">
                          {Object.entries(CATEGORY_CONFIG).map(([key, config]) => (
                            <div
                              key={key}
                              className={cn(
                                "flex items-center gap-2 text-xs p-2 rounded-md transition-colors cursor-pointer hover:bg-background",
                                activeCategory === key && "bg-background border border-primary/20"
                              )}
                              onClick={() => setActiveCategory(key as KBCategory)}
                            >
                              <config.icon className="h-3.5 w-3.5 text-muted-foreground" />
                              <span className="text-foreground font-medium">{config.label}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
        </div>

        {/* RIGHT PANEL - Contextual Actions */}
        <ContextualActionsPanel
          category={activeCategory}
          documentName={selectedFile?.name}
          documentSummary={documentSummary}
          isLoading={isGenerating}
          onAction={handleContextualAction}
          onChatMessage={handleSendMessage}
        />
      </div>
    </div>
  );
};

export default KnowledgeBase;
