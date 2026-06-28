import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Shield, Loader2, AlertTriangle, Globe } from 'lucide-react';

export const PoliciesTab = ({ vpnStatus }) => {
  const [policies, setPolicies] = useState([]);
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.api.listPolicies();
        if (res?.success) setPolicies(res.policies || []);
      } catch (err) { console.error('listPolicies error:', err); }
      finally { setLoaded(true); }
    })();
  }, []);

  const submit = async () => {
    if (!domain.trim() || busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await window.api.addPolicy(domain.trim());
      if (!res?.success) throw new Error(res?.error || 'Failed to add policy');
      setPolicies(prev => [...prev, res.policy]);
      setDomain('');
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    try {
      const res = await window.api.removePolicy(id);
      if (res?.success) setPolicies(res.policies || []);
    } catch (err) { console.error('removePolicy error:', err); }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
  };

  return (
    <div className="flex flex-col gap-5" style={{ minHeight: 'calc(100vh - 9.5rem)' }}>

      {/* ── Header card ─────────────────────────────────────────────── */}
      <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/5 p-5 shadow-sm">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-emerald-500/10 flex items-center justify-center shrink-0">
            <Shield className="w-4.5 h-4.5 text-indigo-600 dark:text-emerald-400" strokeWidth={2.2} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-slate-100 leading-tight">
              Split Tunneling
            </h2>
          </div>
        </div>

        <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-widest mb-2">
          Add bypass domain
        </label>
        <div className="flex gap-2 items-start">
          <div className="flex-1 relative">
            <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-300 dark:text-slate-600 pointer-events-none" />
            <input
              type="text"
              value={domain}
              onChange={e => setDomain(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="example.com  or  *.banking.com"
              className="w-full pl-8 pr-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0d1117]/60 border border-slate-200 dark:border-white/5 text-[13px] text-slate-700 dark:text-slate-300 placeholder:text-slate-300 dark:placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:focus:ring-emerald-500/30 focus:border-indigo-300 dark:focus:border-emerald-500/30 transition-all"
            />
          </div>
          <button
            onClick={submit}
            disabled={!domain.trim() || busy}
            className="px-4 py-2.5 rounded-lg bg-indigo-600 dark:bg-emerald-500 text-white text-[13px] font-semibold hover:bg-indigo-700 dark:hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 flex items-center gap-1.5 whitespace-nowrap shadow-sm shadow-indigo-500/25 dark:shadow-emerald-500/20"
          >
            {busy
              ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Adding…</>
              : <><Plus className="w-3.5 h-3.5" /> Add</>
            }
          </button>
        </div>

        {error && (
          <p className="mt-2.5 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 px-3 py-1.5 rounded-lg">
            {error}
          </p>
        )}

        {vpnStatus === 'connected' && (
          <div className="mt-3 flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/60 dark:border-amber-500/20 px-3 py-2 rounded-lg">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
            <span>Reconnect the VPN for changes to take effect.</span>
          </div>
        )}
      </div>

      {/* ── Policies list ───────────────────────────────────────────── */}
      <div className="flex flex-col rounded-2xl bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/5 overflow-hidden shadow-sm">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100 dark:border-white/5">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-widest">
            Bypass List
          </span>
          {policies.length > 0 && (
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/5 px-1.5 py-0.5 rounded-full">
              {policies.length}
            </span>
          )}
        </div>

        <div className="p-3">
          {!loaded ? (
            <div className="flex items-center justify-center py-12 text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : policies.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 text-slate-400 dark:text-slate-600 py-12">
              <Shield className="w-8 h-8" strokeWidth={1.5} />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-500">No bypass rules yet</p>
              <p className="text-xs text-slate-400 dark:text-slate-700 text-center max-w-xs">
                Add a domain above to route it outside the VPN tunnel.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-white/5">
              {policies.map(p => (
                <li
                  key={p.id}
                  className="group flex items-center gap-3 px-2 py-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  <div className="w-7 h-7 rounded-md bg-slate-100 dark:bg-white/5 flex items-center justify-center shrink-0">
                    <Globe className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-mono font-medium text-slate-800 dark:text-slate-200 truncate">
                      {p.domain}
                    </p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-600">
                      Bypassing tunnel
                    </p>
                  </div>
                  <button
                    onClick={() => remove(p.id)}
                    title="Remove from bypass"
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
