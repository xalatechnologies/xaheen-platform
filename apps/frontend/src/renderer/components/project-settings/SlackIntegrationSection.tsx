/**
 * Slack Integration Settings Section
 * Configure Slack notifications for task events
 */

import { useState } from 'react';
import { MessageSquare, Bell, CheckCircle2, AlertCircle, Loader2, Send } from 'lucide-react';
import { CollapsibleSection } from './CollapsibleSection';
import { StatusBadge } from './StatusBadge';
import { PasswordInput } from './PasswordInput';
import { ConnectionStatus } from './ConnectionStatus';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Switch } from '../ui/switch';
import { Separator } from '../ui/separator';
import { Button } from '../ui/button';
import type { ProjectEnvConfig } from '@shared/types';

interface SlackConnectionStatus {
  enabled: boolean;
  channel: string;
  connected: boolean;
}

interface SlackIntegrationSectionProps {
  isExpanded: boolean;
  onToggle: () => void;
  envConfig: ProjectEnvConfig;
  onUpdateConfig: (updates: Partial<ProjectEnvConfig>) => void;
}

export function SlackIntegrationSection({
  isExpanded,
  onToggle,
  envConfig,
  onUpdateConfig,
}: SlackIntegrationSectionProps) {
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<SlackConnectionStatus | null>(null);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const slackEnabled = envConfig.slackEnabled ?? false;
  const slackBotToken = envConfig.slackBotToken ?? '';
  const slackChannel = envConfig.slackChannel ?? '#auto-claude';
  const slackNotifyOnStart = envConfig.slackNotifyOnStart ?? true;
  const slackNotifyOnComplete = envConfig.slackNotifyOnComplete ?? true;
  const slackNotifyOnError = envConfig.slackNotifyOnError ?? true;
  const slackNotifyOnReview = envConfig.slackNotifyOnReview ?? true;

  const badge = slackEnabled ? (
    <StatusBadge status="success" label="Enabled" />
  ) : null;

  const checkConnection = async (): Promise<void> => {
    if (!slackBotToken) return;

    setIsCheckingConnection(true);
    setTestResult(null);

    try {
      const result = await window.electronAPI.slack.getStatus();
      setConnectionStatus(result);
    } catch (error) {
      setConnectionStatus({
        enabled: false,
        channel: slackChannel,
        connected: false,
      });
    } finally {
      setIsCheckingConnection(false);
    }
  };

  const testConnection = async (): Promise<void> => {
    setIsCheckingConnection(true);
    setTestResult(null);

    try {
      // First configure the Slack notifier with current settings
      await window.electronAPI.slack.configure({
        botToken: slackBotToken,
        channel: slackChannel,
      });

      // Then test the connection
      const result = await window.electronAPI.slack.testConnection();
      setTestResult({
        success: result.success,
        message: result.success
          ? 'Test message sent successfully!'
          : result.error || 'Failed to send test message',
      });

      if (result.success) {
        setConnectionStatus({
          enabled: true,
          channel: slackChannel,
          connected: true,
        });
      }
    } catch (error) {
      setTestResult({
        success: false,
        message: error instanceof Error ? error.message : 'Connection test failed',
      });
    } finally {
      setIsCheckingConnection(false);
    }
  };

  return (
    <CollapsibleSection
      title="Slack Notifications"
      icon={<MessageSquare className="h-4 w-4" />}
      isExpanded={isExpanded}
      onToggle={onToggle}
      badge={badge}
    >
      <div className="flex items-center justify-between">
        <div className="space-y-0.5">
          <Label className="font-normal text-foreground">Enable Slack Notifications</Label>
          <p className="text-xs text-muted-foreground">
            Receive notifications for task events in Slack
          </p>
        </div>
        <Switch
          checked={slackEnabled}
          onCheckedChange={(checked) => onUpdateConfig({ slackEnabled: checked })}
        />
      </div>

      {slackEnabled && (
        <>
          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">Bot Token</Label>
            <p className="text-xs text-muted-foreground">
              Create a Slack app at{' '}
              <a
                href="https://api.slack.com/apps"
                target="_blank"
                rel="noopener noreferrer"
                className="text-info hover:underline"
              >
                api.slack.com/apps
              </a>
              {' '}with <code className="px-1 bg-muted rounded">chat:write</code> scope
            </p>
            <PasswordInput
              value={slackBotToken}
              onChange={(value) => onUpdateConfig({ slackBotToken: value })}
              placeholder="xoxb-..."
            />
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium text-foreground">Channel</Label>
            <p className="text-xs text-muted-foreground">
              The channel where notifications will be sent
            </p>
            <Input
              placeholder="#auto-claude"
              value={slackChannel}
              onChange={(e) => onUpdateConfig({ slackChannel: e.target.value })}
            />
          </div>

          {/* Connection Status */}
          {slackBotToken && (
            <div className="space-y-3">
              <ConnectionStatus
                isChecking={isCheckingConnection}
                isConnected={connectionStatus?.connected || false}
                title="Connection Status"
                successMessage={`Connected to ${slackChannel}`}
                errorMessage="Not connected - click Test to verify"
              />

              <Button
                variant="outline"
                size="sm"
                onClick={testConnection}
                disabled={isCheckingConnection || !slackBotToken}
                className="w-full"
              >
                {isCheckingConnection ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 mr-2" />
                )}
                Send Test Message
              </Button>

              {testResult && (
                <div
                  className={`rounded-lg border p-3 ${
                    testResult.success
                      ? 'border-success/30 bg-success/5'
                      : 'border-destructive/30 bg-destructive/5'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {testResult.success ? (
                      <CheckCircle2 className="h-4 w-4 text-success" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-destructive" />
                    )}
                    <p className={`text-sm ${testResult.success ? 'text-success' : 'text-destructive'}`}>
                      {testResult.message}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <Separator />

          {/* Notification Settings */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-info" />
              <Label className="text-sm font-medium text-foreground">Notification Events</Label>
            </div>

            <div className="space-y-3 pl-6">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="font-normal text-foreground text-sm">Task Started</Label>
                  <p className="text-xs text-muted-foreground">
                    Notify when a task begins execution
                  </p>
                </div>
                <Switch
                  checked={slackNotifyOnStart}
                  onCheckedChange={(checked) => onUpdateConfig({ slackNotifyOnStart: checked })}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="font-normal text-foreground text-sm">Task Completed</Label>
                  <p className="text-xs text-muted-foreground">
                    Notify when a task completes successfully
                  </p>
                </div>
                <Switch
                  checked={slackNotifyOnComplete}
                  onCheckedChange={(checked) => onUpdateConfig({ slackNotifyOnComplete: checked })}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="font-normal text-foreground text-sm">Task Failed</Label>
                  <p className="text-xs text-muted-foreground">
                    Notify when a task fails with an error
                  </p>
                </div>
                <Switch
                  checked={slackNotifyOnError}
                  onCheckedChange={(checked) => onUpdateConfig({ slackNotifyOnError: checked })}
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="font-normal text-foreground text-sm">Review Required</Label>
                  <p className="text-xs text-muted-foreground">
                    Notify when human review is needed (with approve/reject buttons)
                  </p>
                </div>
                <Switch
                  checked={slackNotifyOnReview}
                  onCheckedChange={(checked) => onUpdateConfig({ slackNotifyOnReview: checked })}
                />
              </div>
            </div>
          </div>

          {/* VPS Mode Notice */}
          <div className="rounded-lg border border-info/30 bg-info/5 p-3">
            <div className="flex items-start gap-3">
              <MessageSquare className="h-5 w-5 text-info mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-foreground">VPS Deployment</p>
                <p className="text-xs text-muted-foreground mt-1">
                  For 24/7 autonomous operation, deploy to a VPS and use Slack for remote monitoring
                  and human-in-the-loop approvals. See <code className="px-1 bg-muted rounded">deploy/vps/README.md</code>
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </CollapsibleSection>
  );
}
