import { app, BrowserWindow, ipcMain } from 'electron';
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import axios from 'axios';
import { parseSubscription, parseProxyUri } from './network/subscription.js';
import { rankNodesByLatency } from './network/latency.js';
import { startXray, stopXray, getXrayStatus } from './xray/xray-manager.js';
import { getSystemProxyStatus, setSystemProxy } from './system/proxy-manager.js';
import { listPolicies, addPolicy, removePolicy } from './storage/policies.js';
import {
  getSubscription,
  saveSubscription,
  clearSubscription
} from './storage/subscription.js';
import {
  listProfiles,
  addProfile,
  updateProfile,
  deleteProfile,
  clearAllProfiles
} from './storage/profiles.js';

const LOCAL_PROXY_HOST = '127.0.0.1';
const LOCAL_SOCKS_PORT = 10808;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let mainWindow;
let cachedNodes = [];
/** True after a successful start-vpn; used to clear system proxy on app quit. */
let sessionVpnActive = false;

async function clearVpnSession(reason) {
  sessionVpnActive = false;
  try {
    await setSystemProxy(false, LOCAL_PROXY_HOST, LOCAL_SOCKS_PORT);
  } catch (error) {
    console.error(`[nepeth] Failed to disable system proxy (${reason}):`, error.message);
  }
  stopXray(`session cleanup: ${reason}`);
}

let quitCleanupStarted = false;

async function resolveSubscriptionInput(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  if (/^https?:\/\//i.test(trimmed)) {
    const response = await axios.get(trimmed, {
      timeout: 20000,
      proxy: false, // Bypass any system proxy that might be active
      responseType: 'text',
      transformResponse: [(data) => data]
    });

    if (typeof response.data === 'string') return response.data;
    if (Buffer.isBuffer(response.data)) return response.data.toString('utf-8');
    return JSON.stringify(response.data);
  }

  return trimmed;
}

const preloadPath = (() => {
  const preloadCjs = join(__dirname, '../preload/preload.cjs');
  if (existsSync(preloadCjs)) return preloadCjs;
  const preloadMjs = join(__dirname, '../preload/preload.mjs');
  if (existsSync(preloadMjs)) return preloadMjs;
  return join(__dirname, '../preload/preload.js');
})();

function createWindow() {
  const isMac = process.platform === 'darwin';
  const iconPng = join(__dirname, '../../build/icon.png');
  const hasIcon = existsSync(iconPng);
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    // Window/taskbar icon for Windows & Linux (macOS uses the bundle .icns).
    ...(!isMac && hasIcon ? { icon: iconPng } : {}),
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 16, y: 18 }
        }
      : {
          autoHideMenuBar: true
        }),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    }
  });

  const devServerUrl = process.env.ELECTRON_RENDERER_URL || process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }

  mainWindow.webContents.on('did-fail-load', (_event, code, desc, url) => {
    console.error(`Renderer failed to load (${code}): ${desc} at ${url}`);
  });
}

app.whenReady().then(() => {
  // Dock icon during local `npm run dev` on macOS (packaged builds use the
  // bundle .icns). Guarded so a missing file never breaks startup.
  if (process.platform === 'darwin' && app.dock) {
    const dockIcon = join(__dirname, '../../build/icon.png');
    if (existsSync(dockIcon)) app.dock.setIcon(dockIcon);
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', (event) => {
  if (quitCleanupStarted) return;
  if (!sessionVpnActive && getXrayStatus() !== 'connected') return;

  event.preventDefault();
  quitCleanupStarted = true;
  void (async () => {
    await clearVpnSession('app quit');
    app.exit(0);
  })();
});

// Xray-core Orchestrator logic
ipcMain.handle('start-vpn', async (_event, node) => {
  try {
    if (!node) {
      return { success: false, error: 'No node selected.' };
    }

    console.log(`Starting Xray for ${node.type || 'node'} ${node.host || ''}:${node.port || ''}`);
    await startXray(node, {
      onStatus: (status, meta = {}) => {
        if (mainWindow) {
          mainWindow.webContents.send('vpn-status', {
            state: status,
            ...(meta.unexpectedExit ? { unexpectedExit: true } : {})
          });
        }
        if (status === 'disconnected' && meta.unexpectedExit) {
          void clearVpnSession('Xray exited unexpectedly');
        }
      }
    });

    try {
      await setSystemProxy(true, LOCAL_PROXY_HOST, LOCAL_SOCKS_PORT);
    } catch (proxyError) {
      stopXray('system proxy could not be enabled after Xray start');
      return { success: false, error: proxyError.message };
    }

    // Xray can exit right after "started" (bad config, port conflict). Do not report success if the process is gone.
    if (getXrayStatus() !== 'connected') {
      try {
        await setSystemProxy(false, LOCAL_PROXY_HOST, LOCAL_SOCKS_PORT);
      } catch {
        /* ignore */
      }
      if (mainWindow) {
        mainWindow.webContents.send('vpn-status', { state: 'disconnected' });
      }
      return {
        success: false,
        error:
          'Xray exited right after starting. Check that ports 10808/10809 are free, xray is up to date, and the node is valid.'
      };
    }

    sessionVpnActive = true;

    if (mainWindow) {
      mainWindow.webContents.send('vpn-status', { state: 'connected' });
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('stop-vpn', async () => {
  try {
    await setSystemProxy(false, LOCAL_PROXY_HOST, LOCAL_SOCKS_PORT);
  } catch (error) {
    console.error('Failed to disable system proxy:', error);
  }
  sessionVpnActive = false;
  stopXray('stop-vpn IPC');
  return { success: true };
});

ipcMain.handle('get-vpn-status', () => ({ state: getXrayStatus() }));

ipcMain.handle('get-system-proxy-status', async () => {
  try {
    return await getSystemProxyStatus();
  } catch (error) {
    return { supported: false, enabled: false, reason: error.message };
  }
});

ipcMain.handle('set-system-proxy', async (_event, enabled) => {
  try {
    return await setSystemProxy(Boolean(enabled), LOCAL_PROXY_HOST, LOCAL_SOCKS_PORT);
  } catch (error) {
    return { supported: false, enabled: false, reason: error.message };
  }
});

ipcMain.handle('parse-subscription', async (_event, raw) => {
  try {
    const payload = await resolveSubscriptionInput(raw);
    const nodes = parseSubscription(payload || '');
    cachedNodes = nodes;
    if (nodes.length === 0) {
      return {
        success: false,
        error: 'No supported nodes found. Provide V2Ray base64 or Clash YAML.'
      };
    }
    return { success: true, nodes };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('policies:list', async () => {
  try {
    const policies = await listPolicies();
    return { success: true, policies };
  } catch (error) {
    return { success: false, error: error.message, policies: [] };
  }
});

ipcMain.handle('policies:add', async (_event, domain) => {
  try {
    const policy = await addPolicy(domain);
    return { success: true, policy };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('policies:remove', async (_event, id) => {
  try {
    const policies = await removePolicy(id);
    return { success: true, policies };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('subscription:get', async () => {
  try {
    const url = await getSubscription();
    return { success: true, url };
  } catch (error) {
    return { success: false, error: error.message, url: '' };
  }
});

ipcMain.handle('subscription:save', async (_event, url) => {
  try {
    const saved = await saveSubscription(url);
    return { success: true, url: saved };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('subscription:clear', async () => {
  try {
    await clearSubscription();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('profiles:list', async () => {
  try {
    const profiles = await listProfiles();
    return { success: true, profiles };
  } catch (error) {
    return { success: false, error: error.message, profiles: [] };
  }
});

async function resolveNodesFromInput(input) {
  if (/^https?:\/\//i.test(input)) {
    const payload = await resolveSubscriptionInput(input);
    const parsed = parseSubscription(payload || '');
    const valid = parsed.filter(
      (n) => n && n.host && !n.unsupportedReason && n.type !== 'invalid'
    );
    if (valid.length === 0) throw new Error('No supported nodes found at that URL');
    return { nodes: valid, sourceUri: input };
  }
  return { nodes: [parseProxyUri(input)], sourceUri: undefined };
}

ipcMain.handle('profiles:add', async (_event, { uri, name } = {}) => {
  try {
    const input = String(uri || '').trim();
    if (!input) throw new Error('Empty URI');
    const { nodes, sourceUri } = await resolveNodesFromInput(input);
    const profile = await addProfile({ name, sourceUri, nodes });
    return { success: true, profile };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('profiles:update', async (_event, { id, uri, name } = {}) => {
  try {
    const input = String(uri || '').trim();
    // Rename-only path: no URI provided, just change the label
    if (!input) {
      const profile = await updateProfile(id, { name });
      return { success: true, profile };
    }
    const { nodes, sourceUri } = await resolveNodesFromInput(input);
    const profile = await updateProfile(id, { name, sourceUri, nodes });
    return { success: true, profile };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('profiles:delete', async (_event, id) => {
  try {
    const profiles = await deleteProfile(id);
    return { success: true, profiles };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('profiles:clear-all', async () => {
  try {
    await clearAllProfiles();
    return { success: true, profiles: [] };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('select-fastest', async (_event, payload = {}) => {
  const list = Array.isArray(payload.nodes) && payload.nodes.length > 0 ? payload.nodes : cachedNodes;
  if (!list || list.length === 0) {
    return { success: false, error: 'No nodes available to test' };
  }

  const { fastest, results } = await rankNodesByLatency(list, payload.timeoutMs);
  cachedNodes = results;
  return { success: true, fastest, results };
});
