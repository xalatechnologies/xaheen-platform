import { useTranslation } from 'react-i18next';
import { HelpCircle, BookOpen, Video, MessageSquare, Github, ExternalLink, Lightbulb, Zap, FileText } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { ScrollArea } from './ui/scroll-area';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';

export function HelpPage() {
  const { t } = useTranslation(['help', 'common']);

  const resources = [
    {
      icon: BookOpen,
      title: t('help:resources.documentation.title'),
      description: t('help:resources.documentation.description'),
      link: 'https://github.com/xalatechnologies/Xala-PM-Agent/blob/main/README.md',
      color: 'text-blue-500'
    },
    {
      icon: Lightbulb,
      title: t('help:resources.gettingStarted.title'),
      description: t('help:resources.gettingStarted.description'),
      link: 'https://github.com/xalatechnologies/Xala-PM-Agent/blob/main/guides/GETTING_STARTED.md',
      color: 'text-yellow-500'
    },
    {
      icon: Zap,
      title: t('help:resources.quickStart.title'),
      description: t('help:resources.quickStart.description'),
      link: 'https://github.com/xalatechnologies/Xala-PM-Agent/blob/main/guides/QUICK_START.md',
      color: 'text-orange-500'
    },
    {
      icon: FileText,
      title: t('help:resources.architecture.title'),
      description: t('help:resources.architecture.description'),
      link: 'https://github.com/xalatechnologies/Xala-PM-Agent/blob/main/guides/ARCHITECTURE.md',
      color: 'text-purple-500'
    }
  ];

  const support = [
    {
      icon: Github,
      title: t('help:support.issues.title'),
      description: t('help:support.issues.description'),
      link: 'https://github.com/xalatechnologies/Xala-PM-Agent/issues',
      action: t('help:support.issues.action')
    },
    {
      icon: MessageSquare,
      title: t('help:support.discussions.title'),
      description: t('help:support.discussions.description'),
      link: 'https://github.com/xalatechnologies/Xala-PM-Agent/discussions',
      action: t('help:support.discussions.action')
    }
  ];

  return (
    <div className="flex h-full flex-col bg-background">
      <PageHeader
        icon={HelpCircle}
        title={t('help:title')}
        description={t('help:description')}
      />

      <ScrollArea className="flex-1">
        <div className="p-6 space-y-8 max-w-5xl mx-auto">
          {/* Quick Tips */}
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-4">{t('help:quickTips.title')}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t('help:quickTips.keyboard.title')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t('help:quickTips.keyboard.newTask')}</span>
                    <kbd className="px-2 py-1 text-xs bg-muted rounded">Ctrl/Cmd + N</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t('help:quickTips.keyboard.search')}</span>
                    <kbd className="px-2 py-1 text-xs bg-muted rounded">Ctrl/Cmd + K</kbd>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">{t('help:quickTips.keyboard.settings')}</span>
                    <kbd className="px-2 py-1 text-xs bg-muted rounded">Ctrl/Cmd + ,</kbd>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">{t('help:quickTips.workflow.title')}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm text-muted-foreground">
                  <p>1. {t('help:quickTips.workflow.step1')}</p>
                  <p>2. {t('help:quickTips.workflow.step2')}</p>
                  <p>3. {t('help:quickTips.workflow.step3')}</p>
                  <p>4. {t('help:quickTips.workflow.step4')}</p>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* Learning Resources */}
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-4">{t('help:resources.title')}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {resources.map((resource) => {
                const Icon = resource.icon;
                return (
                  <Card key={resource.title} className="hover:bg-accent/50 transition-colors">
                    <CardHeader>
                      <div className="flex items-center gap-3">
                        <Icon className={`h-5 w-5 ${resource.color}`} />
                        <CardTitle className="text-base">{resource.title}</CardTitle>
                      </div>
                      <CardDescription>{resource.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => window.open(resource.link, '_blank')}
                        className="w-full"
                      >
                        {t('help:common.openGuide')}
                        <ExternalLink className="ml-2 h-3 w-3" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Get Support */}
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-4">{t('help:support.title')}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {support.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.title}>
                    <CardHeader>
                      <div className="flex items-center gap-3">
                        <Icon className="h-5 w-5 text-primary" />
                        <CardTitle className="text-base">{item.title}</CardTitle>
                      </div>
                      <CardDescription>{item.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => window.open(item.link, '_blank')}
                        className="w-full"
                      >
                        {item.action}
                        <ExternalLink className="ml-2 h-3 w-3" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Features Overview */}
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-4">{t('help:features.title')}</h2>
            <Card>
              <CardContent className="pt-6">
                <div className="grid gap-4 md:grid-cols-2 text-sm">
                  <div>
                    <h3 className="font-medium text-foreground mb-2">{t('help:features.kanban.title')}</h3>
                    <p className="text-muted-foreground">{t('help:features.kanban.description')}</p>
                  </div>
                  <div>
                    <h3 className="font-medium text-foreground mb-2">{t('help:features.insights.title')}</h3>
                    <p className="text-muted-foreground">{t('help:features.insights.description')}</p>
                  </div>
                  <div>
                    <h3 className="font-medium text-foreground mb-2">{t('help:features.github.title')}</h3>
                    <p className="text-muted-foreground">{t('help:features.github.description')}</p>
                  </div>
                  <div>
                    <h3 className="font-medium text-foreground mb-2">{t('help:features.memory.title')}</h3>
                    <p className="text-muted-foreground">{t('help:features.memory.description')}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </section>
        </div>
      </ScrollArea>
    </div>
  );
}
