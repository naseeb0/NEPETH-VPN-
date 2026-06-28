import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Network, Settings, Shield } from 'lucide-react';
import { HomeTab }     from './HomeTab';
import { ProxiesTab }  from './ProxiesTab';
import { PoliciesTab } from './PoliciesTab';
import { SettingsTab } from './SettingsTab';
import { Logo }        from './Logo';
import { ThemeProvider, useTheme } from '../context/ThemeContext';

const AppShell = () => {
  const { isDark } = useTheme();

  const [activeTab,      setActiveTab]      = useState('home');
  const [subscription,   setSubscription]   = useState('');
  const [nodes,          setNodes]          = useState([]);
  const [profiles,       setProfiles]       = useState([]);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [status,         setStatus]         = useState('disconnected');
  const [speed,          setSpeed]          = useState({ up: 0, down: 0 });
  const [latencyTesting, setLatencyTesting] = useState(false);
  const [parseError,     setParseError]     = useState(null);
  const [connectError,   setConnectError]   = useState(null);
  const [proxyEnabled,   setProxyEnabled]   = useState(false);
  const [proxySupported, setProxySupported] = useState(true);
  const [proxyError,     setProxyError]     = useState(null);
  const [proxyBusy,      setProxyBusy]      = useState(false);

  useEffect(() => {
    (async () => {
      try {
        checkProxyState();
        const stats = await window.api.getVpnStatus();
        if (stats?.state) setStatus(stats.state);
        const saved = await window.api.getSubscription();
        if (saved?.url) setSubscription(saved.url);
        const profs = await window.api.listProfiles();
        if (profs?.success && Array.isArray(profs.profiles)) setProfiles(profs.profiles);
      } catch (err) { console.error('App init error:', err); }
    })();
    const cleanup = window.api.onVpnStatusChange((update) => {
      const state = typeof update === 'string' ? update : update?.state;
      if (state) setStatus(state);
      if (update?.speed) setSpeed(update.speed);
    });
    return () => { if (cleanup) cleanup(); };
  }, []);

  const checkProxyState = async () => {
    try {
      const state = await window.api.getSystemProxyStatus();
      setProxySupported(Boolean(state?.supported !== false));
      setProxyEnabled(Boolean(state?.enabled));
    } catch (err) { console.error(err); }
  };

  const handleToggleProxy = async () => {
    if (!proxySupported || proxyBusy) return;
    setProxyBusy(true);
    setProxyError(null);
    try {
      if (proxyEnabled) { await window.api.setSystemProxy(false); setProxyEnabled(false); }
      else              { await window.api.setSystemProxy(true);  setProxyEnabled(true);  }
    } catch (err) { setProxyError(err.message || String(err)); }
    finally { setProxyBusy(false); }
  };

  const handleParseSubscription = async () => {
    setParseError(null);
    try {
      const result = await window.api.parseSubscription(subscription);
      if (result.error) throw new Error(result.error);
      setNodes(result.nodes || []);
      if (!selectedNodeId && result.nodes?.length > 0) setSelectedNodeId(result.nodes[0].id);
      window.api.saveSubscription(subscription).catch((err) => {
        console.error('Failed to persist subscription:', err);
      });
    } catch (err) { setParseError(err.message); }
  };

  const handleClearSubscription = async () => {
    try {
      await window.api.clearSubscription();
    } catch (err) {
      console.error('Failed to clear saved subscription:', err);
    }
    setSubscription('');
    setNodes([]);
    setSelectedNodeId(null);
    setParseError(null);
  };

  const handleAddProfile = async (uri, name) => {
    const result = await window.api.addProfile(uri, name);
    if (!result?.success) throw new Error(result?.error || 'Failed to add profile');
    setProfiles((prev) => [...prev, result.profile]);
    return result.profile;
  };

  const handleUpdateProfile = async (id, uri, name) => {
    const result = await window.api.updateProfile(id, uri, name);
    if (!result?.success) throw new Error(result?.error || 'Failed to update profile');
    setProfiles((prev) => prev.map((p) => (p.id === id ? result.profile : p)));
    return result.profile;
  };

  const handleDeleteProfile = async (id) => {
    const deletedProfile = profiles.find((p) => p.id === id);
    const deletedNodeIds = new Set((deletedProfile?.nodes || []).map((n) => n.id));
    const result = await window.api.deleteProfile(id);
    if (!result?.success) throw new Error(result?.error || 'Failed to delete profile');
    setProfiles(Array.isArray(result.profiles) ? result.profiles : []);
    if (selectedNodeId && deletedNodeIds.has(selectedNodeId)) setSelectedNodeId(null);
  };

  const handleClearAllProfiles = async () => {
    const result = await window.api.clearAllProfiles();
    if (!result?.success) throw new Error(result?.error || 'Failed to clear profiles');
    const allNodeIds = new Set(profiles.flatMap((p) => (p.nodes || []).map((n) => n.id)));
    setProfiles([]);
    if (selectedNodeId && allNodeIds.has(selectedNodeId)) setSelectedNodeId(null);
  };

  const handleTestProfile = async (profileId) => {
    const profile = profiles.find((p) => p.id === profileId);
    if (!profile?.nodes?.length) return;
    const res = await window.api.selectFastest(profile.nodes);
    if (res?.success && Array.isArray(res.results)) {
      setProfiles((prev) =>
        prev.map((p) => (p.id === profileId ? { ...p, nodes: res.results } : p))
      );
      if (res.fastest) setSelectedNodeId(res.fastest.id);
    }
  };

  const handleSelectFastest = async () => {
    if (!nodes.length) return;
    setLatencyTesting(true);
    try {
      const res = await window.api.selectFastest(nodes);
      if (res?.success && Array.isArray(res.results)) {
        setNodes(res.results);
        if (res.fastest) setSelectedNodeId(res.fastest.id);
      } else if (Array.isArray(res)) setNodes(res);
    } catch (err) { console.error('Latency error:', err); }
    finally { setLatencyTesting(false); }
  };

  const handleConnect = async () => {
    setConnectError(null);
    if (status === 'connected') {
      setStatus('disconnecting');
      await window.api.stopVpn();
      try { await window.api.setSystemProxy(false); } catch {}
      setSpeed({ up: 0, down: 0 });
      setStatus('disconnected');
      setProxyEnabled(false);
    } else {
      const node =
        nodes.find(n => n.id === selectedNodeId) ||
        profiles.flatMap(p => p.nodes || []).find(n => n.id === selectedNodeId);
      if (!node) return;
      setStatus('connecting');
      try {
        const res = await window.api.startVpn(node);
        if (res.error) throw new Error(res.error);
        await checkProxyState();
        const live = await window.api.getVpnStatus();
        if (live?.state !== 'connected') throw new Error('Xray is not running. It may have exited immediately.');
        setStatus('connected');
      } catch (err) {
        setConnectError(err.message || String(err));
        try { await window.api.stopVpn(); } catch {}
        try { await window.api.setSystemProxy(false); setProxyEnabled(false); } catch {}
        setStatus('disconnected');
      }
    }
  };

  const selectedNode =
    nodes.find(n => n.id === selectedNodeId) ||
    profiles.flatMap(p => p.nodes || []).find(n => n.id === selectedNodeId);
  const isMacShell   = typeof window !== 'undefined' && window.api?.platform === 'darwin';

  const tabs = [
    { id: 'home',     label: 'Dashboard', icon: LayoutDashboard },
    { id: 'proxies',  label: 'Proxies',   icon: Network         },
    { id: 'policies', label: 'Policies',  icon: Shield          },
    { id: 'settings', label: 'Settings',  icon: Settings        },
  ];

  return (
    <div className={`flex h-screen w-full overflow-hidden select-none ${isDark ? 'dark' : ''}`}>
      <div className="flex h-full w-full bg-white dark:bg-[#0d1117] text-slate-800 dark:text-slate-200">

        {/* ── Sidebar ── */}
        <aside className="w-56 shrink-0 flex flex-col bg-white dark:bg-[#161b22] border-r border-slate-200/70 dark:border-white/5 z-10">

          {/* Logo */}
          <div
            className="h-14 flex items-center border-b border-slate-100 dark:border-white/5 shrink-0"
            style={{ WebkitAppRegion: 'drag' }}
          >
            <div className={`flex items-center gap-2.5 ${isMacShell ? 'pl-[80px]' : 'pl-5'}`}>
              <Logo size={24} className="shrink-0" />
              <span className="text-[13px] font-black tracking-[0.12em] text-slate-900 dark:text-white uppercase">
                Nepeth
              </span>
            </div>
          </div>

          {/* Nav */}
          <nav className="flex-1 px-2 py-3 space-y-0.5">
            {tabs.map(tab => {
              const Icon   = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  style={{ WebkitAppRegion: 'no-drag' }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-all duration-100 ${
                    active
                      ? 'bg-indigo-50 dark:bg-emerald-500/15 text-indigo-700 dark:text-emerald-400 shadow-sm shadow-indigo-500/5 dark:shadow-emerald-500/5'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`} />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Xray status */}
          <div className="px-3 pb-4 border-t border-slate-100/80 dark:border-white/5 pt-3">
            <div className="flex items-center gap-2.5 px-2 py-2">
              <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                status === 'connected' ? 'bg-emerald-500' :
                status === 'connecting' ? 'bg-amber-400 animate-pulse' :
                'bg-slate-300 dark:bg-slate-600'
              }`} />
              <div className="min-w-0">
                <p className="text-[11px] text-slate-400 dark:text-slate-500">Xray Core</p>
                <p className={`text-xs font-semibold ${
                  status === 'connected' ? 'text-emerald-600 dark:text-emerald-400' :
                  status === 'connecting' ? 'text-amber-600 dark:text-amber-400' :
                  'text-slate-600 dark:text-slate-400'
                }`}>
                  {status === 'connected' ? 'Running' : status === 'connecting' ? 'Starting…' : 'Idle'}
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* ── Main Content ── */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50/60 dark:bg-[#0d1117]">
          <div className="h-14 shrink-0 bg-white/80 dark:bg-[#0d1117] border-b border-slate-200/70 dark:border-white/5 backdrop-blur" style={{ WebkitAppRegion: 'drag' }} />

          <main className="flex-1 overflow-y-auto p-7 scrollbar-thin">
            {activeTab === 'home'     && <HomeTab status={status} selectedNode={selectedNode} speed={speed} handleConnect={handleConnect} connectError={connectError} proxyEnabled={proxyEnabled} proxySupported={proxySupported} proxyError={proxyError} proxyBusy={proxyBusy} handleToggleProxy={handleToggleProxy} />}
            {activeTab === 'proxies'  && <ProxiesTab subscription={subscription} setSubscription={setSubscription} nodes={nodes} profiles={profiles} selectedNodeId={selectedNodeId} setSelectedNodeId={setSelectedNodeId} parseError={parseError} latencyTesting={latencyTesting} handleParseSubscription={handleParseSubscription} handleSelectFastest={handleSelectFastest} handleClearSubscription={handleClearSubscription} handleAddProfile={handleAddProfile} handleUpdateProfile={handleUpdateProfile} handleDeleteProfile={handleDeleteProfile} handleClearAllProfiles={handleClearAllProfiles} handleTestProfile={handleTestProfile} />}
            {activeTab === 'policies' && <PoliciesTab vpnStatus={status} />}
            {activeTab === 'settings' && <SettingsTab />}
          </main>
        </div>
      </div>
    </div>
  );
};

const Dashboard = () => (
  <ThemeProvider>
    <AppShell />
  </ThemeProvider>
);

export default Dashboard;
