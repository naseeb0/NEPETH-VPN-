import React from 'react';
import {
  ShieldCheck, ShieldOff, ShieldAlert,
  ArrowDownToLine, ArrowUpToLine, Zap,
  Globe, ToggleLeft, ToggleRight, AlertTriangle
} from 'lucide-react';

/* ── Status ring ──────────────────────────────────────────────────────────── */
const statusRingMap = {
  connected: {
    outer:     'border-emerald-500 dark:border-emerald-500/50',
    inner:     'bg-emerald-50 dark:bg-emerald-500/10',
    glow:      'shadow-[0_0_0_8px_rgba(16,185,129,0.08),0_0_32px_rgba(16,185,129,0.15)]',
    icon:      ShieldCheck,
    iconClass: 'text-emerald-500 dark:text-emerald-400',
    pulse:     true,
  },
  connecting: {
    outer:     'border-amber-400 dark:border-amber-500/40',
    inner:     'bg-amber-50 dark:bg-amber-500/10',
    glow:      '',
    icon:      ShieldAlert,
    iconClass: 'text-amber-500 dark:text-amber-400',
    pulse:     false,
  },
  disconnecting: {
    outer:     'border-slate-300 dark:border-slate-600/40',
    inner:     'bg-slate-100 dark:bg-slate-800/50',
    glow:      '',
    icon:      ShieldOff,
    iconClass: 'text-slate-400 dark:text-slate-500',
    pulse:     false,
  },
  disconnected: {
    outer:     'border-slate-200 dark:border-slate-700/50',
    inner:     'bg-slate-50 dark:bg-slate-800/40',
    glow:      '',
    icon:      ShieldOff,
    iconClass: 'text-slate-400 dark:text-slate-500',
    pulse:     false,
  },
};

const StatusRing = ({ status }) => {
  const s    = statusRingMap[status] || statusRingMap.disconnected;
  const Icon = s.icon;
  return (
    <div className={`relative flex items-center justify-center w-36 h-36 rounded-full border-[2.5px] ${s.outer} ${s.glow} transition-all duration-500`}>
      <div className={`flex items-center justify-center w-28 h-28 rounded-full ${s.inner} transition-all duration-500`}>
        <Icon className={`w-12 h-12 ${s.iconClass} transition-colors duration-500`} strokeWidth={1.5} />
      </div>
      {s.pulse && (
        <span className="absolute inset-0 rounded-full animate-ping bg-emerald-500/[0.07] pointer-events-none" />
      )}
    </div>
  );
};

/* ── Status badge label ───────────────────────────────────────────────────── */
const statusLabel = {
  connected:    { text: 'Protected',     cls: 'text-emerald-700 dark:text-emerald-400 bg-emerald-100  dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20' },
  connecting:   { text: 'Connecting…',   cls: 'text-amber-700  dark:text-amber-400   bg-amber-100   dark:bg-amber-500/10   border-amber-200  dark:border-amber-500/20'  },
  disconnecting:{ text: 'Stopping…',     cls: 'text-slate-500  dark:text-slate-400   bg-slate-100   dark:bg-slate-800      border-slate-200  dark:border-slate-700'     },
  disconnected: { text: 'Not Protected', cls: 'text-slate-500  dark:text-slate-400   bg-slate-100   dark:bg-slate-800/60   border-slate-200  dark:border-slate-700/60'  },
};

/* ── Component ────────────────────────────────────────────────────────────── */
export const HomeTab = ({
  status, selectedNode, speed, handleConnect, connectError,
  proxyEnabled, proxySupported, proxyError, proxyBusy, handleToggleProxy,
}) => {
  const isBusy     = status === 'connecting' || status === 'disconnecting';
  const canConnect = status !== 'connected' && selectedNode && !selectedNode.unsupportedReason;
  const lbl        = statusLabel[status] || statusLabel.disconnected;
  const isConnected = status === 'connected';

  return (
    <div className="max-w-lg mx-auto space-y-5">

      {/* ── Main connection panel ── */}
      <div className={`rounded-2xl bg-white dark:bg-[#161b22] border shadow-sm dark:shadow-none transition-all duration-500 ${
        isConnected
          ? 'border-emerald-200/80 dark:border-emerald-500/20 shadow-emerald-100/50'
          : 'border-slate-200/80 dark:border-white/5 shadow-slate-200/40'
      }`}>

        {/* Panel header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-0">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500 mb-1">
              Nepeth VPN
            </p>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white leading-tight">
              {isConnected ? 'You\'re protected' : 'Not connected'}
            </h1>
          </div>
          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${lbl.cls}`}>
            {lbl.text}
          </span>
        </div>

        {/* Ring + button */}
        <div className="flex flex-col items-center gap-5 py-8">
          <StatusRing status={status} />

          <button
            onClick={handleConnect}
            disabled={isBusy || (status !== 'connected' && !canConnect)}
            className={`w-44 py-2.5 rounded-lg font-semibold text-[13px] transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.97] ${
              isConnected
                ? 'bg-white dark:bg-transparent text-red-500 dark:text-red-400 border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10'
                : 'bg-indigo-600 dark:bg-emerald-500 text-white hover:bg-indigo-700 dark:hover:bg-emerald-600 shadow-[0_2px_12px_rgba(99,102,241,0.35)] dark:shadow-[0_2px_12px_rgba(16,185,129,0.35)]'
            }`}
          >
            {status === 'connected'     ? 'Disconnect'
              : status === 'connecting'   ? 'Connecting…'
              : status === 'disconnecting'? 'Stopping…'
              : 'Connect'}
          </button>

          {!selectedNode && status !== 'connected' && (
            <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Select a node from Proxies first
            </p>
          )}
          {connectError && (
            <p className="text-xs text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-500/10 border border-red-100 dark:border-red-500/20 px-3 py-2 rounded-lg max-w-sm text-center">
              {connectError}
            </p>
          )}
        </div>

        {/* Active node footer strip */}
        {selectedNode && (
          <div className={`flex items-center justify-between px-6 py-3.5 border-t ${
            isConnected ? 'border-emerald-100 dark:border-emerald-500/10 bg-emerald-50/50 dark:bg-emerald-500/5' : 'border-slate-100 dark:border-white/5'
          } rounded-b-2xl`}>
            <div className="flex items-center gap-2 min-w-0">
              <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${isConnected ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`} />
              <p className="text-xs text-slate-500 dark:text-slate-500 font-medium truncate">
                {selectedNode.name}
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-600 ml-3 shrink-0">
              {selectedNode.host}:{selectedNode.port}
            </span>
          </div>
        )}
      </div>

      {/* ── Stats — single panel, 3 divided cells ── */}
      <div className="rounded-xl bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/5 shadow-sm shadow-slate-200/40 dark:shadow-none flex divide-x divide-slate-100 dark:divide-white/5">
        {[
          { icon: ArrowDownToLine, color: 'text-emerald-500 dark:text-emerald-400', label: 'Download', value: speed.down.toFixed(1), unit: 'MB/s' },
          { icon: ArrowUpToLine,   color: 'text-blue-500   dark:text-blue-400',     label: 'Upload',   value: speed.up.toFixed(1),   unit: 'MB/s' },
          {
            icon: Zap, color: 'text-amber-500 dark:text-amber-400', label: 'Latency',
            value: selectedNode?.latency ? String(selectedNode.latency) : '—',
            unit:  selectedNode?.latency ? 'ms' : '',
          },
        ].map(({ icon: Icon, color, label, value, unit }) => (
          <div key={label} className="flex-1 px-4 py-3.5 flex items-center gap-3 min-w-0">
            <Icon className={`w-4 h-4 shrink-0 ${color}`} />
            <div className="min-w-0">
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wide">{label}</p>
              <p className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                {value}<span className="text-xs font-normal text-slate-400 dark:text-slate-500 ml-0.5">{unit}</span>
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* ── System Proxy toggle ── */}
      <div className="rounded-xl bg-white dark:bg-[#161b22] border border-slate-200/80 dark:border-white/5 shadow-sm shadow-slate-200/40 dark:shadow-none px-4 py-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Globe className={`w-4 h-4 shrink-0 ${proxyEnabled ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`} />
            <div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">System Proxy</p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                SOCKS5 :10808 · HTTP :10809
              </p>
            </div>
          </div>
          <button
            onClick={handleToggleProxy}
            disabled={proxyBusy || !proxySupported}
            title={!proxySupported ? 'macOS only' : undefined}
            className="shrink-0 ml-4 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {proxyEnabled
              ? <ToggleRight className="w-9 h-9 text-emerald-500 dark:text-emerald-400" />
              : <ToggleLeft  className="w-9 h-9 text-slate-300 dark:text-slate-600" />
            }
          </button>
        </div>
        {proxyError && (
          <p className="mt-2 text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-400/10 border border-amber-100 dark:border-amber-400/20 px-3 py-1.5 rounded-lg">
            {proxyError}
          </p>
        )}
        {!proxySupported && (
          <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-600">
            System proxy management requires macOS.
          </p>
        )}
      </div>

    </div>
  );
};
