import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('api', {
  /** `darwin` | `win32` | `linux` — from Node (preload); use for UI layout only */
  platform: process.platform,
  startVpn: (config) => ipcRenderer.invoke('start-vpn', config),
  stopVpn: () => ipcRenderer.invoke('stop-vpn'),
  getVpnStatus: () => ipcRenderer.invoke('get-vpn-status'),
  getSystemProxyStatus: () => ipcRenderer.invoke('get-system-proxy-status'),
  setSystemProxy: (enabled) => ipcRenderer.invoke('set-system-proxy', enabled),
  parseSubscription: (raw) => ipcRenderer.invoke('parse-subscription', raw),
  selectFastest: (nodes, timeoutMs) => ipcRenderer.invoke('select-fastest', { nodes, timeoutMs }),
  listPolicies: () => ipcRenderer.invoke('policies:list'),
  addPolicy: (domain) => ipcRenderer.invoke('policies:add', domain),
  removePolicy: (id) => ipcRenderer.invoke('policies:remove', id),
  getSubscription: () => ipcRenderer.invoke('subscription:get'),
  saveSubscription: (url) => ipcRenderer.invoke('subscription:save', url),
  clearSubscription: () => ipcRenderer.invoke('subscription:clear'),
  listProfiles: () => ipcRenderer.invoke('profiles:list'),
  addProfile: (uri, name) => ipcRenderer.invoke('profiles:add', { uri, name }),
  updateProfile: (id, uri, name) => ipcRenderer.invoke('profiles:update', { id, uri, name }),
  deleteProfile: (id) => ipcRenderer.invoke('profiles:delete', id),
  clearAllProfiles: () => ipcRenderer.invoke('profiles:clear-all'),
  onVpnStatusChange: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on('vpn-status', handler);
    return () => ipcRenderer.removeListener('vpn-status', handler);
  }
});
