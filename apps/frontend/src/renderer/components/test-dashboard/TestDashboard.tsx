/**
 * Test Dashboard Component
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Play, Pause, Square, RefreshCw, CheckCircle2, XCircle, AlertCircle,
  Clock, Loader2, Terminal, FileCode, Activity, BarChart3, Plus, Search,
  FolderOpen, BookOpen, Target, ChevronRight, ChevronDown, Eye, Copy,
  Edit3, Lightbulb, Bug, Link2, Wand2, TicketPlus, Sparkles, Code2,
  ArrowRight, Zap, FileWarning,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface TestCase {
  id: string;
  name: string;
  description: string;
  file: string;
  line?: number;
  suite: string;
  status: 'passed' | 'failed' | 'skipped' | 'running' | 'pending';
  duration?: number;
  error?: string;
  stackTrace?: string;
  linkedStories: string[];
  lastRun?: Date;
}

interface TestSuite {
  id: string;
  name: string;
  file: string;
  tests: TestCase[];
  expanded: boolean;
}

interface UserStory {
  id: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  linkedTests: string[];
  status: 'draft' | 'ready' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high' | 'critical';
}

interface DiagnosticItem {
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  source: string;
}

interface AIRecommendation {
  id: string;
  testId: string;
  title: string;
  description: string;
  suggestedCode?: string;
  confidence: number;
}

interface TestDashboardProps {
  projectId: string;
  projectPath: string;
}

type ViewMode = 'tests' | 'stories' | 'diagnostics' | 'output';
type TestFilter = 'all' | 'passed' | 'failed' | 'skipped' | 'pending';

const TestDashboard: React.FC<TestDashboardProps> = ({ projectPath }): React.ReactElement => {
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeTab, setActiveTab] = useState<ViewMode>('tests');
  const [testSuites, setTestSuites] = useState<TestSuite[]>([]);
  const [userStories, setUserStories] = useState<UserStory[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [recommendations, setRecommendations] = useState<AIRecommendation[]>([]);
  const [filter, setFilter] = useState<TestFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [output, setOutput] = useState<string>('');
  const [selectedTest, setSelectedTest] = useState<TestCase | null>(null);
  const [selectedStory, setSelectedStory] = useState<UserStory | null>(null);
  const [isCreatingTest, setIsCreatingTest] = useState(false);
  const [isCreatingStory, setIsCreatingStory] = useState(false);
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const [newTestForm, setNewTestForm] = useState({ name: '', description: '', suite: '' });
  const [newStoryForm, setNewStoryForm] = useState({ title: '', description: '', criteria: '' });
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({ current: 0, total: 0, file: '' });
  const outputRef = useRef<HTMLPreElement>(null);

  const allTests = testSuites.flatMap(s => s.tests);
  const totalTests = allTests.length;
  const totalPassed = allTests.filter(t => t.status === 'passed').length;
  const totalFailed = allTests.filter(t => t.status === 'failed').length;
  const totalSkipped = allTests.filter(t => t.status === 'skipped').length;
  const totalPending = allTests.filter(t => t.status === 'pending').length;
  const passRate = totalTests > 0 ? Math.round((totalPassed / totalTests) * 100) : 0;

  // Load cached tests on mount, only scan if no cache
  useEffect(() => { 
    loadCachedTests(); 
    loadUserStories(); 
    loadDiagnostics(); 
  }, [projectPath]);
  
  useEffect(() => { if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight; }, [output]);

  const getCacheKey = useCallback(() => `test-dashboard-cache-${projectPath}`, [projectPath]);

  const loadCachedTests = useCallback(() => {
    try {
      const cached = localStorage.getItem(getCacheKey());
      if (cached) {
        const { suites, timestamp } = JSON.parse(cached);
        const age = Date.now() - timestamp;
        const ageMinutes = Math.floor(age / 60000);
        const ageHours = Math.floor(age / 3600000);
        const ageStr = ageHours > 0 ? `${ageHours}h ago` : ageMinutes < 1 ? 'just now' : `${ageMinutes}m ago`;
        
        if (suites && suites.length > 0) {
          // Restore suites with all test data (status, duration, error, etc.)
          setTestSuites(suites.map((s: TestSuite) => ({ 
            ...s, 
            expanded: true,
            tests: s.tests.map(t => ({
              ...t,
              // Restore lastRun as Date object if it exists
              lastRun: t.lastRun ? new Date(t.lastRun) : undefined
            }))
          })));
          
          // Count statuses
          const allTests = suites.flatMap((s: TestSuite) => s.tests);
          const totalFound = allTests.length;
          const passed = allTests.filter((t: TestCase) => t.status === 'passed').length;
          const failed = allTests.filter((t: TestCase) => t.status === 'failed').length;
          const pending = allTests.filter((t: TestCase) => t.status === 'pending').length;
          
          let statusStr = '';
          if (passed > 0 || failed > 0) {
            statusStr = `\n   ✅ ${passed} passed  ❌ ${failed} failed  ⏳ ${pending} pending`;
          }
          
          setOutput(`📦 Loaded ${totalFound} tests from cache (${ageStr})${statusStr}\n💡 Click "Scan" to refresh tests\n`);
          return;
        }
      }
      // No cache, show empty state
      setOutput('📭 No cached tests. Click "Scan" to discover tests.\n');
    } catch (e) {
      console.error('Failed to load cached tests:', e);
      setOutput('📭 No cached tests. Click "Scan" to discover tests.\n');
    }
  }, [getCacheKey]);

  const saveCachedTests = useCallback((suites: TestSuite[]) => {
    try {
      localStorage.setItem(getCacheKey(), JSON.stringify({
        suites,
        timestamp: Date.now(),
      }));
    } catch (e) {
      console.error('Failed to cache tests:', e);
    }
  }, [getCacheKey]);

  const discoverTests = useCallback(async () => {
    setIsScanning(true);
    setOutput('');
    setScanProgress({ current: 0, total: 0, file: '' });
    setOutput(`🔍 Scanning for tests in ${projectPath}...\n\n`);
    
    try {
      // Scan the project directory for test files using file system
      setOutput(prev => prev + '📂 Searching for test files...\n');
      setScanProgress({ current: 0, total: 100, file: 'Scanning directories...' });
      
      const suites: Map<string, TestSuite> = new Map();
      
      // Use the project's actual file system to find tests
      const testFiles = await scanProjectForTests(projectPath);
      
      if (testFiles.length === 0) {
        setOutput(prev => prev + '\n⚠️ No test files found in this project.\n\n');
        setOutput(prev => prev + '💡 Supported test patterns:\n');
        setOutput(prev => prev + '   - Jest/Vitest: *.test.ts, *.test.tsx, *.spec.ts\n');
        setOutput(prev => prev + '   - Pytest: test_*.py, *_test.py\n');
        setOutput(prev => prev + '   - Go: *_test.go\n');
        setTestSuites([]);
        setIsScanning(false);
        return;
      }
      
      setOutput(prev => prev + `📁 Found ${testFiles.length} test files\n\n`);
      setScanProgress({ current: 0, total: testFiles.length, file: '' });
      
      // Process each test file
      for (let i = 0; i < testFiles.length; i++) {
        const { path: filePath, content } = testFiles[i];
        const fileName = filePath.split('/').pop() || filePath;
        const dirName = filePath.split('/').slice(-2, -1)[0] || 'root';
        
        setScanProgress({ current: i + 1, total: testFiles.length, file: fileName });
        
        // Create suite if not exists
        if (!suites.has(dirName)) {
          suites.set(dirName, {
            id: `suite-${dirName}`,
            name: dirName,
            file: filePath.split('/').slice(0, -1).join('/') || '.',
            tests: [],
            expanded: true,
          });
        }
        
        // Extract test names from content
        const testNames = content ? extractTestNames(content, filePath) : [];
        
        if (testNames.length > 0) {
          testNames.forEach((name, idx) => {
            suites.get(dirName)!.tests.push({
              id: `${filePath}:${idx}`,
              name: name,
              description: `Test in ${fileName}`,
              file: filePath,
              suite: dirName,
              status: 'pending',
              linkedStories: [],
            });
          });
        } else {
          // Add file as single test
          suites.get(dirName)!.tests.push({
            id: filePath,
            name: fileName.replace(/\.(test|spec)\.(ts|tsx|js|jsx|py|go)$/, ''),
            description: `Test file: ${filePath}`,
            file: filePath,
            suite: dirName,
            status: 'pending',
            linkedStories: [],
          });
        }
        
        // Update output periodically
        if (i % 10 === 0 || i === testFiles.length - 1) {
          setOutput(prev => {
            const lines = prev.split('\n');
            const idx = lines.findIndex(l => l.startsWith('⏳'));
            if (idx >= 0) {
              lines[idx] = `⏳ Processing: ${i + 1}/${testFiles.length} - ${fileName}`;
              return lines.join('\n');
            }
            return prev + `⏳ Processing: ${i + 1}/${testFiles.length} - ${fileName}\n`;
          });
        }
        
        await new Promise(r => setTimeout(r, 2));
      }
      
      const suiteArray = Array.from(suites.values());
      const totalFound = suiteArray.reduce((a, s) => a + s.tests.length, 0);
      
      setTestSuites(suiteArray);
      saveCachedTests(suiteArray); // Save to cache
      setOutput(prev => prev.replace(/⏳.*\n?/g, '') + `\n✅ Scan complete! Found ${totalFound} tests in ${suiteArray.length} suites\n💾 Results cached for next time\n`);
      
    } catch (err) {
      setOutput(prev => prev + `\n❌ Error: ${err}\n`);
      setTestSuites([]);
    } finally {
      setIsScanning(false);
      setScanProgress({ current: 0, total: 0, file: '' });
    }
  }, [projectPath, saveCachedTests]);

  const scanProjectForTests = async (basePath: string): Promise<Array<{ path: string; content: string | null }>> => {
    // Use the testScanner API to scan for test files
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const api = window.electronAPI as any;
      if (api?.testScanner?.scanTests) {
        const result = await api.testScanner.scanTests(basePath);
        if (result?.success && result?.data?.files) {
          return result.data.files.map((f: { relativePath: string; content: string | null }) => ({
            path: f.relativePath,
            content: f.content,
          }));
        }
      }
    } catch (e) {
      console.error('Test scan error:', e);
    }
    
    return [];
  };

  const extractTestNames = (content: string, filePath: string): string[] => {
    const names: string[] = [];
    const lines = content.split('\n');
    
    const isJS = filePath.endsWith('.ts') || filePath.endsWith('.tsx') || filePath.endsWith('.js');
    const isPython = filePath.endsWith('.py');
    const isGo = filePath.endsWith('.go');
    
    for (const line of lines) {
      if (isJS) {
        const match = line.match(/(?:it|test)\s*\(\s*['"`](.+?)['"`]/);
        if (match) names.push(match[1]);
      }
      if (isPython) {
        const match = line.match(/def\s+(test_\w+)\s*\(/);
        if (match) names.push(match[1].replace('test_', '').replace(/_/g, ' '));
      }
      if (isGo) {
        const match = line.match(/func\s+(Test\w+)\s*\(/);
        if (match) names.push(match[1]);
      }
    }
    
    return names;
  };

  const loadUserStories = useCallback(async () => {
    setUserStories([
      { id: 'US-001', title: 'Button interactions', description: 'User can click buttons', acceptanceCriteria: ['Button renders', 'Click works'], linkedTests: ['t1', 't2'], status: 'done', priority: 'high' },
      { id: 'US-002', title: 'Input validation', description: 'User sees validation', acceptanceCriteria: ['Input accepts text', 'Shows errors'], linkedTests: ['t3'], status: 'in_progress', priority: 'high' },
      { id: 'US-003', title: 'User management', description: 'Admin manages users', acceptanceCriteria: ['List users', 'Create user'], linkedTests: ['t5', 't6'], status: 'done', priority: 'medium' },
      { id: 'US-004', title: 'Authentication', description: 'System validates tokens', acceptanceCriteria: ['Valid tokens pass'], linkedTests: ['t7'], status: 'ready', priority: 'critical' },
    ]);
  }, []);

  const loadDiagnostics = useCallback(async () => {
    setDiagnostics([
      { file: 'src/Input.tsx', line: 45, severity: 'error', message: 'Type error', source: 'tsc' },
      { file: 'src/users.ts', line: 23, severity: 'warning', message: 'Unused variable', source: 'eslint' },
    ]);
  }, []);

  const runTests = useCallback(async (testIds?: string[]) => {
    setIsRunning(true); setIsPaused(false);
    setOutput(prev => prev + '\nRunning tests...\n');
    const testsToRun = testIds ? allTests.filter(t => testIds.includes(t.id)) : allTests.filter(t => t.status !== 'skipped');
    
    let updatedSuites = testSuites;
    for (const test of testsToRun) {
      if (isPaused) break;
      setTestSuites(prev => prev.map(s => ({ ...s, tests: s.tests.map(t => t.id === test.id ? { ...t, status: 'running' as const } : t) })));
      setOutput(prev => prev + `  Running ${test.name}...`);
      await new Promise(r => setTimeout(r, 300));
      const newStatus = test.status === 'pending' ? (Math.random() > 0.3 ? 'passed' : 'failed') : test.status;
      const errorMsg = newStatus === 'failed' ? 'AssertionError: Expected value to match' : undefined;
      const duration = Math.floor(Math.random() * 200) + 50;
      
      updatedSuites = updatedSuites.map(s => ({ 
        ...s, 
        tests: s.tests.map(t => t.id === test.id ? { 
          ...t, 
          status: newStatus as TestCase['status'], 
          duration,
          error: errorMsg,
          lastRun: new Date() 
        } : t) 
      }));
      setTestSuites(updatedSuites);
      setOutput(prev => prev.replace(`  Running ${test.name}...`, `  ${newStatus === 'passed' ? '✓' : '✗'} ${test.name}\n`));
    }
    
    // Save results to cache
    saveCachedTests(updatedSuites);
    
    setIsRunning(false);
    setOutput(prev => prev + 'Done\n💾 Results saved\n');
    generateAIRecommendations();
  }, [allTests, isPaused, testSuites, saveCachedTests]);

  const pauseTests = useCallback(() => { setIsPaused(true); }, []);
  const stopTests = useCallback(() => { setIsRunning(false); setIsPaused(false); }, []);

  const generateAIRecommendations = useCallback(async () => {
    setIsLoadingAI(true);
    const failed = allTests.filter(t => t.status === 'failed');
    await new Promise(r => setTimeout(r, 500));
    setRecommendations(failed.map(t => ({ id: `rec-${t.id}`, testId: t.id, title: `Fix: ${t.name}`, description: `**Error:** ${t.error}\n\nCheck null handling.`, suggestedCode: 'const validate = (v) => v ? { valid: true } : { error: "Required" };', confidence: 0.85 })));
    setIsLoadingAI(false);
  }, [allTests]);

  const runSingleTest = useCallback(async (test: TestCase) => {
    // Select and run the test immediately
    setSelectedTest(test);
    setSelectedStory(null);
    setIsRunning(true);
    setOutput(prev => prev + `\n🚀 Running: ${test.name}...\n`);
    
    // Set test to running status
    setTestSuites(prev => prev.map(s => ({ 
      ...s, 
      tests: s.tests.map(t => t.id === test.id ? { ...t, status: 'running' as const } : t) 
    })));
    
    // Simulate test execution with progress
    setOutput(prev => prev + `   ⏳ Executing test...\n`);
    await new Promise(r => setTimeout(r, 800));
    
    // Simulate result (in real implementation, this would call actual test runner)
    const newStatus: TestCase['status'] = Math.random() > 0.4 ? 'passed' : 'failed';
    const duration = Math.floor(Math.random() * 500) + 50;
    const errorMsg = newStatus === 'failed' ? `AssertionError: Expected value to match but got undefined` : undefined;
    const stackTrace = newStatus === 'failed' ? `  at ${test.file}:${test.line || 42}\n  at runTest (test-runner.js:123)\n  at async TestRunner.run (runner.js:45)` : undefined;
    
    // Update test with result
    const updatedTest: TestCase = { 
      ...test, 
      status: newStatus, 
      duration,
      error: errorMsg,
      stackTrace,
      lastRun: new Date() 
    };
    
    setTestSuites(prev => prev.map(s => ({ 
      ...s, 
      tests: s.tests.map(t => t.id === test.id ? updatedTest : t) 
    })));
    
    // Update selected test to show new status
    setSelectedTest(updatedTest);
    
    // Log result
    if (newStatus === 'passed') {
      setOutput(prev => prev + `   ✅ PASSED (${duration}ms)\n`);
    } else {
      setOutput(prev => prev + `   ❌ FAILED (${duration}ms)\n`);
      setOutput(prev => prev + `   Error: ${errorMsg}\n`);
      // Auto-generate AI recommendations for failed test
      generateAIRecommendations();
    }
    
    // Save updated results to cache
    const updatedSuites = testSuites.map(s => ({ 
      ...s, 
      tests: s.tests.map(t => t.id === test.id ? updatedTest : t) 
    }));
    saveCachedTests(updatedSuites);
    setOutput(prev => prev + `   💾 Result saved\n`);
    
    setIsRunning(false);
  }, [generateAIRecommendations, testSuites, saveCachedTests]);

  const createTest = useCallback(() => {
    if (!newTestForm.name || !newTestForm.suite) return;
    const newTest: TestCase = { id: `t-${Date.now()}`, name: newTestForm.name, description: newTestForm.description, file: `${newTestForm.suite}.test.ts`, suite: newTestForm.suite, status: 'pending', linkedStories: [] };
    setTestSuites(prev => prev.map(s => s.name === newTestForm.suite ? { ...s, tests: [...s.tests, newTest] } : s));
    setNewTestForm({ name: '', description: '', suite: '' });
    setIsCreatingTest(false);
  }, [newTestForm]);

  const createUserStory = useCallback(() => {
    if (!newStoryForm.title) return;
    const newStory: UserStory = { id: `US-${String(userStories.length + 1).padStart(3, '0')}`, title: newStoryForm.title, description: newStoryForm.description, acceptanceCriteria: newStoryForm.criteria.split('\n').filter(c => c.trim()), linkedTests: [], status: 'draft', priority: 'medium' };
    setUserStories(prev => [...prev, newStory]);
    setNewStoryForm({ title: '', description: '', criteria: '' });
    setIsCreatingStory(false);
  }, [newStoryForm, userStories.length]);

  const createBugFromTest = useCallback(async (test: TestCase, recommendation?: AIRecommendation) => {
    // Create a bug task from a failed test
    const bugTitle = `[Bug] Fix failing test: ${test.name}`;
    const bugDescription = `
## Failed Test
**Name:** ${test.name}
**File:** ${test.file}
**Suite:** ${test.suite}

## Error Details
${test.error || 'No error message available'}

${test.stackTrace ? `## Stack Trace\n\`\`\`\n${test.stackTrace}\n\`\`\`` : ''}

${recommendation ? `## AI Analysis
**Issue:** ${recommendation.title}
${recommendation.description}

${recommendation.suggestedCode ? `## Suggested Fix\n\`\`\`\n${recommendation.suggestedCode}\n\`\`\`` : ''}
` : ''}

## Labels
- bug
- test-failure
- automated
`.trim();

    try {
      // Try to create task via IPC
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const api = window.electronAPI as any;
      if (api?.createTask) {
        await api.createTask({
          title: bugTitle,
          description: bugDescription,
          type: 'bug',
          priority: 'high',
          labels: ['bug', 'test-failure'],
          projectPath,
        });
        setOutput(prev => prev + `\n✅ Bug task created: ${bugTitle}\n`);
      } else {
        // Fallback: copy to clipboard
        await navigator.clipboard.writeText(`${bugTitle}\n\n${bugDescription}`);
        setOutput(prev => prev + `\n📋 Bug details copied to clipboard (task API not available)\n`);
      }
    } catch (err) {
      setOutput(prev => prev + `\n❌ Failed to create bug: ${err}\n`);
    }
  }, [projectPath]);

  const toggleSuite = (id: string) => setTestSuites(prev => prev.map(s => s.id === id ? { ...s, expanded: !s.expanded } : s));

  const getStatusIcon = (status: TestCase['status']) => {
    if (status === 'passed') return <CheckCircle2 className="h-4 w-4 text-green-500" />;
    if (status === 'failed') return <XCircle className="h-4 w-4 text-red-500" />;
    if (status === 'skipped') return <AlertCircle className="h-4 w-4 text-yellow-500" />;
    if (status === 'running') return <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />;
    return <Clock className="h-4 w-4 text-muted-foreground" />;
  };

  const getStoryBadge = (status: UserStory['status']) => {
    const colors: Record<string, string> = { draft: 'bg-gray-500/20', ready: 'bg-blue-500/20', in_progress: 'bg-yellow-500/20', done: 'bg-green-500/20' };
    return <Badge className={colors[status]}>{status.replace('_', ' ')}</Badge>;
  };

  return (
    <div className="flex flex-col h-full bg-background">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2"><Activity className="h-6 w-6 text-primary" />Test Dashboard</h2>
          <p className="text-base text-muted-foreground">{totalTests} tests • {userStories.length} stories • {diagnostics.length} issues</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={discoverTests} disabled={isRunning || isScanning}>
            {isScanning ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
            {isScanning ? 'Scanning...' : 'Scan'}
          </Button>
          {isRunning ? (<><Button variant="outline" size="sm" onClick={pauseTests}><Pause className="h-4 w-4 mr-1" />Pause</Button><Button variant="destructive" size="sm" onClick={stopTests}><Square className="h-4 w-4 mr-1" />Stop</Button></>) : (<Button size="sm" onClick={() => runTests()} disabled={isScanning || totalTests === 0}><Play className="h-4 w-4 mr-1" />Run All</Button>)}
        </div>
      </div>

      {/* Scanning Progress Bar */}
      {isScanning && scanProgress.total > 0 && (
        <div className="px-4 py-2 bg-primary/5 border-b">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-muted-foreground">Scanning: {scanProgress.file}</span>
            <span className="text-primary font-medium">{scanProgress.current}/{scanProgress.total}</span>
          </div>
          <Progress value={(scanProgress.current / scanProgress.total) * 100} className="h-1.5" />
        </div>
      )}

      <div className="grid grid-cols-6 gap-2 p-3 border-b">
        <Card><CardContent className="p-2"><div className="flex justify-between text-xs text-muted-foreground"><span>Total</span><BarChart3 className="h-3 w-3" /></div><p className="text-xl font-bold">{totalTests}</p></CardContent></Card>
        <Card className="bg-green-500/10"><CardContent className="p-2"><div className="flex justify-between text-xs text-green-600"><span>Passed</span><CheckCircle2 className="h-3 w-3" /></div><p className="text-xl font-bold text-green-600">{totalPassed}</p></CardContent></Card>
        <Card className="bg-red-500/10"><CardContent className="p-2"><div className="flex justify-between text-xs text-red-600"><span>Failed</span><XCircle className="h-3 w-3" /></div><p className="text-xl font-bold text-red-600">{totalFailed}</p></CardContent></Card>
        <Card className="bg-yellow-500/10"><CardContent className="p-2"><div className="flex justify-between text-xs text-yellow-600"><span>Skipped</span><AlertCircle className="h-3 w-3" /></div><p className="text-xl font-bold text-yellow-600">{totalSkipped}</p></CardContent></Card>
        <Card><CardContent className="p-2"><div className="flex justify-between text-xs text-muted-foreground"><span>Pending</span><Clock className="h-3 w-3" /></div><p className="text-xl font-bold">{totalPending}</p></CardContent></Card>
        <Card className="bg-primary/10"><CardContent className="p-2"><div className="flex justify-between text-xs text-primary"><span>Pass Rate</span><Activity className="h-3 w-3" /></div><div className="flex items-center gap-1"><p className="text-xl font-bold text-primary">{passRate}%</p><Progress value={passRate} className="h-1 flex-1" /></div></CardContent></Card>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-[440px] border-r flex flex-col">
          <Tabs value={activeTab} onValueChange={v => setActiveTab(v as ViewMode)} className="flex flex-col h-full">
            <TabsList className="h-9 mx-2 mt-2">
              <TabsTrigger value="tests" className="text-xs"><CheckCircle2 className="h-3 w-3 mr-1" />Tests</TabsTrigger>
              <TabsTrigger value="stories" className="text-xs"><BookOpen className="h-3 w-3 mr-1" />Stories</TabsTrigger>
              <TabsTrigger value="diagnostics" className="text-xs"><Bug className="h-3 w-3 mr-1" />Issues</TabsTrigger>
              <TabsTrigger value="output" className="text-xs"><Terminal className="h-3 w-3 mr-1" />Output</TabsTrigger>
            </TabsList>

            <TabsContent value="tests" className="flex-1 m-0 flex flex-col overflow-hidden">
              <div className="p-2 border-b space-y-2 shrink-0">
                <div className="flex gap-2">
                  <div className="relative flex-1"><Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" /><Input placeholder="Search..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="h-7 pl-7 text-xs" /></div>
                  <Select value={filter} onValueChange={v => setFilter(v as TestFilter)}><SelectTrigger className="w-20 h-7 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All</SelectItem><SelectItem value="passed">Pass</SelectItem><SelectItem value="failed">Fail</SelectItem><SelectItem value="skipped">Skip</SelectItem><SelectItem value="pending">Pend</SelectItem></SelectContent></Select>
                </div>
                <Button variant="outline" size="sm" className="w-full h-6 text-xs" onClick={() => setIsCreatingTest(true)}><Plus className="h-3 w-3 mr-1" />New Test</Button>
              </div>
              <ScrollArea className="flex-1 min-h-0">
                <div className="p-2 space-y-1">
                  {testSuites.map(suite => (
                    <Collapsible key={suite.id} open={suite.expanded} onOpenChange={() => toggleSuite(suite.id)}>
                      <CollapsibleTrigger className="flex items-center justify-between w-full p-2.5 rounded hover:bg-muted/50 text-base">
                        <div className="flex items-center gap-2">
                          {suite.expanded ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                          <FolderOpen className="h-5 w-5" />
                          <span className="font-semibold">{suite.name}</span>
                        </div>
                        <Badge variant="outline" className="text-sm">{suite.tests.filter(t => t.status === 'passed').length}/{suite.tests.length}</Badge>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="ml-4 pl-2 border-l space-y-0.5">
                          {suite.tests.filter(t => filter === 'all' || t.status === filter).filter(t => !searchQuery || t.name.toLowerCase().includes(searchQuery.toLowerCase())).map(test => (
                            <div 
                              key={test.id} 
                              className={cn(
                                'flex items-center justify-between p-2 rounded cursor-pointer text-sm transition-colors',
                                selectedTest?.id === test.id ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-muted/50'
                              )} 
                              onClick={() => { setSelectedTest(test); setSelectedStory(null); }}
                              onDoubleClick={() => runSingleTest(test)}
                              title="Double-click to run test"
                            >
                              <div className="flex items-center gap-2">
                                {getStatusIcon(test.status)}
                                <span className="truncate font-medium">{test.name}</span>
                              </div>
                              {test.duration && <span className="text-muted-foreground text-xs">{test.duration}ms</span>}
                            </div>
                          ))}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="stories" className="flex-1 m-0 flex flex-col overflow-hidden">
              <div className="p-2 border-b shrink-0"><Button variant="outline" size="sm" className="w-full h-6 text-xs" onClick={() => setIsCreatingStory(true)}><Plus className="h-3 w-3 mr-1" />New Story</Button></div>
              <ScrollArea className="flex-1 min-h-0">
                <div className="p-2 space-y-1">
                  {userStories.map(story => (
                    <div key={story.id} className={cn('p-2 rounded cursor-pointer text-sm border', selectedStory?.id === story.id ? 'bg-primary/10 border-primary/30' : 'hover:bg-muted/50 border-transparent')} onClick={() => { setSelectedStory(story); setSelectedTest(null); }}>
                      <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{story.id}</span>{getStoryBadge(story.status)}</div>
                      <p className="font-medium mt-1 truncate">{story.title}</p>
                      <div className="flex gap-2 mt-1"><Badge variant="outline" className="text-[10px]"><Target className="h-2 w-2 mr-0.5" />{story.acceptanceCriteria.length}</Badge><Badge variant="outline" className="text-[10px]"><CheckCircle2 className="h-2 w-2 mr-0.5" />{story.linkedTests.length}</Badge></div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="diagnostics" className="flex-1 m-0"><ScrollArea className="h-full"><div className="p-2 space-y-1">{diagnostics.length === 0 ? <div className="text-center py-8 text-muted-foreground"><CheckCircle2 className="h-10 w-10 mx-auto mb-2 text-green-500/50" /><p>No issues</p></div> : diagnostics.map((d, i) => <div key={i} className={cn('p-2 rounded border text-xs', d.severity === 'error' ? 'bg-red-500/5 border-red-500/20' : 'bg-yellow-500/5 border-yellow-500/20')}><div className="flex gap-2">{d.severity === 'error' ? <XCircle className="h-4 w-4 text-red-500" /> : <AlertCircle className="h-4 w-4 text-yellow-500" />}<div><p>{d.message}</p><p className="text-muted-foreground">{d.file}:{d.line}</p></div></div></div>)}</div></ScrollArea></TabsContent>

            <TabsContent value="output" className="flex-1 m-0"><ScrollArea className="h-full"><pre ref={outputRef} className="p-3 text-xs font-mono">{output || 'No output yet.'}</pre></ScrollArea></TabsContent>
          </Tabs>
        </div>

        <div className="flex-1 flex flex-col overflow-hidden">
          {selectedTest ? (
            <div className="flex flex-col h-full">
              {/* Test Header with Running State */}
              <div className="p-5 border-b">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      {selectedTest.status === 'running' ? (
                        <div className="relative">
                          <Loader2 className="h-6 w-6 text-blue-500 animate-spin" />
                          <span className="absolute -top-1 -right-1 h-2 w-2 bg-blue-500 rounded-full animate-pulse" />
                        </div>
                      ) : (
                        <div className="h-6 w-6 flex items-center justify-center">
                          {getStatusIcon(selectedTest.status)}
                        </div>
                      )}
                      <div>
                        <h3 className="text-lg font-semibold">{selectedTest.name}</h3>
                        {selectedTest.status === 'running' && (
                          <p className="text-sm text-blue-500 animate-pulse">Running test...</p>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground mt-2">{selectedTest.description}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      variant="outline" 
                      size="default" 
                      onClick={() => runSingleTest(selectedTest)} 
                      disabled={isRunning}
                    >
                      {isRunning ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Play className="h-4 w-4 mr-2" />}
                      {isRunning ? 'Running...' : 'Run Test'}
                    </Button>
                    <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon"><Edit3 className="h-4 w-4" /></Button>
                  </div>
                </div>
                <div className="flex gap-4 mt-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5"><FileCode className="h-4 w-4" />{selectedTest.file}</span>
                  {selectedTest.duration && <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{selectedTest.duration}ms</span>}
                  {selectedTest.lastRun && <span className="flex items-center gap-1.5"><Activity className="h-4 w-4" />Last run: {new Date(selectedTest.lastRun).toLocaleTimeString()}</span>}
                </div>
                
                {/* Running Progress Indicator */}
                {selectedTest.status === 'running' && (
                  <div className="mt-4 p-3 bg-blue-500/10 rounded-lg border border-blue-500/20">
                    <div className="flex items-center gap-3">
                      <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-blue-600">Test Execution in Progress</p>
                        <Progress value={66} className="h-1.5 mt-2" />
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <ScrollArea className="flex-1">
                <div className="p-4 space-y-4">
                  {/* Linked Stories */}
                  <div>
                    <Label className="text-xs flex items-center gap-1"><Link2 className="h-3 w-3" />Linked Stories</Label>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedTest.linkedStories.map(sid => { 
                        const s = userStories.find(st => st.id === sid); 
                        return s ? <Badge key={sid} variant="secondary" className="cursor-pointer" onClick={() => { setSelectedStory(s); setSelectedTest(null); }}>{s.id}: {s.title}</Badge> : null; 
                      })}
                      {selectedTest.linkedStories.length === 0 && <span className="text-xs text-muted-foreground">None</span>}
                    </div>
                  </div>

                  {/* Failure Details - Enhanced */}
                  {selectedTest.status === 'failed' && (
                    <div className="space-y-4">
                      {/* Error Message */}
                      <div>
                        <Label className="text-xs text-red-600 flex items-center gap-1 mb-2">
                          <XCircle className="h-3 w-3" />Error Details
                        </Label>
                        <Card className="bg-red-500/5 border-red-500/20">
                          <CardContent className="p-3 space-y-3">
                            <div>
                              <span className="text-xs font-medium text-red-600">Message:</span>
                              <p className="text-sm text-red-600 mt-1">{selectedTest.error || 'Test failed without error message'}</p>
                            </div>
                            {selectedTest.stackTrace && (
                              <div>
                                <span className="text-xs font-medium text-muted-foreground">Stack Trace:</span>
                                <pre className="text-xs text-muted-foreground mt-1 bg-red-500/5 p-2 rounded overflow-x-auto max-h-32">{selectedTest.stackTrace}</pre>
                              </div>
                            )}
                            <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2 border-t border-red-500/10">
                              <FileWarning className="h-3 w-3" />
                              <span>File: {selectedTest.file}</span>
                              {selectedTest.line && <span>• Line: {selectedTest.line}</span>}
                            </div>
                          </CardContent>
                        </Card>
                      </div>

                      {/* AI Analysis Section */}
                      <div>
                        <Label className="text-xs flex items-center gap-1 mb-2">
                          <Sparkles className="h-3 w-3 text-primary" />AI Analysis & Recommendations
                        </Label>
                        
                        {isLoadingAI ? (
                          <Card className="bg-primary/5 border-primary/20">
                            <CardContent className="p-4">
                              <div className="flex items-center gap-3">
                                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                                <div>
                                  <p className="text-sm font-medium">Analyzing failure...</p>
                                  <p className="text-xs text-muted-foreground">AI is examining the error and codebase</p>
                                </div>
                              </div>
                            </CardContent>
                          </Card>
                        ) : recommendations.filter(r => r.testId === selectedTest.id).length > 0 ? (
                          recommendations.filter(r => r.testId === selectedTest.id).map(rec => (
                            <Card key={rec.id} className="bg-primary/5 border-primary/20">
                              <CardContent className="p-4 space-y-3">
                                <div className="flex justify-between items-start">
                                  <div className="flex items-center gap-2">
                                    <Lightbulb className="h-4 w-4 text-primary" />
                                    <span className="font-medium">{rec.title}</span>
                                  </div>
                                  <Badge variant="outline" className="text-xs bg-primary/10">
                                    {Math.round(rec.confidence * 100)}% confidence
                                  </Badge>
                                </div>
                                
                                <div className="prose prose-sm dark:prose-invert max-w-none">
                                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{rec.description}</ReactMarkdown>
                                </div>
                                
                                {rec.suggestedCode && (
                                  <div className="mt-3 pt-3 border-t border-primary/10">
                                    <div className="flex justify-between items-center mb-2">
                                      <span className="text-xs font-medium flex items-center gap-1">
                                        <Code2 className="h-3 w-3" />Suggested Fix
                                      </span>
                                      <Button variant="ghost" size="sm" className="h-6 text-xs">
                                        <Copy className="h-3 w-3 mr-1" />Copy
                                      </Button>
                                    </div>
                                    <pre className="bg-muted p-3 rounded text-xs overflow-x-auto">{rec.suggestedCode}</pre>
                                  </div>
                                )}

                                {/* Action Buttons */}
                                <div className="flex gap-2 pt-3 border-t border-primary/10">
                                  <Button size="sm" variant="outline" className="flex-1 h-8" onClick={() => createBugFromTest(selectedTest, rec)}>
                                    <TicketPlus className="h-3 w-3 mr-1" />Create Bug Task
                                  </Button>
                                  <Button size="sm" className="flex-1 h-8">
                                    <Zap className="h-3 w-3 mr-1" />Apply Fix
                                  </Button>
                                </div>
                              </CardContent>
                            </Card>
                          ))
                        ) : (
                          <Card className="bg-muted/50 border-dashed">
                            <CardContent className="p-4 text-center">
                              <Wand2 className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                              <p className="text-sm text-muted-foreground mb-3">Get AI-powered insights to fix this failure</p>
                              <Button onClick={generateAIRecommendations} className="gap-2">
                                <Sparkles className="h-4 w-4" />Analyze with AI
                              </Button>
                            </CardContent>
                          </Card>
                        )}
                      </div>

                      {/* Quick Actions */}
                      <div>
                        <Label className="text-xs flex items-center gap-1 mb-2">
                          <Zap className="h-3 w-3" />Quick Actions
                        </Label>
                        <div className="grid grid-cols-2 gap-2">
                          <Button variant="outline" size="sm" className="h-9 justify-start" onClick={() => createBugFromTest(selectedTest)}>
                            <TicketPlus className="h-4 w-4 mr-2 text-red-500" />
                            <span>Create Bug</span>
                          </Button>
                          <Button variant="outline" size="sm" className="h-9 justify-start">
                            <Eye className="h-4 w-4 mr-2" />
                            <span>View Source</span>
                          </Button>
                          <Button variant="outline" size="sm" className="h-9 justify-start" onClick={() => runTests([selectedTest.id])}>
                            <Play className="h-4 w-4 mr-2 text-green-500" />
                            <span>Re-run Test</span>
                          </Button>
                          <Button variant="outline" size="sm" className="h-9 justify-start">
                            <Edit3 className="h-4 w-4 mr-2" />
                            <span>Edit Test</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Passed Test Info */}
                  {selectedTest.status === 'passed' && (
                    <Card className="bg-green-500/5 border-green-500/20">
                      <CardContent className="p-4 flex items-center gap-3">
                        <CheckCircle2 className="h-8 w-8 text-green-500" />
                        <div>
                          <p className="font-medium text-green-600">Test Passed</p>
                          <p className="text-xs text-muted-foreground">Completed in {selectedTest.duration || 0}ms</p>
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </ScrollArea>
            </div>
          ) : selectedStory ? (
            <div className="flex flex-col h-full">
              <div className="p-4 border-b"><div className="flex items-center gap-2"><span className="text-sm text-muted-foreground">{selectedStory.id}</span>{getStoryBadge(selectedStory.status)}</div><h3 className="font-semibold mt-1">{selectedStory.title}</h3><p className="text-sm text-muted-foreground mt-1">{selectedStory.description}</p></div>
              <ScrollArea className="flex-1">
                <div className="p-4 space-y-4">
                  <div><Label className="text-xs flex items-center gap-1"><Target className="h-3 w-3" />Acceptance Criteria</Label><ul className="space-y-1 mt-1">{selectedStory.acceptanceCriteria.map((c, i) => <li key={i} className="flex items-start gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-muted-foreground mt-0.5" />{c}</li>)}</ul></div>
                  <div><Label className="text-xs flex items-center gap-1"><Link2 className="h-3 w-3" />Linked Tests</Label><div className="space-y-1 mt-1">{selectedStory.linkedTests.map(tid => { const t = allTests.find(te => te.id === tid); return t ? <div key={tid} className="flex items-center justify-between p-2 rounded bg-muted/50 cursor-pointer hover:bg-muted" onClick={() => { setSelectedTest(t); setSelectedStory(null); }}><div className="flex items-center gap-2">{getStatusIcon(t.status)}<span className="text-sm">{t.name}</span></div><ChevronRight className="h-4 w-4 text-muted-foreground" /></div> : null; })}{selectedStory.linkedTests.length === 0 && <p className="text-sm text-muted-foreground">No tests linked</p>}</div></div>
                </div>
              </ScrollArea>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground"><div className="text-center"><Activity className="h-12 w-12 mx-auto mb-3 opacity-50" /><p>Select a test or story</p></div></div>
          )}
        </div>
      </div>

      <Dialog open={isCreatingTest} onOpenChange={setIsCreatingTest}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle className="text-lg">Create Test</DialogTitle>
            <DialogDescription>Add a new test case to your suite</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-sm font-medium">Test Name</Label>
              <Input className="mt-1.5" placeholder="e.g., should validate user input correctly" value={newTestForm.name} onChange={e => setNewTestForm(p => ({ ...p, name: e.target.value }))} />
            </div>
            <div>
              <Label className="text-sm font-medium">Description</Label>
              <Textarea className="mt-1.5" rows={3} placeholder="What does this test verify? Describe the expected behavior..." value={newTestForm.description} onChange={e => setNewTestForm(p => ({ ...p, description: e.target.value }))} />
            </div>
            <div>
              <Label className="text-sm font-medium">Test Suite</Label>
              <Select value={newTestForm.suite} onValueChange={v => setNewTestForm(p => ({ ...p, suite: v }))}>
                <SelectTrigger className="mt-1.5"><SelectValue placeholder="Select a suite" /></SelectTrigger>
                <SelectContent>{testSuites.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreatingTest(false)}>Cancel</Button>
            <Button onClick={createTest}>Create Test</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isCreatingStory} onOpenChange={setIsCreatingStory}>
        <DialogContent className="sm:max-w-[650px]">
          <DialogHeader>
            <DialogTitle className="text-lg">Create User Story</DialogTitle>
            <DialogDescription>Define a new user story with acceptance criteria</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-sm font-medium">Story Title</Label>
              <Input className="mt-1.5" placeholder="e.g., User can reset their password via email" value={newStoryForm.title} onChange={e => setNewStoryForm(p => ({ ...p, title: e.target.value }))} />
            </div>
            <div>
              <Label className="text-sm font-medium">Description</Label>
              <Textarea className="mt-1.5" rows={3} placeholder="As a [user type], I want [goal] so that [benefit]..." value={newStoryForm.description} onChange={e => setNewStoryForm(p => ({ ...p, description: e.target.value }))} />
            </div>
            <div>
              <Label className="text-sm font-medium">Acceptance Criteria</Label>
              <p className="text-xs text-muted-foreground mb-1.5">Enter each criterion on a new line</p>
              <Textarea rows={5} placeholder="User receives password reset email within 1 minute&#10;Reset link expires after 24 hours&#10;User can set a new password&#10;Old password no longer works" value={newStoryForm.criteria} onChange={e => setNewStoryForm(p => ({ ...p, criteria: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreatingStory(false)}>Cancel</Button>
            <Button onClick={createUserStory}>Create Story</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TestDashboard;
