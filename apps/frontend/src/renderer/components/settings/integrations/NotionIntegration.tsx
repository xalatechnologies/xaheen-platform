/**
 * Notion Integration Settings
 * 
 * Configure Notion MCP for documentation sync.
 */

import { useState } from 'react';
import {
  FileText,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Link2,
  BookOpen
} from 'lucide-react';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Label } from '../../ui/label';
import { Switch } from '../../ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../../ui/select';
import type { AppSettings } from '../../../../shared/types';

interface NotionIntegrationProps {
  settings: AppSettings;
  onSettingsChange: (settings: AppSettings) => void;
}

export function NotionIntegration({
  settings,
  onSettingsChange
}: NotionIntegrationProps): React.ReactElement {
  const [showApiKey, setShowApiKey] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'error' | 'unknown'>('unknown');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const notionEnabled = settings.notionEnabled ?? false;
  const notionApiKey = settings.notionApiKey ?? '';
  const notionWorkspaceId = settings.notionWorkspaceId ?? '';
  const notionSyncMode = settings.notionSyncMode ?? 'manual';

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]): void => {
    onSettingsChange({ ...settings, [key]: value });
  };

  const handleCheckConnection = async (): Promise<void> => {
    if (!notionApiKey) {
      setConnectionStatus('error');
      setStatusMessage('API Key is required');
      return;
    }

    setIsChecking(true);
    setStatusMessage('Checking Notion connection...');

    try {
      // For now, just validate the key format
      // Full MCP integration will be added later
      if (notionApiKey.startsWith('secret_') || notionApiKey.startsWith('ntn_')) {
        setConnectionStatus('connected');
        setStatusMessage('API key format valid. MCP server will connect on use.');
      } else {
        setConnectionStatus('error');
        setStatusMessage('Invalid API key format. Should start with "secret_" or "ntn_"');
      }
    } catch (err) {
      setConnectionStatus('error');
      setStatusMessage(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <FileText className="h-5 w-5 text-blue-500" />
        <div>
          <h3 className="font-medium">Notion Integration</h3>
          <p className="text-sm text-muted-foreground">
            Sync project documentation with Notion workspace
          </p>
        </div>
      </div>

      {/* Enable Toggle */}
      <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
        <div className="space-y-0.5">
          <Label>Enable Notion</Label>
          <p className="text-xs text-muted-foreground">
            Sync knowledge base and artifacts with Notion
          </p>
        </div>
        <Switch
          checked={notionEnabled}
          onCheckedChange={(checked) => updateSetting('notionEnabled', checked)}
        />
      </div>

      {notionEnabled && (
        <div className="space-y-4 pl-2 border-l-2 border-blue-500/30">
          {/* API Key */}
          <div className="space-y-2">
            <Label htmlFor="global-notion-api-key">Notion API Key</Label>
            <div className="relative">
              <Input
                id="global-notion-api-key"
                type={showApiKey ? 'text' : 'password'}
                placeholder="secret_xxxxxxxxxxxxx or ntn_xxxxxxxxxxxxx"
                value={notionApiKey}
                onChange={(e) => updateSetting('notionApiKey', e.target.value)}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Create at{' '}
              <a 
                href="https://www.notion.so/my-integrations" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-blue-500 hover:underline"
              >
                notion.so/my-integrations
              </a>
            </p>
          </div>

          {/* Workspace ID (Optional) */}
          <div className="space-y-2">
            <Label htmlFor="global-notion-workspace">Workspace ID (Optional)</Label>
            <Input
              id="global-notion-workspace"
              type="text"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={notionWorkspaceId}
              onChange={(e) => updateSetting('notionWorkspaceId', e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty to use default workspace
            </p>
          </div>

          {/* Sync Mode */}
          <div className="space-y-2">
            <Label htmlFor="global-notion-sync-mode">Sync Mode</Label>
            <Select
              value={notionSyncMode}
              onValueChange={(value) => updateSetting('notionSyncMode', value as 'manual' | 'auto' | 'bidirectional')}
            >
              <SelectTrigger id="global-notion-sync-mode">
                <SelectValue placeholder="Select sync mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Manual - Sync on demand</SelectItem>
                <SelectItem value="auto">Auto - Sync on save</SelectItem>
                <SelectItem value="bidirectional">Bidirectional - Two-way sync</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              How documents sync between local and Notion
            </p>
          </div>

          {/* Connection Actions */}
          <div className="flex items-center gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCheckConnection}
              disabled={isChecking || !notionApiKey}
            >
              {isChecking ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Checking...
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4 mr-2" />
                  Validate Key
                </>
              )}
            </Button>
          </div>

          {/* Status Message */}
          {statusMessage && (
            <div className={`flex items-center gap-2 text-sm p-2 rounded-lg ${
              connectionStatus === 'connected' ? 'bg-blue-500/10 text-blue-500' : 
              connectionStatus === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground'
            }`}>
              {connectionStatus === 'connected' ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : connectionStatus === 'error' ? (
                <AlertCircle className="h-4 w-4" />
              ) : (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {statusMessage}
            </div>
          )}

          {/* Features Info */}
          <div className="bg-muted/30 rounded-lg p-3 space-y-2">
            <p className="text-xs font-medium">What Notion provides:</p>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <FileText className="h-3 w-3" />
                Rich document editing
              </div>
              <div className="flex items-center gap-2">
                <BookOpen className="h-3 w-3" />
                Knowledge base sync
              </div>
              <div className="flex items-center gap-2">
                <RefreshCw className="h-3 w-3" />
                Version history
              </div>
              <div className="flex items-center gap-2">
                <Link2 className="h-3 w-3" />
                Team collaboration
              </div>
            </div>
          </div>

          {/* MCP Note */}
          <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-3">
            <p className="text-xs text-blue-600 dark:text-blue-400">
              <strong>Note:</strong> Notion integration uses the Notion MCP server. 
              Make sure the MCP server is configured in your environment.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
