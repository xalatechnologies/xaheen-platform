/**
 * Project Overview - Consolidated view with tabs
 * 
 * The main entry point showing project info and grouped functionality.
 * Contains:
 * - Overview tab (project dashboard)
 * - BMAD Specs tab
 * - Knowledge Base tab
 * - Data Management tab
 * - ERD Canvas tab
 */

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { 
  Compass, 
  Workflow, 
  FolderOpen, 
  Database, 
  GitBranch,
  FileText,
  Calendar,
  Users,
  Code,
} from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { useProjectStore } from '../stores/project-store';

// Import existing views (embedded as tabs)
import { BMADPage } from './BMADPage';
import { KnowledgeBase } from './knowledge-base/KnowledgeBase';
import DataManagement from './data-management/DataManagement';
import { ERDCanvas } from './erd-canvas/ERDCanvas';

export type ProjectOverviewTab = 'overview' | 'bmad' | 'knowledge-base' | 'data-management' | 'erd';

interface ProjectOverviewProps {
  defaultTab?: ProjectOverviewTab;
}

export function ProjectOverview({ defaultTab = 'overview' }: ProjectOverviewProps) {
  const { t } = useTranslation(['project', 'navigation']);
  const [activeTab, setActiveTab] = useState<ProjectOverviewTab>(defaultTab);
  
  const selectedProjectId = useProjectStore((state) => state.selectedProjectId);
  const projects = useProjectStore((state) => state.projects);
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  if (!selectedProject) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Select a project to view overview</p>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <Tabs 
        value={activeTab} 
        onValueChange={(v) => setActiveTab(v as ProjectOverviewTab)}
        className="h-full flex flex-col"
      >
        {/* Tab Navigation */}
        <div className="border-b px-4 pt-4">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="overview" className="gap-2">
              <Compass className="h-4 w-4" />
              Overview
            </TabsTrigger>
            <TabsTrigger value="bmad" className="gap-2">
              <Workflow className="h-4 w-4" />
              BMAD Specs
            </TabsTrigger>
            <TabsTrigger value="knowledge-base" className="gap-2">
              <FolderOpen className="h-4 w-4" />
              Knowledge Base
            </TabsTrigger>
            <TabsTrigger value="data-management" className="gap-2">
              <Database className="h-4 w-4" />
              Data Management
            </TabsTrigger>
            <TabsTrigger value="erd" className="gap-2">
              <Code className="h-4 w-4" />
              ERD Canvas
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-hidden">
          {/* Overview Tab - Project Dashboard */}
          <TabsContent value="overview" className="h-full p-6 overflow-auto bg-gradient-to-b from-background to-background/95">
            <div className="space-y-8">
              
              {/* System Status Bar */}
              <div className="flex items-center justify-between px-4 py-2 rounded-lg border border-border/30 bg-card/50 backdrop-blur-sm">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                    </span>
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      System Online
                    </span>
                  </div>
                  <span className="text-border">|</span>
                  <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
                    // PROJECT DASHBOARD
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-muted-foreground">[v2.0]</span>
                </div>
              </div>

              {/* Project Header - Hero Section */}
              <div className="relative overflow-hidden rounded-xl border border-primary/20 bg-gradient-to-br from-card via-card to-primary/5 p-8 shadow-lg shadow-primary/5 transition-all duration-500 hover:border-primary/40 hover:shadow-primary/10">
                <div className="absolute top-0 right-0 w-72 h-72 bg-primary/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
                <div className="absolute bottom-0 left-0 w-48 h-48 bg-primary/5 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2 pointer-events-none" />
                
                <div className="relative">
                  <div className="flex items-start justify-between mb-8">
                    <div>
                      <p className="text-xs font-mono uppercase tracking-widest text-primary/70 mb-2">
                        // ACTIVE PROJECT
                      </p>
                      <h1 className="text-4xl font-bold tracking-tight mb-3 bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text">
                        {selectedProject.name}
                      </h1>
                      <p className="text-muted-foreground font-mono text-sm flex items-center gap-2">
                        <span className="text-primary/50">&gt;</span>
                        {selectedProject.path}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Badge 
                        variant={selectedProject.autoBuildPath ? 'default' : 'outline'}
                        className={`text-sm px-4 py-1.5 font-mono uppercase tracking-wider transition-all duration-300 ${
                          selectedProject.autoBuildPath 
                            ? 'bg-green-500/10 text-green-500 border-green-500/30 hover:bg-green-500/20' 
                            : 'border-muted-foreground/30'
                        }`}
                      >
                        {selectedProject.autoBuildPath ? '● INITIALIZED' : '○ PENDING'}
                      </Badge>
                    </div>
                  </div>
                  
                  {/* Quick Info Grid */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-6 border-t border-border/30">
                    {[
                      { 
                        label: 'SOURCE', 
                        value: selectedProject.source || 'Local', 
                        icon: FileText,
                        prefix: '$'
                      },
                      { 
                        label: 'ADDED', 
                        value: selectedProject.createdAt 
                          ? new Date(selectedProject.createdAt).toLocaleDateString() 
                          : 'Unknown',
                        icon: Calendar,
                        prefix: '@'
                      },
                      { 
                        label: 'BRANCH', 
                        value: 'main',
                        icon: GitBranch,
                        prefix: '~'
                      },
                      { 
                        label: 'STATUS', 
                        value: 'Active',
                        icon: Users,
                        prefix: '→',
                        isStatus: true
                      },
                    ].map((item) => (
                      <div key={item.label} className="group">
                        <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground/60 mb-1.5 flex items-center gap-1.5">
                          <item.icon className="h-3 w-3" />
                          {item.label}
                        </p>
                        <p className={`text-lg font-semibold font-mono group-hover:text-primary transition-colors flex items-center gap-2 ${item.isStatus ? 'text-green-500' : ''}`}>
                          <span className="text-primary/40 text-sm">{item.prefix}</span>
                          {item.isStatus && (
                            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
                          )}
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div>
                <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-4 flex items-center gap-3">
                  <span className="text-primary">//</span>
                  PROJECT METRICS
                  <span className="flex-1 h-px bg-border/30 ml-2" />
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'DOCS', value: '--', icon: FileText, id: '[01]' },
                    { label: 'SPECS', value: '--', icon: Workflow, id: '[02]' },
                    { label: 'TASKS', value: '--', icon: Code, id: '[03]' },
                    { label: 'ROADMAP', value: '--', icon: Compass, id: '[04]' },
                  ].map((stat) => (
                    <div 
                      key={stat.label}
                      className="group relative overflow-hidden rounded-lg border border-primary/10 bg-card/80 p-5 transition-all duration-500 hover:border-primary/40 hover:shadow-lg hover:shadow-primary/5"
                    >
                      <div className="absolute top-0 right-0 w-20 h-20 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/15 transition-all duration-500" />
                      <div className="relative">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2 text-muted-foreground/60">
                            <stat.icon className="h-4 w-4" />
                            <span className="text-[10px] font-mono uppercase tracking-[0.15em]">{stat.label}</span>
                          </div>
                          <span className="text-[10px] font-mono text-primary/40">{stat.id}</span>
                        </div>
                        <p className="text-4xl font-bold tracking-tight font-mono group-hover:text-primary transition-colors">{stat.value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Actions */}
              <div>
                <h2 className="text-sm font-mono uppercase tracking-widest text-muted-foreground mb-4 flex items-center gap-3">
                  <span className="text-primary">//</span>
                  QUICK ACTIONS
                  <span className="flex-1 h-px bg-border/30 ml-2" />
                </h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'BMAD SPECS', tab: 'bmad', icon: Workflow, cmd: '$ specs' },
                    { label: 'KNOWLEDGE BASE', tab: 'knowledge-base', icon: FolderOpen, cmd: '$ kb' },
                    { label: 'DATA MGMT', tab: 'data-management', icon: Database, cmd: '$ data' },
                    { label: 'ERD CANVAS', tab: 'erd', icon: Code, cmd: '$ erd' },
                  ].map((action) => (
                    <button
                      key={action.label}
                      onClick={() => setActiveTab(action.tab as ProjectOverviewTab)}
                      className="group relative flex flex-col items-start gap-3 rounded-lg border border-primary/10 bg-card/80 p-4 text-left transition-all duration-500 hover:border-primary/40 hover:bg-primary/5 hover:shadow-lg hover:shadow-primary/5"
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/5 border border-primary/10 group-hover:bg-primary/10 group-hover:border-primary/20 transition-all">
                          <action.icon className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
                        </div>
                        <span className="text-[10px] font-mono text-primary/40 group-hover:text-primary/60 transition-colors">
                          {action.cmd}
                        </span>
                      </div>
                      <span className="text-xs font-mono uppercase tracking-wider">{action.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </TabsContent>

          {/* BMAD Tab */}
          <TabsContent value="bmad" className="h-full">
            <BMADPage projectId={selectedProject.id} />
          </TabsContent>

          {/* Knowledge Base Tab */}
          <TabsContent value="knowledge-base" className="h-full">
            <KnowledgeBase 
              projectId={selectedProject.id} 
              projectPath={selectedProject.path} 
            />
          </TabsContent>

          {/* Data Management Tab */}
          <TabsContent value="data-management" className="h-full">
            <DataManagement 
              projectId={selectedProject.id}
              projectPath={selectedProject.path}
            />
          </TabsContent>

          {/* ERD Canvas Tab */}
          <TabsContent value="erd" className="h-full">
            <ERDCanvas 
              projectId={selectedProject.id}
              projectPath={selectedProject.path}
            />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

