import React from 'react';
import { Sun, Moon, Info, Cpu, Tag } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export const SettingsTab = () => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <div className="max-w-lg mx-auto space-y-5">

      {/* ── Appearance ── */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500 mb-3">
          Appearance
        </p>
        <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-slate-200 dark:border-white/5">

          {/* Toggle row */}
          <div className="flex items-center justify-between px-5 py-4">
            <div className="flex items-center gap-3">
              {isDark
                ? <Moon className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
                : <Sun  className="w-4 h-4 text-amber-500 shrink-0" />
              }
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-200">
                  {isDark ? 'Dark Mode' : 'Light Mode'}
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                  {isDark ? 'Switch to light theme' : 'Switch to dark theme'}
                </p>
              </div>
            </div>

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-300 focus:outline-none ${
                isDark ? 'bg-indigo-500' : 'bg-slate-200'
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-300 ${
                isDark ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>

          {/* Theme picker */}
          <div className="grid grid-cols-2 gap-3 px-5 pb-5 pt-0 border-t border-slate-100 dark:border-white/5 mt-0 pt-4">
            {/* Light option */}
            <button
              onClick={() => { if (isDark) toggleTheme(); }}
              className={`flex flex-col gap-2 p-3 rounded-xl border-2 transition-all duration-150 ${
                !isDark
                  ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-500/10'
                  : 'border-slate-200 dark:border-white/5 hover:border-slate-300 dark:hover:border-white/10'
              }`}
            >
              <div className="w-full h-12 rounded-lg bg-[#f7f8fa] border border-slate-200 flex overflow-hidden">
                <div className="w-7 h-full bg-white border-r border-slate-200 flex items-center justify-center">
                  <div className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                </div>
                <div className="flex-1 p-1.5 space-y-1">
                  <div className="h-1 w-3/4 rounded-full bg-slate-200" />
                  <div className="h-1 w-1/2 rounded-full bg-slate-100" />
                  <div className="h-1 w-2/3 rounded-full bg-slate-100" />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Light</span>
                {!isDark && <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-500/15 px-1.5 py-0.5 rounded-full">Active</span>}
              </div>
            </button>

            {/* Dark option */}
            <button
              onClick={() => { if (!isDark) toggleTheme(); }}
              className={`flex flex-col gap-2 p-3 rounded-xl border-2 transition-all duration-150 ${
                isDark
                  ? 'border-indigo-400 bg-indigo-500/10'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="w-full h-12 rounded-lg bg-[#0d1117] border border-white/10 flex overflow-hidden">
                <div className="w-7 h-full bg-[#161b22] border-r border-white/5 flex items-center justify-center">
                  <div className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                </div>
                <div className="flex-1 p-1.5 space-y-1">
                  <div className="h-1 w-3/4 rounded-full bg-slate-700" />
                  <div className="h-1 w-1/2 rounded-full bg-slate-800" />
                  <div className="h-1 w-2/3 rounded-full bg-slate-800" />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Dark</span>
                {isDark && <span className="text-[10px] font-semibold text-indigo-500 dark:text-indigo-400 bg-indigo-100 dark:bg-indigo-500/15 px-1.5 py-0.5 rounded-full">Active</span>}
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* ── About ── */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500 mb-3">
          About
        </p>
        <div className="rounded-2xl bg-white dark:bg-[#161b22] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5">
          {[
            { icon: Info, label: 'Application',  value: 'Nepeth VPN' },
            { icon: Tag,  label: 'Version',       value: '1.0.0'      },
            { icon: Cpu,  label: 'Proxy Engine',  value: 'Xray-core'  },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center justify-between px-5 py-3.5">
              <div className="flex items-center gap-3">
                <Icon className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                <span className="text-sm text-slate-500 dark:text-slate-500">{label}</span>
              </div>
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-300">{value}</span>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
};
