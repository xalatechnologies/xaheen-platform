import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen, Bot, Sparkles, Bell, Key, Zap, Github, Database } from 'lucide-react';
import { PageHeader } from '../PageHeader';
import { ScrollArea } from '../ui/scroll-area';
import { cn } from '../../lib/utils';
import { ProjectSelector } from './ProjectSelector';
import { ProjectSettingsContent, ProjectSettingsSection } from './ProjectSettingsContent';
import { useProjectStore } from '../../stores/project-store';

interface ProjectSettingsPageProps {
  initialSection?: ProjectSettingsSection;
}

const projectSections: Array<{ id: ProjectSettingsSection; labelKey: string; icon: typeof FolderOpen }> = [
  { id: 'general', labelKey: 'projectSections.general.title', icon: FolderOpen },
  { id: 'autobuild', labelKey: 'projectSections.autobuild.title', icon: Bot },
  { id: 'automation', labelKey: 'projectSections.automation.title', icon: Sparkles },
  { id: 'notifications', labelKey: 'projectSections.notifications.title', icon: Bell },
  { id: 'claude', labelKey: 'projectSections.claude.title', icon: Key },
  { id: 'linear', labelKey: 'projectSections.linear.title', icon: Zap },
  { id: 'github', labelKey: 'projectSections.github.title', icon: Github },
  { id: 'memory', labelKey: 'projectSections.memory.title', icon: Database }
];

export function ProjectSettingsPage({ initialSection }: ProjectSettingsPageProps) {
  const { t } = useTranslation(['settings', 'navigation']);
  const [activeSection, setActiveSection] = useState<ProjectSettingsSection>(initialSection || 'general');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const projects = useProjectStore((state) => state.projects);
  const currentProject = useProjectStore((state) => state.currentProject);

  // Initialize with current project
  useEffect(() => {
    if (currentProject?.id && !selectedProjectId) {
      setSelectedProjectId(currentProject.id);
    }
  }, [currentProject, selectedProjectId]);

  const selectedProject = projects.find(p => p.id === selectedProjectId);

  return (
    <div className="flex h-full flex-col bg-background">
      <PageHeader
        icon={FolderOpen}
        title={t('navigation:items.projectSettings')}
        description={t('navigation:descriptions.projectSettings')}
      />

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <div className="w-80 border-r border-border bg-muted/30 flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-6">
              {/* Project Selector */}
              <div className="px-3">
                <ProjectSelector
                  selectedProjectId={selectedProjectId}
                  onProjectChange={setSelectedProjectId}
                />
              </div>

              {/* PROJECT SETTINGS Section */}
              <div>
                <h3 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('settings:tabs.project')}
                </h3>
                <div className="space-y-1">
                  {projectSections.map((section) => {
                    const Icon = section.icon;
                    const isActive = activeSection === section.id;
                    return (
                      <button
                        key={section.id}
                        onClick={() => setActiveSection(section.id)}
                        className={cn(
                          'w-full flex items-start gap-3 p-3 rounded-lg text-left transition-all',
                          isActive
                            ? 'bg-accent text-accent-foreground'
                            : 'hover:bg-accent/50 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <Icon className="h-5 w-5 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-sm">{t(`settings:${section.labelKey}`)}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {t(`settings:projectSections.${section.id}.description`)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </ScrollArea>
        </div>

        {/* Content */}
        <div className="flex-1 flex flex-col min-h-0">
          <ScrollArea className="flex-1">
            <div className="p-6">
              {selectedProject ? (
                <ProjectSettingsContent
                  project={selectedProject}
                  activeSection={activeSection}
                  isOpen={true}
                  onHookReady={() => {}}
                />
              ) : (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  {t('settings:noProjectSelected')}
                </div>
              )}
            </div>
          </ScrollArea>
        </div>
      </div>
    </div>
  );
}
