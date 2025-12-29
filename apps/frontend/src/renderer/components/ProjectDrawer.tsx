import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronUp, Plus, FolderOpen, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from './ui/button';
import { ScrollArea } from './ui/scroll-area';
import { Separator } from './ui/separator';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import { cn } from '../lib/utils';
import type { Project } from '../../shared/types';

interface ProjectDrawerProps {
  projects: Project[];
  selectedProjectId: string | null;
  onProjectSelect: (projectId: string) => void;
  onAddProject: () => void;
}

export function ProjectDrawer({
  projects,
  selectedProjectId,
  onProjectSelect,
  onAddProject,
}: ProjectDrawerProps) {
  const { t } = useTranslation(['navigation', 'common']);
  const [open, setOpen] = useState(false);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <div className="w-full border-t border-border bg-sidebar">
          <button
            className={cn(
              'flex w-full items-center justify-between px-6 py-3',
              'hover:bg-accent/50 transition-colors',
              'group'
            )}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <FolderOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                {selectedProject ? (
                  <>
                    <div className="text-sm font-medium text-foreground truncate">
                      {selectedProject.name}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {selectedProject.autoBuildPath ? (
                        <CheckCircle2 className="h-3 w-3 text-success" />
                      ) : (
                        <AlertCircle className="h-3 w-3 text-warning" />
                      )}
                      <span className="text-xs text-muted-foreground">
                        {selectedProject.autoBuildPath
                          ? t('common:labels.initialized')
                          : t('common:labels.notInitialized')}
                      </span>
                    </div>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {t('navigation:selectProject')}
                  </span>
                )}
              </div>
            </div>
            <ChevronUp className="h-4 w-4 text-muted-foreground group-hover:text-foreground transition-colors" />
          </button>
        </div>
      </SheetTrigger>

      <SheetContent side="bottom" className="h-[400px]">
        <SheetHeader>
          <SheetTitle>{t('navigation:projects')}</SheetTitle>
        </SheetHeader>

        <div className="mt-4 flex flex-col h-[calc(100%-60px)]">
          <ScrollArea className="flex-1 -mx-6 px-6">
            <div className="space-y-1 py-2">
              {projects.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <FolderOpen className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-sm text-muted-foreground">
                    {t('navigation:noProjects')}
                  </p>
                  <Button onClick={onAddProject} className="mt-4" size="sm">
                    <Plus className="h-4 w-4 mr-2" />
                    {t('navigation:addProject')}
                  </Button>
                </div>
              ) : (
                projects.map((project) => {
                  const isSelected = project.id === selectedProjectId;
                  return (
                    <button
                      key={project.id}
                      onClick={() => {
                        onProjectSelect(project.id);
                        setOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg px-3 py-2.5',
                        'hover:bg-accent transition-colors text-left',
                        isSelected && 'bg-accent'
                      )}
                    >
                      <FolderOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-foreground truncate">
                            {project.name}
                          </span>
                          {isSelected && (
                            <CheckCircle2 className="h-3 w-3 text-primary shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {project.autoBuildPath ? (
                            <CheckCircle2 className="h-3 w-3 text-success" />
                          ) : (
                            <AlertCircle className="h-3 w-3 text-warning" />
                          )}
                          <span className="text-xs text-muted-foreground truncate">
                            {project.path}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </ScrollArea>

          {projects.length > 0 && (
            <>
              <Separator className="my-3" />
              <Button onClick={onAddProject} variant="outline" className="w-full">
                <Plus className="h-4 w-4 mr-2" />
                {t('navigation:addProject')}
              </Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
