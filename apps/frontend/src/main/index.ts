// Load environment variables from .env files before any other imports
import * as dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load from multiple possible .env locations
// __dirname in built output is: apps/frontend/out/main
// Need to navigate to various .env locations
const envPaths = [
  resolve(__dirname, '../../.env'),              // apps/frontend/.env
  resolve(__dirname, '../../src/../.env'),       // apps/frontend/.env (alt)
  resolve(__dirname, '../../../.env'),           // apps/.env
  resolve(__dirname, '../../../../.env'),        // project root .env
  resolve(__dirname, '../../../backend/.env'),   // apps/backend/.env
  resolve(process.cwd(), '.env'),                // Current working directory
  resolve(process.cwd(), 'apps/backend/.env'),   // cwd/apps/backend/.env
];

for (const envPath of envPaths) {
  if (existsSync(envPath)) {
    const result = dotenv.config({ path: envPath });
    if (!result.error) {
      console.log('[ENV] Loaded:', envPath);
    }
  }
}

// Log which API keys are available (masked)
if (process.env.OPENAI_API_KEY) {
  console.log('[ENV] OPENAI_API_KEY: ***' + process.env.OPENAI_API_KEY.slice(-4));
}
if (process.env.PERPLEXITY_API_KEY) {
  console.log('[ENV] PERPLEXITY_API_KEY: ***' + process.env.PERPLEXITY_API_KEY.slice(-4));
}

import { app, BrowserWindow, shell, nativeImage } from 'electron';
import { readFileSync } from 'fs';
import { join } from 'path';
import { electronApp, optimizer, is } from '@electron-toolkit/utils';
import { setupIpcHandlers } from './ipc-setup';
import { AgentManager } from './agent';
import { TerminalManager } from './terminal-manager';
import { pythonEnvManager } from './python-env-manager';
import { getUsageMonitor } from './claude-profile/usage-monitor';
import { initializeUsageMonitorForwarding } from './ipc-handlers/terminal-handlers';
import { stateSyncService } from './supabase/state-sync-service';
import { initSlackTaskIntegration } from './services/slack-task-integration';
import { initializeAppUpdater } from './app-updater';
import { DEFAULT_APP_SETTINGS } from '../shared/constants';
import { readSettingsFile } from './settings-utils';
import type { AppSettings } from '../shared/types';
import { initializeEventBus } from './event-bus/integration-example';
import { getEventBus } from './event-bus/event-bus';
import { taskLogService } from './task-log-service';
import { fileWatcher } from './file-watcher';

/**
 * Load app settings synchronously (for use during startup).
 * This is a simple merge with defaults - no migrations or auto-detection.
 */
function loadSettingsSync(): AppSettings {
  const savedSettings = readSettingsFile();
  return { ...DEFAULT_APP_SETTINGS, ...savedSettings } as AppSettings;
}

// Get icon path based on platform
function getIconPath(): string {
  // In dev mode, __dirname is out/main, so we go up to project root then into resources
  // In production, resources are in the app's resources folder
  const resourcesPath = is.dev
    ? join(__dirname, '../../resources')
    : join(process.resourcesPath);

  let iconName: string;
  if (process.platform === 'darwin') {
    // Use PNG in dev mode (works better), ICNS in production
    iconName = is.dev ? 'icon-256.png' : 'icon.icns';
  } else if (process.platform === 'win32') {
    iconName = 'icon.ico';
  } else {
    iconName = 'icon.png';
  }

  const iconPath = join(resourcesPath, iconName);
  return iconPath;
}

// Keep a global reference of the window object to prevent garbage collection
let mainWindow: BrowserWindow | null = null;
let agentManager: AgentManager | null = null;
let terminalManager: TerminalManager | null = null;

function createWindow(): void {
  // Create the browser window
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 15, y: 10 },
    icon: getIconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false // Prevent terminal lag when window loses focus
    }
  });

  // Show window maximized when ready to avoid visual flash
  mainWindow.on('ready-to-show', () => {
    mainWindow?.maximize();
    mainWindow?.show();
  });

  // Handle external links
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  // Load the renderer
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }

  // Open DevTools in development
  if (is.dev) {
    mainWindow.webContents.openDevTools({ mode: 'right' });
  }

  // Clean up on close
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Set app name before ready (for dock tooltip on macOS in dev mode)
app.setName('XAHEEN');
if (process.platform === 'darwin') {
  // Force the name to appear in dock on macOS
  app.name = 'XAHEEN';
}

// Initialize the application
app.whenReady().then(() => {
  // Set app user model id for Windows
  electronApp.setAppUserModelId('com.autoclaude.ui');

  // Set dock icon on macOS
  if (process.platform === 'darwin') {
    const iconPath = getIconPath();
    try {
      const icon = nativeImage.createFromPath(iconPath);
      if (!icon.isEmpty()) {
        app.dock?.setIcon(icon);
      }
    } catch (e) {
      console.warn('Could not set dock icon:', e);
    }
  }

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // ============================================================================
  // Initialize Event Bus (Event-Driven Integration System)
  // ============================================================================
  console.warn('[main] Initializing Event Bus...');
  initializeEventBus(() => mainWindow);
  console.warn('[main] ✓ Event Bus initialized - All features connected');

  // Initialize agent manager
  agentManager = new AgentManager();

  // Initialize Slack task integration (listens to agent events)
  initSlackTaskIntegration(agentManager);

  // Load settings and configure agent manager with Python and xaheen paths
  try {
    const settingsPath = join(app.getPath('userData'), 'settings.json');
    if (existsSync(settingsPath)) {
      const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
      if (settings.pythonPath || settings.autoBuildPath) {
        console.warn('[main] Configuring AgentManager with settings:', {
          pythonPath: settings.pythonPath,
          autoBuildPath: settings.autoBuildPath
        });
        agentManager.configure(settings.pythonPath, settings.autoBuildPath);
      }
    }
  } catch (error) {
    console.warn('[main] Failed to load settings for agent configuration:', error);
  }

  // Initialize terminal manager
  terminalManager = new TerminalManager(() => mainWindow);

  // Setup IPC handlers (pass pythonEnvManager for Python path management)
  setupIpcHandlers(agentManager, terminalManager, () => mainWindow, pythonEnvManager);

  // Create window
  createWindow();

  // Initialize Supabase state sync service for cloud backup
  stateSyncService.initialize().then(initialized => {
    if (initialized) {
      console.warn('[main] Supabase state sync service initialized');
    } else {
      console.warn('[main] Supabase state sync running in offline mode');
    }
  }).catch(err => {
    console.warn('[main] Failed to initialize state sync:', err);
  });

  // Initialize usage monitoring after window is created
  if (mainWindow) {
    // Setup event forwarding from usage monitor to renderer
    initializeUsageMonitorForwarding(mainWindow);

    // Start the usage monitor
    const usageMonitor = getUsageMonitor();
    usageMonitor.start();
    console.warn('[main] Usage monitor initialized and started');

    // Log debug mode status
    const isDebugMode = process.env.DEBUG === 'true';
    if (isDebugMode) {
      console.warn('[main] ========================================');
      console.warn('[main] DEBUG MODE ENABLED (DEBUG=true)');
      console.warn('[main] ========================================');
    }

    // Initialize app auto-updater (only in production, or when DEBUG_UPDATER is set)
    const forceUpdater = process.env.DEBUG_UPDATER === 'true';
    if (app.isPackaged || forceUpdater) {
      // Load settings to get beta updates preference
      const settings = loadSettingsSync();
      const betaUpdates = settings.betaUpdates ?? false;

      initializeAppUpdater(mainWindow, betaUpdates);
      console.warn('[main] App auto-updater initialized');
      console.warn(`[main] Beta updates: ${betaUpdates ? 'enabled' : 'disabled'}`);
      if (forceUpdater && !app.isPackaged) {
        console.warn('[main] Updater forced in dev mode via DEBUG_UPDATER=true');
        console.warn('[main] Note: Updates won\'t actually work in dev mode');
      }
    } else {
      console.warn('[main] ========================================');
      console.warn('[main] App auto-updater DISABLED (development mode)');
      console.warn('[main] To test updater logging, set DEBUG_UPDATER=true');
      console.warn('[main] Note: Actual updates only work in packaged builds');
      console.warn('[main] ========================================');
    }
  }

  // macOS: re-create window when dock icon is clicked
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Cleanup before quit
app.on('before-quit', async () => {
  // Stop usage monitor
  const usageMonitor = getUsageMonitor();
  usageMonitor.stop();
  console.warn('[main] Usage monitor stopped');

  // Dispose EventBus to clear subscriptions, metrics, and listeners
  getEventBus().dispose();
  console.warn('[main] EventBus disposed');

  // Stop all task log watchers
  taskLogService.stopAllWatching();
  console.warn('[main] TaskLogService watchers stopped');

  // Stop all file watchers
  await fileWatcher.unwatchAll();
  console.warn('[main] FileWatcher stopped');

  // Kill all running agent processes
  if (agentManager) {
    await agentManager.killAll();
  }
  // Kill all terminal processes
  if (terminalManager) {
    await terminalManager.killAll();
  }
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});
