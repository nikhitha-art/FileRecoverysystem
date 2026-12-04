import { Bot, LogOut, Menu, Moon, Sun, Trash2, Upload } from 'lucide-react';
import type { NavSection, ThemeMode } from '../types.ts';

interface TopBarProps {
  activeSection: NavSection;
  recycleBinCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogout: () => void;
  onOpenMobileNav: () => void;
  onTriggerUpload: () => void;
  onEmptyRecycleBin: () => void;
  onOpenAssistant: () => void;
}

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  'my-files': 'My Files',
  'recycle-bin': 'Recycle Bin',
  recovered: 'Recovered Files',
  settings: 'Settings',
};

export function TopBar({
  activeSection,
  recycleBinCount,
  theme,
  onToggleTheme,
  onLogout,
  onOpenMobileNav,
  onTriggerUpload,
  onEmptyRecycleBin,
  onOpenAssistant,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-4 px-5 lg:px-8 h-16 bg-white/85 dark:bg-[#080D1A]/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70"
          aria-label="Open navigation"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0 truncate">
          <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">Recycle Rescue</span>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
            {SECTION_TITLES[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="p-2 rounded-lg text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:bg-slate-200/70 dark:hover:bg-slate-700/80 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4 text-indigo-600" aria-hidden="true" />
          )}
        </button>

        {activeSection === 'recycle-bin' && recycleBinCount > 0 ? (
          <button
            type="button"
            onClick={onEmptyRecycleBin}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Empty Recycle Bin</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAssistant}
            title="Ask File Finder Assistant (Ctrl+J)"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700/80 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Bot className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span className="hidden sm:inline">Ask Assistant</span>
          </button>
        )}

        <button
          type="button"
          onClick={onTriggerUpload}
          title="Upload Files (Ctrl+U)"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 shadow-sm shadow-indigo-500/20 dark:shadow-indigo-950/50 transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Upload Files</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          title="Log out"
          aria-label="Log out"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:text-rose-700 dark:hover:text-rose-200 hover:border-rose-300 dark:hover:border-rose-500/40 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
