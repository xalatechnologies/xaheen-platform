/**
 * Supabase Integration Settings
 * 
 * Configure Supabase connection for vector DB and asset storage.
 */

import { useState } from 'react';
import {
  Database,
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cloud,
  Zap,
  RefreshCw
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

interface SupabaseIntegrationProps {
  settings: AppSettings;
  onSettingsChange: (settings: AppSettings) => void;
}

export function SupabaseIntegration({
  settings,
  onSettingsChange
}: SupabaseIntegrationProps): React.ReactElement {
  const [showAnonKey, setShowAnonKey] = useState(false);
  const [showServiceKey, setShowServiceKey] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'error' | 'unknown'>('unknown');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const supabaseEnabled = settings.supabaseEnabled ?? false;
  const supabaseUrl = settings.supabaseUrl ?? '';
  const supabaseAnonKey = settings.supabaseAnonKey ?? '';
  const supabaseServiceKey = settings.supabaseServiceKey ?? '';
  const embeddingModel = settings.supabaseEmbeddingModel ?? 'openai';

  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]): void => {
    onSettingsChange({ ...settings, [key]: value });
  };

  const handleCheckConnection = async (): Promise<void> => {
    if (!supabaseUrl || !supabaseAnonKey) {
      setConnectionStatus('error');
      setStatusMessage('URL and Anon Key are required');
      return;
    }

    setIsChecking(true);
    setStatusMessage('Checking connection...');

    try {
      await window.electronAPI.supabase.initialize({
        url: supabaseUrl,
        anonKey: supabaseAnonKey,
        serviceRoleKey: supabaseServiceKey || undefined,
      });

      const result = await window.electronAPI.supabase.checkStatus();
      
      if (result.success && result.available) {
        setConnectionStatus('connected');
        setStatusMessage('Connected to Supabase');
      } else {
        setConnectionStatus('error');
        setStatusMessage(result.error || 'Could not connect to Supabase');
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
        <Database className="h-5 w-5 text-emerald-500" />
        <div>
          <h3 className="font-medium">Supabase Integration</h3>
          <p className="text-sm text-muted-foreground">
            Vector database for AI semantic search + cloud storage
          </p>
        </div>
      </div>

      {/* Enable Toggle */}
      <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
        <div className="space-y-0.5">
          <Label>Enable Supabase</Label>
          <p className="text-xs text-muted-foreground">
            Store knowledge base embeddings and assets in Supabase
          </p>
        </div>
        <Switch
          checked={supabaseEnabled}
          onCheckedChange={(checked) => updateSetting('supabaseEnabled', checked)}
        />
      </div>

      {supabaseEnabled && (
        <div className="space-y-4 pl-2 border-l-2 border-emerald-500/30">
          {/* Supabase URL */}
          <div className="space-y-2">
            <Label htmlFor="global-supabase-url">Supabase Project URL</Label>
            <Input
              id="global-supabase-url"
              type="url"
              placeholder="https://xxxxx.supabase.co"
              value={supabaseUrl}
              onChange={(e) => updateSetting('supabaseUrl', e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Found in Project Settings → API → Project URL
            </p>
          </div>

          {/* Anon Key */}
          <div className="space-y-2">
            <Label htmlFor="global-supabase-anon-key">Anon (Public) Key</Label>
            <div className="relative">
              <Input
                id="global-supabase-anon-key"
                type={showAnonKey ? 'text' : 'password'}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                value={supabaseAnonKey}
                onChange={(e) => updateSetting('supabaseAnonKey', e.target.value)}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowAnonKey(!showAnonKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showAnonKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Found in Project Settings → API → anon public
            </p>
          </div>

          {/* Service Role Key (Optional) */}
          <div className="space-y-2">
            <Label htmlFor="global-supabase-service-key">Service Role Key (Optional)</Label>
            <div className="relative">
              <Input
                id="global-supabase-service-key"
                type={showServiceKey ? 'text' : 'password'}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                value={supabaseServiceKey}
                onChange={(e) => updateSetting('supabaseServiceKey', e.target.value)}
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowServiceKey(!showServiceKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showServiceKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Required for admin operations (storage management)
            </p>
          </div>

          {/* Embedding Model */}
          <div className="space-y-2">
            <Label htmlFor="global-embedding-model">Embedding Model</Label>
            <Select
              value={embeddingModel}
              onValueChange={(value) => updateSetting('supabaseEmbeddingModel', value as 'openai' | 'ollama' | 'voyage')}
            >
              <SelectTrigger id="global-embedding-model">
                <SelectValue placeholder="Select model" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="openai">OpenAI (ada-002) - 1536 dims</SelectItem>
                <SelectItem value="ollama">Ollama (local) - varies</SelectItem>
                <SelectItem value="voyage">Voyage AI - 1024 dims</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Model used to generate embeddings for vector search
            </p>
          </div>

          {/* Connection Actions */}
          <div className="flex items-center gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleCheckConnection}
              disabled={isChecking || !supabaseUrl || !supabaseAnonKey}
            >
              {isChecking ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Checking...
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 mr-2" />
                  Test Connection
                </>
              )}
            </Button>
          </div>

          {/* Status Message */}
          {statusMessage && (
            <div className={`flex items-center gap-2 text-sm p-2 rounded-lg ${
              connectionStatus === 'connected' ? 'bg-emerald-500/10 text-emerald-500' : 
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
            <p className="text-xs font-medium">What Supabase provides:</p>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <Database className="h-3 w-3" />
                pgvector semantic search
              </div>
              <div className="flex items-center gap-2">
                <Cloud className="h-3 w-3" />
                Image/asset storage
              </div>
              <div className="flex items-center gap-2">
                <RefreshCw className="h-3 w-3" />
                Real-time sync
              </div>
              <div className="flex items-center gap-2">
                <Zap className="h-3 w-3" />
                Fast AI context retrieval
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
