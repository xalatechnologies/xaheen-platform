/**
 * Supabase Integration Section
 * 
 * Settings for Supabase vector DB and storage integration.
 */

import { useState } from 'react';
import {
  Database,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Cloud,
  Image,
  FileText,
  Zap
} from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Switch } from '../ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import type { ProjectEnvConfig } from '../../../shared/types';

interface SupabaseIntegrationSectionProps {
  envConfig: ProjectEnvConfig | null;
  updateEnvConfig: (updates: Partial<ProjectEnvConfig>) => void;
  projectId: string;
  expanded: boolean;
  onToggle: () => void;
}

export function SupabaseIntegrationSection({
  envConfig,
  updateEnvConfig,
  projectId,
  expanded,
  onToggle
}: SupabaseIntegrationSectionProps): React.ReactElement {
  const [showAnonKey, setShowAnonKey] = useState(false);
  const [showServiceKey, setShowServiceKey] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isProvisioning, setIsProvisioning] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'error' | 'unknown'>('unknown');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const supabaseEnabled = envConfig?.supabaseEnabled ?? false;
  const supabaseUrl = envConfig?.supabaseUrl ?? '';
  const supabaseAnonKey = envConfig?.supabaseAnonKey ?? '';
  const supabaseServiceKey = envConfig?.supabaseServiceKey ?? '';
  const embeddingModel = envConfig?.supabaseEmbeddingModel ?? 'openai';

  const handleCheckConnection = async (): Promise<void> => {
    if (!supabaseUrl || !supabaseAnonKey) {
      setConnectionStatus('error');
      setStatusMessage('URL and Anon Key are required');
      return;
    }

    setIsChecking(true);
    setStatusMessage('Checking connection...');

    try {
      // Initialize Supabase
      await window.electronAPI.supabase.initialize({
        url: supabaseUrl,
        anonKey: supabaseAnonKey,
        serviceRoleKey: supabaseServiceKey || undefined,
      });

      // Check status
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

  const handleProvisionProject = async (): Promise<void> => {
    if (connectionStatus !== 'connected') {
      setStatusMessage('Please connect to Supabase first');
      return;
    }

    setIsProvisioning(true);
    setStatusMessage('Provisioning project resources...');

    try {
      const result = await window.electronAPI.supabase.provisionProject(projectId);
      
      if (result.success) {
        setStatusMessage(`Project provisioned! ID: ${result.supabaseProjectId}`);
      } else {
        setStatusMessage(result.error || 'Failed to provision project');
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Provisioning failed');
    } finally {
      setIsProvisioning(false);
    }
  };

  return (
    <div className="border rounded-lg">
      <button
        onClick={onToggle}
        className="w-full p-4 flex items-center justify-between hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <Database className="h-5 w-5 text-emerald-500" />
          <div className="text-left">
            <h3 className="font-medium">Supabase Integration</h3>
            <p className="text-sm text-muted-foreground">
              Vector DB for semantic search + cloud storage for images
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {supabaseEnabled && connectionStatus === 'connected' && (
            <span className="flex items-center gap-1 text-xs text-emerald-500">
              <CheckCircle2 className="h-3 w-3" />
              Connected
            </span>
          )}
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="p-4 pt-0 space-y-4">
          {/* Enable Toggle */}
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>Enable Supabase</Label>
              <p className="text-xs text-muted-foreground">
                Store embeddings and assets in Supabase
              </p>
            </div>
            <Switch
              checked={supabaseEnabled}
              onCheckedChange={(checked) => updateEnvConfig({ supabaseEnabled: checked })}
            />
          </div>

          {supabaseEnabled && (
            <>
              {/* Supabase URL */}
              <div className="space-y-2">
                <Label htmlFor="supabase-url">Supabase Project URL</Label>
                <Input
                  id="supabase-url"
                  type="url"
                  placeholder="https://xxxxx.supabase.co"
                  value={supabaseUrl}
                  onChange={(e) => updateEnvConfig({ supabaseUrl: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Found in Project Settings → API
                </p>
              </div>

              {/* Anon Key */}
              <div className="space-y-2">
                <Label htmlFor="supabase-anon-key">Anon (Public) Key</Label>
                <div className="relative">
                  <Input
                    id="supabase-anon-key"
                    type={showAnonKey ? 'text' : 'password'}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    value={supabaseAnonKey}
                    onChange={(e) => updateEnvConfig({ supabaseAnonKey: e.target.value })}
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
              </div>

              {/* Service Role Key (Optional) */}
              <div className="space-y-2">
                <Label htmlFor="supabase-service-key">Service Role Key (Optional)</Label>
                <div className="relative">
                  <Input
                    id="supabase-service-key"
                    type={showServiceKey ? 'text' : 'password'}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    value={supabaseServiceKey}
                    onChange={(e) => updateEnvConfig({ supabaseServiceKey: e.target.value })}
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
                  Required for admin operations like storage management
                </p>
              </div>

              {/* Embedding Model */}
              <div className="space-y-2">
                <Label htmlFor="embedding-model">Embedding Model</Label>
                <Select
                  value={embeddingModel}
                  onValueChange={(value) => updateEnvConfig({ 
                    supabaseEmbeddingModel: value as 'openai' | 'ollama' | 'voyage' 
                  })}
                >
                  <SelectTrigger id="embedding-model">
                    <SelectValue placeholder="Select model" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="openai">OpenAI (ada-002) - 1536 dims</SelectItem>
                    <SelectItem value="ollama">Ollama (local) - varies</SelectItem>
                    <SelectItem value="voyage">Voyage AI - 1024 dims</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Connection Actions */}
              <div className="flex items-center gap-2">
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

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleProvisionProject}
                  disabled={isProvisioning || connectionStatus !== 'connected'}
                >
                  {isProvisioning ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Provisioning...
                    </>
                  ) : (
                    <>
                      <Cloud className="h-4 w-4 mr-2" />
                      Provision Project
                    </>
                  )}
                </Button>
              </div>

              {/* Status Message */}
              {statusMessage && (
                <div className={`flex items-center gap-2 text-sm ${
                  connectionStatus === 'connected' ? 'text-emerald-500' : 
                  connectionStatus === 'error' ? 'text-destructive' : 'text-muted-foreground'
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
              <div className="bg-muted/50 rounded-lg p-3 space-y-2">
                <p className="text-xs font-medium text-muted-foreground">What Supabase provides:</p>
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Database className="h-3 w-3" />
                    Vector search (pgvector)
                  </div>
                  <div className="flex items-center gap-2">
                    <Image className="h-3 w-3" />
                    Image storage
                  </div>
                  <div className="flex items-center gap-2">
                    <FileText className="h-3 w-3" />
                    Document sync
                  </div>
                  <div className="flex items-center gap-2">
                    <Cloud className="h-3 w-3" />
                    Cloud backup
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
