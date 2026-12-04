import {
  Bot,
  FolderOpen,
  History,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Moon,
  Presentation,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { AuthUser, NavSection, ThemeMode } from '../types.ts';
import { formatBytes } from '../utils/format.ts';

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  recycleBinCount: number;
  recycleBinBytes: number;
  quotaBytes: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenShortcuts: () => void;
  onOpenAssistant: () => void;
  onOpenProjectDocs: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: AuthUser;
  onLogout: () => void;
}

export function Sidebar({
  activeSection,
  onSelect,
  recycleBinCount,
  recycleBinBytes,
  quotaBytes,
  mobileOpen,
  onCloseMobile,
  onOpenShortcuts,
  onOpenAssistant,
  onOpenProjectDocs,
  theme,
  onToggleTheme,
  user,
  onLogout,
}: SidebarProps) {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'my-files', label: 'My Files', icon: FolderOpen },
    { id: 'recycle-bin', label: 'Recycle Bin', icon: Trash2, count: recycleBinCount },
    { id: 'recovered', label: 'Recovered Files', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const usagePercent = quotaBytes > 0 ? Math.min(100, (recycleBinBytes / quotaBytes) * 100) : 0;
  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';

  const content = (
    <aside className="flex flex-col h-full w-64 bg-white/95 dark:bg-[#0B1121]/95 border-r border-slate-200 dark:border-slate-800/90 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-sm shadow-indigo-500/20 dark:shadow-indigo-950/50 shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-[15px] text-slate-900 dark:text-slate-100 tracking-tight truncate">
              Recycle Rescue
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              File Recovery System
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/70"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-600/20 dark:text-indigo-200 dark:border-indigo-500/35'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-400 dark:text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    isActive
                      ? 'text-indigo-700 dark:text-indigo-200'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Utility actions */}
      <div className="px-3 pb-3 space-y-1">
        <button
          type="button"
          onClick={() => {
            onOpenAssistant();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-indigo-700 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/45 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span className="flex items-center gap-2.5">
            <Bot className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>File Assistant</span>
          </span>
          <kbd className="font-mono text-[10px] text-indigo-600 dark:text-indigo-300">Ctrl+J</kbd>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenProjectDocs();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/25 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <span className="flex items-center gap-2.5">
            <Presentation className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>PPT & Report</span>
          </span>
          <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-300">6s · 4p</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span className="flex items-center gap-2.5">
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
            )}
            <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenShortcuts();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span className="flex items-center gap-2.5">
            <Keyboard className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>Keyboard Shortcuts</span>
          </span>
          <kbd className="font-mono text-[11px] text-slate-400 dark:text-slate-500">?</kbd>
        </button>
      </div>

      {/* Recycle Bin disk capacity meter */}
      <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50/80 dark:bg-[#090E1B]">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Bin Capacity</span>
          <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
            {formatBytes(recycleBinBytes)} / {formatBytes(quotaBytes)}
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
            style={{ width: `${Math.max(usagePercent, recycleBinBytes > 0 ? 3 : 0)}%` }}
          />
        </div>
      </div>

      {/* Signed-in User Profile & Logout */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#080D1A]/80 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-500/20 border border-indigo-200 dark:border-indigo-500/35 flex items-center justify-center text-xs font-display font-bold text-indigo-700 dark:text-indigo-200 shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {user.name}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.email}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          title="Log out"
          aria-label="Log out"
          className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block shrink-0 h-screen sticky top-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/55 dark:bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
