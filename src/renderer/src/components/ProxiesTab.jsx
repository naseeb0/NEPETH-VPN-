import React, { useState } from 'react';
import {
  Loader2, Activity, Search, Link2, X, Plus, Pencil, Trash2,
  ChevronRight, Check, Globe, Server,
} from 'lucide-react';

/* ── Latency badge ───────────────────────────────────────────────────────── */
const LatencyBadge = ({ latency }) => {
  if (latency == null) return null;
  if (!Number.isFinite(latency)) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 text-slate-400 dark:text-slate-600 bg-slate-100 dark:bg-white/5">
        <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
        timeout
      </span>
    );
  }
  const { cls, dot } =
    latency < 150  ? { cls: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50  dark:bg-emerald-500/10', dot: 'bg-emerald-500' } :
    latency < 400  ? { cls: 'text-amber-700  dark:text-amber-400   bg-amber-50   dark:bg-amber-500/10',   dot: 'bg-amber-400'  } :
                     { cls: 'text-red-700    dark:text-red-400     bg-red-50     dark:bg-red-500/10',     dot: 'bg-red-500'    };
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full shrink-0 ${cls}`}>
      <span className={`w-1 h-1 rounded-full ${dot}`} />
      {latency}ms
    </span>
  );
};

/* ── Protocol badge ──────────────────────────────────────────────────────── */
const protocolColors = {
  vless:  'text-violet-700  dark:text-violet-400  bg-violet-50  dark:bg-violet-500/10',
  vmess:  'text-blue-700    dark:text-blue-400    bg-blue-50    dark:bg-blue-500/10',
  trojan: 'text-rose-700    dark:text-rose-400    bg-rose-50    dark:bg-rose-500/10',
  ss:     'text-cyan-700    dark:text-cyan-400    bg-cyan-50    dark:bg-cyan-500/10',
};
const ProtocolBadge = ({ protocol }) => {
  const p   = (protocol || '').toLowerCase();
  const cls = protocolColors[p] || 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800';
  return (
    <span className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-md shrink-0 ${cls}`}>
      {protocol || 'N/A'}
    </span>
  );
};

/* ── Node row (used in profiles + quick-load) ────────────────────────────── */
const NodeRow = ({ node, selected, onSelect }) => {
  const disabled = Boolean(node.unsupportedReason);
  return (
    <button
      onClick={() => !disabled && onSelect(node.id)}
      disabled={disabled}
      title={disabled ? node.unsupportedReason : node.name}
      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-left transition-all duration-100 disabled:opacity-40 disabled:cursor-not-allowed ${
        selected
          ? 'border-indigo-300 dark:border-emerald-500/40 bg-indigo-50 dark:bg-emerald-500/10'
          : 'border-transparent hover:bg-slate-50 dark:hover:bg-white/5'
      }`}
    >
      <ProtocolBadge protocol={node.type || node.protocol} />
      <div className="flex-1 min-w-0">
        <p className={`text-[12.5px] font-medium leading-tight truncate ${
          selected ? 'text-indigo-800 dark:text-emerald-300' : 'text-slate-700 dark:text-slate-200'
        }`}>
          {node.name || 'Unnamed'}
        </p>
        <p className="text-[10px] font-mono text-slate-400 dark:text-slate-600 truncate">
          {node.host}:{node.port}
        </p>
      </div>
      <LatencyBadge latency={node.latency} />
      {selected && <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-emerald-400 shrink-0" />}
      {disabled && <span className="text-[9px] text-slate-400 dark:text-slate-600 shrink-0">unsupported</span>}
    </button>
  );
};

/* ── Component ────────────────────────────────────────────────────────────── */
export const ProxiesTab = ({
  subscription, setSubscription, nodes, selectedNodeId, setSelectedNodeId,
  parseError, latencyTesting, handleParseSubscription, handleSelectFastest,
  handleClearSubscription,
  profiles = [], handleAddProfile, handleUpdateProfile, handleDeleteProfile,
  handleClearAllProfiles, handleTestProfile,
}) => {
  const [search, setSearch] = useState('');
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [editingProfileId, setEditingProfileId] = useState(null);
  const [profileName, setProfileName] = useState('');
  const [profileUri, setProfileUri] = useState('');
  const [profileError, setProfileError] = useState(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [expandedProfileId, setExpandedProfileId] = useState(null);
  const [testingProfileId, setTestingProfileId] = useState(null);
  const [showQuickLoad, setShowQuickLoad] = useState(false);

  /* ── Profile form ── */
  const resetProfileForm = () => {
    setEditingProfileId(null);
    setProfileName('');
    setProfileUri('');
    setProfileError(null);
  };
  const openAddProfile = () => { resetProfileForm(); setShowProfileForm(true); };
  const closeProfileForm = () => { setShowProfileForm(false); resetProfileForm(); };

  const startEditProfile = (profile) => {
    setEditingProfileId(profile.id);
    setProfileName(profile.name || '');
    setProfileUri('');
    setProfileError('Leave the URI empty to rename only, or paste a new URI to replace its nodes.');
    setShowProfileForm(true);
  };

  const saveProfile = async () => {
    if (profileBusy) return;
    if (!editingProfileId && !profileUri.trim()) return;
    setProfileError(null);
    setProfileBusy(true);
    try {
      if (editingProfileId) {
        await handleUpdateProfile(editingProfileId, profileUri.trim(), profileName.trim());
      } else {
        await handleAddProfile(profileUri.trim(), profileName.trim());
      }
      closeProfileForm();
    } catch (err) {
      setProfileError(err.message || String(err));
    } finally {
      setProfileBusy(false);
    }
  };

  const removeProfile = async (id) => {
    try { await handleDeleteProfile(id); }
    catch (err) { console.error('Delete profile failed:', err); }
  };

  const clearAllProfiles = async () => {
    if (!handleClearAllProfiles) return;
    if (!window.confirm(`Delete all ${profiles.length} saved profiles? This cannot be undone.`)) return;
    try { await handleClearAllProfiles(); setExpandedProfileId(null); }
    catch (err) { console.error('Clear all profiles failed:', err); }
  };

  const testProfile = async (id) => {
    if (!handleTestProfile || testingProfileId) return;
    setExpandedProfileId(id);
    setTestingProfileId(id);
    try { await handleTestProfile(id); }
    catch (err) { console.error('Test profile failed:', err); }
    finally { setTestingProfileId(null); }
  };

  /* ── Search filter ── */
  const q = search.trim().toLowerCase();
  const matchesNode = (n) =>
    [n.name, n.host, n.type, n.protocol].some((f) => f?.toLowerCase?.().includes(q));
  const visibleProfiles = !q
    ? profiles.map((p) => ({ ...p, _nodes: p.nodes || [] }))
    : profiles
        .map((p) => {
          const nameHit = p.name?.toLowerCase().includes(q);
          const matched = (p.nodes || []).filter(matchesNode);
          if (!nameHit && matched.length === 0) return null;
          return { ...p, _nodes: nameHit ? (p.nodes || []) : matched };
        })
        .filter(Boolean);

  const totalNodes = profiles.reduce((sum, p) => sum + (p.nodes?.length || 0), 0);

  const filteredQuickNodes = nodes.filter((n) =>
    !q || [n.name, n.host, n.type, n.protocol, n.country].some((f) => f?.toLowerCase?.().includes(q))
  );

  return (
    <div className="flex flex-col gap-4">

      {/* ── Quick test (transient, collapsible) — TOP ─────────────────── */}
      <div className="rounded-xl bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/5 overflow-hidden">
        <button
          onClick={() => setShowQuickLoad((v) => !v)}
          type="button"
          className="w-full flex items-center gap-2 px-3 py-2.5 hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors"
        >
          <ChevronRight className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 transition-transform ${showQuickLoad ? 'rotate-90' : ''}`} />
          <span className="text-[12px] font-semibold text-slate-600 dark:text-slate-300">Quick test a subscription</span>
          <span className="text-[10px] text-slate-400 dark:text-slate-600">without saving</span>
          {nodes.length > 0 && (
            <span className="ml-auto text-[10px] font-semibold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-white/5 px-1.5 py-0.5 rounded-full">
              {nodes.length} loaded
            </span>
          )}
        </button>

        {showQuickLoad && (
          <div className="border-t border-slate-100 dark:border-white/5 p-3 space-y-2.5">
            <div className="flex gap-2.5 items-start">
              <div className="flex-1 relative">
                <Link2 className="absolute left-3 top-3 w-3.5 h-3.5 text-slate-300 dark:text-slate-600 pointer-events-none" />
                <textarea
                  value={subscription}
                  onChange={(e) => setSubscription(e.target.value)}
                  placeholder="Paste subscription link or list of proxy URIs…"
                  rows={2}
                  className="w-full pl-8 pr-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0d1117]/60 border border-slate-200/80 dark:border-white/5 text-[13px] font-mono text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:focus:ring-emerald-500/30 resize-none transition-all"
                />
              </div>
              <div className="flex flex-col gap-2 shrink-0">
                <button onClick={handleParseSubscription} disabled={!subscription.trim()}
                  className="px-4 py-2.5 rounded-lg bg-indigo-600 dark:bg-emerald-500 text-white text-[13px] font-semibold hover:bg-indigo-700 dark:hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95">
                  Load
                </button>
                <button onClick={handleSelectFastest} disabled={!nodes.length || latencyTesting}
                  className="px-4 py-2.5 rounded-lg bg-white dark:bg-[#0d1117] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 text-[13px] font-semibold hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 flex items-center gap-1.5 whitespace-nowrap">
                  {latencyTesting
                    ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Testing…</>
                    : <><Activity className="w-3.5 h-3.5 text-indigo-600 dark:text-emerald-400" /> Lat. Test</>}
                </button>
              </div>
            </div>

            {parseError && (
              <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 px-3 py-1.5 rounded-lg">
                {parseError}
              </p>
            )}

            {nodes.length > 0 && (
              <div className="space-y-0.5 border-t border-slate-100 dark:border-white/5 pt-2">
                {filteredQuickNodes.map((node) => (
                  <NodeRow
                    key={node.id}
                    node={node}
                    selected={node.id === selectedNodeId}
                    onSelect={setSelectedNodeId}
                  />
                ))}
              </div>
            )}

            {subscription && handleClearSubscription && (
              <div className="flex justify-end">
                <button onClick={handleClearSubscription} type="button"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors">
                  <X className="w-3 h-3" />
                  Clear saved subscription
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Saved Profiles ───────────────────────────────────────────── */}
      <div className="flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">Saved Profiles</h2>
            {profiles.length > 0 && (
              <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
                {profiles.length} {profiles.length === 1 ? 'profile' : 'profiles'} · {totalNodes} {totalNodes === 1 ? 'node' : 'nodes'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {profiles.length > 1 && handleClearAllProfiles && (
              <button
                onClick={clearAllProfiles}
                type="button"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear all
              </button>
            )}
            <button
              onClick={showProfileForm ? closeProfileForm : openAddProfile}
              type="button"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 dark:bg-emerald-500 text-white text-[12px] font-semibold hover:bg-indigo-700 dark:hover:bg-emerald-600 shadow-sm shadow-indigo-500/25 dark:shadow-emerald-500/20 transition-all active:scale-95"
            >
              {showProfileForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showProfileForm ? 'Cancel' : 'Add Profile'}
            </button>
          </div>
        </div>

        {/* Add / Edit form */}
        {showProfileForm && (
          <div className="mb-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0d1117]/60 border border-slate-200/80 dark:border-white/5 space-y-2.5">
            <input
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Profile name (e.g. My VPS, cn-ping)"
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/10 text-[13px] text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:focus:ring-emerald-500/30 focus:border-indigo-300 dark:focus:border-emerald-500/30"
            />
            <textarea
              value={profileUri}
              onChange={(e) => setProfileUri(e.target.value)}
              placeholder="vless:// / vmess:// / trojan:// URI — or a subscription URL (https://…)"
              rows={2}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/10 text-[13px] font-mono text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:focus:ring-emerald-500/30 focus:border-indigo-300 dark:focus:border-emerald-500/30 resize-none"
            />
            {profileError && (
              <p className={`text-xs px-3 py-1.5 rounded-lg ${
                editingProfileId && profileError.startsWith('Leave')
                  ? 'text-slate-500 dark:text-slate-500 bg-slate-100 dark:bg-white/5'
                  : 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20'
              }`}>
                {profileError}
              </p>
            )}
            <div className="flex gap-2 justify-end">
              <button onClick={closeProfileForm} type="button"
                className="px-3 py-1.5 rounded-lg text-[12px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button onClick={saveProfile} disabled={(!editingProfileId && !profileUri.trim()) || profileBusy} type="button"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 dark:bg-emerald-500 text-white text-[12px] font-semibold hover:bg-indigo-700 dark:hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95">
                {profileBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {profileBusy ? 'Saving…' : editingProfileId ? 'Update' : 'Save'}
              </button>
            </div>
          </div>
        )}

        {/* Search */}
        {profiles.length > 0 && (
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-300 dark:text-slate-600 pointer-events-none" />
            <input
              type="text"
              placeholder="Search profiles and nodes…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/5 text-[13px] text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:focus:ring-emerald-500/30 transition-all"
            />
          </div>
        )}

        {/* Profiles list — grows naturally, the whole page scrolls */}
        <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/5 shadow-sm shadow-slate-200/40 dark:shadow-none overflow-hidden">
          {profiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 text-slate-400 dark:text-slate-600 px-6 py-16 text-center">
              <Server className="w-9 h-9" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">No saved profiles</p>
              <p className="text-xs max-w-xs text-slate-400 dark:text-slate-700">
                Click <span className="font-semibold text-indigo-600 dark:text-emerald-400">Add Profile</span> and paste a
                vless://, vmess://, or trojan:// URI — or a whole subscription URL to import every node at once.
              </p>
            </div>
          ) : visibleProfiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-600 py-16">
              <Search className="w-7 h-7" />
              <p className="text-sm font-medium">No matches for “{search}”</p>
            </div>
          ) : (
            <div className="p-2 space-y-1.5">
              {visibleProfiles.map((profile) => {
                const allNodes = profile.nodes || [];
                const shownNodes = profile._nodes;
                const nodeCount = allNodes.length;
                const expanded = Boolean(q) || expandedProfileId === profile.id;
                const containsSelected = allNodes.some((n) => n.id === selectedNodeId);
                const testing = testingProfileId === profile.id;
                const protocols = [...new Set(allNodes.map((n) => (n.type || '').toLowerCase()).filter(Boolean))];

                return (
                  <div
                    key={profile.id}
                    className={`rounded-xl border transition-colors ${
                      containsSelected
                        ? 'border-indigo-300 dark:border-emerald-500/40 bg-indigo-50/40 dark:bg-emerald-500/[0.04]'
                        : 'border-slate-200/70 dark:border-white/5 bg-white dark:bg-[#0d1117]/40'
                    }`}
                  >
                    {/* Header row */}
                    <div className="flex items-center gap-2 pl-2 pr-2.5 py-2">
                      <button
                        onClick={() => setExpandedProfileId(expanded && !q ? null : profile.id)}
                        type="button"
                        className="flex items-center gap-2 flex-1 min-w-0 text-left"
                      >
                        <ChevronRight className={`w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[13.5px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                              {profile.name}
                            </span>
                            {containsSelected && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-emerald-400 shrink-0">
                                <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-emerald-500" />
                                active
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            {profile.sourceUri && <Globe className="w-3 h-3 text-slate-300 dark:text-slate-600 shrink-0" />}
                            {protocols.slice(0, 3).map((p) => <ProtocolBadge key={p} protocol={p} />)}
                            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-600">
                              {nodeCount} {nodeCount === 1 ? 'node' : 'nodes'}
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Actions */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        {nodeCount > 1 && handleTestProfile && (
                          <button
                            onClick={() => testProfile(profile.id)}
                            disabled={testing}
                            type="button"
                            title="Find fastest node"
                            className="p-1.5 rounded-md text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors disabled:opacity-50"
                          >
                            {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
                          </button>
                        )}
                        <button
                          onClick={() => startEditProfile(profile)}
                          type="button" title="Edit / rename"
                          className="p-1.5 rounded-md text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => removeProfile(profile.id)}
                          type="button" title="Delete"
                          className="p-1.5 rounded-md text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Expanded nodes (sub-category) */}
                    {expanded && (
                      <div className="border-t border-slate-100 dark:border-white/5 p-1.5 space-y-0.5">
                        {shownNodes.length === 0 ? (
                          <p className="px-2.5 py-2 text-[11px] text-slate-400 dark:text-slate-600">No nodes in this profile.</p>
                        ) : (
                          shownNodes.map((node) => (
                            <NodeRow
                              key={node.id}
                              node={node}
                              selected={node.id === selectedNodeId}
                              onSelect={setSelectedNodeId}
                            />
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
