import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings2, Palette, Bot, FolderOpen, Key, Package, Bell, Sparkles, Monitor, Globe } from 'lucide-react';
import { PageHeader } from '../PageHeader';
import { ScrollArea } from '../ui/scroll-area';
import { cn } from '../../lib/utils';
import { useSettings } from './hooks/useSettings';
import { ThemeSettings } from './ThemeSettings';
import { DisplaySettings } from './DisplaySettings';
import { LanguageSettings } from './LanguageSettings';
import { GeneralSettings } from './GeneralSettings';
import { IntegrationSettings } from './IntegrationSettings';
import { AdvancedSettings } from './AdvancedSettings';


export type AppSection = 'appearance' | 'display' | 'language' | 'agent' | 'paths' | 'integrations' | 'updates' | 'notifications';

interface AppSettingsPageProps {
  initialSection?: AppSection;
  onRerunWizard?: () => void;
}

const appSections: Array<{ id: AppSection; labelKey: string; icon: typeof Palette }> = [
  { id: 'appearance', labelKey: 'sections.appearance.title', icon: Palette },
  { id: 'display', labelKey: 'sections.display.title', icon: Monitor },
  { id: 'language', labelKey: 'sections.language.title', icon: Globe },
  { id: 'agent', labelKey: 'sections.agent.title', icon: Bot },
  { id: 'paths', labelKey: 'sections.paths.title', icon: FolderOpen },
  { id: 'integrations', labelKey: 'sections.integrations.title', icon: Key },
  { id: 'updates', labelKey: 'sections.updates.title', icon: Package },
  { id: 'notifications', labelKey: 'sections.notifications.title', icon: Bell }
];

export function AppSettingsPage({ initialSection, onRerunWizard }: AppSettingsPageProps) {
  const { t } = useTranslation('settings');
  const { settings, setSettings, isSaving, error, saveSettings, revertTheme, commitTheme } = useSettings();
  const [version, setVersion] = useState<string>('');

  const [appSection, setAppSection] = useState<AppSection>(initialSection || 'appearance');

  useEffect(() => {
    const loadVersion = async () => {
      const v = await window.electronAPI.getAppVersion();
      setVersion(v);
    };
    loadVersion();
  }, []);

  const handleSave = useCallback(async () => {
    const success = await saveSettings();
    if (success) {
      commitTheme();
    }
  }, [saveSettings, commitTheme]);

  const handleCancel = useCallback(() => {
    revertTheme();
  }, [revertTheme]);

  const renderAppSection = () => {
    switch (appSection) {
      case 'appearance':
        return <ThemeSettings settings={settings} onSettingsChange={setSettings} />;
      case 'display':
        return <DisplaySettings settings={settings} onSettingsChange={setSettings} />;
      case 'language':
        return <LanguageSettings settings={settings} onSettingsChange={setSettings} />;
      case 'agent':
        return <GeneralSettings settings={settings} onSettingsChange={setSettings} section="agent" onRerunWizard={onRerunWizard} />;
      case 'paths':
        return <GeneralSettings settings={settings} onSettingsChange={setSettings} section="paths" onRerunWizard={onRerunWizard} />;
      case 'integrations':
        return <IntegrationSettings settings={settings} onSettingsChange={setSettings} isOpen={true} />;
      case 'updates':
        return <AdvancedSettings settings={settings} onSettingsChange={setSettings} section="updates" version={version} />;
      case 'notifications':
        return <AdvancedSettings settings={settings} onSettingsChange={setSettings} section="notifications" version={version} />;
      default:
        return null;
    }
  };

  return (
    <div className="flex h-full flex-col bg-background">
      <PageHeader
        icon={Settings2}
        title={t('settings:title')}
        description={t('settings:description')}
      />

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <div className="w-80 border-r border-border bg-muted/30 flex flex-col">
          <ScrollArea className="flex-1">
            <div className="p-4 space-y-6">
              {/* APPLICATION Section */}
              <div>
                <h3 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('tabs.app')}
                </h3>
                <div className="space-y-1">
                  {appSections.map((section) => {
                    const Icon = section.icon;
                    const isActive = appSection === section.id;
                    return (
                      <button
                        key={section.id}
                        onClick={() => {
                          setAppSection(section.id);
                        }}
                        className={cn(
                          'w-full flex items-start gap-3 p-3 rounded-lg text-left transition-all',
                          isActive
                            ? 'bg-accent text-accent-foreground'
                            : 'hover:bg-accent/50 text-muted-foreground hover:text-foreground'
                        )}
                      >
                        <Icon className="h-5 w-5 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-sm">{t(`sections.${section.id}.title`)}</div>
                          <div className="text-xs text-muted-foreground truncate">{t(`sections.${section.id}.description`)}</div>
                        </div>
                      </button>
                    );
                  })}

                  {/* Re-run Wizard button */}
                  {onRerunWizard && (
                    <button
                      onClick={onRerunWizard}
                      className={cn(
                        'w-full flex items-start gap-3 p-3 rounded-lg text-left transition-all mt-2',
                        'border border-dashed border-muted-foreground/30',
                        'hover:bg-accent/50 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <Sparkles className="h-5 w-5 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-sm">{t('actions.rerunWizard')}</div>
                        <div className="text-xs text-muted-foreground truncate">{t('actions.rerunWizardDescription')}</div>
                      </div>
                    </button>
                  )}
                </div>
              </div>


            </div>
          </ScrollArea>
        </div>

        {/* Content */}
        <div className="flex-1 flex flex-col min-h-0">
          <ScrollArea className="flex-1">
            <div className="p-6">
              {renderAppSection()}
            </div>
          </ScrollArea>

          {/* Footer */}
          <div className="border-t border-border p-4 flex justify-between items-center">
              <div className="text-sm text-muted-foreground">
                {error && <span className="text-destructive">{error}</span>}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleCancel}
                  className="px-4 py-2 text-sm border border-border rounded hover:bg-accent"
                  disabled={isSaving}
                >
                  {t('actions.cancel')}
                </button>
                <button
                  onClick={handleSave}
                  disabled={isSaving}
                  className="px-4 py-2 text-sm bg-primary text-primary-foreground rounded hover:bg-primary/90 disabled:opacity-50"
                >
                  {isSaving ? t('actions.saving') : t('actions.save')}
                </button>
              </div>
            </div>
        </div>
      </div>
    </div>
  );
}
