import {
  ArrowRight,
  Eye,
  HardDrive,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { DashboardData, ManagedFile, NavSection } from '../types.ts';
import { categoryLabel, formatBytes, formatRelativeTime } from '../utils/format.ts';
import { FileIcon } from './FileIcon.tsx';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  onNavigate: (section: NavSection) => void;
  onPreview: (file: ManagedFile) => void;
  onRestore: (file: ManagedFile) => void;
  onRequestPermanentDelete: (files: ManagedFile[]) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  image: 'bg-sky-500',
  pdf: 'bg-rose-500',
  document: 'bg-indigo-500',
  video: 'bg-violet-500',
  other: 'bg-slate-500',
};

export function DashboardView({
  data,
  loading,
  onNavigate,
  onPreview,
  onRestore,
  onRequestPermanentDelete,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800/80"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800/80" />
      </div>
    );
  }

  const totalBinBytes = data?.recycleBinBytes ?? 0;
  const quotaBytes = data?.quotaBytes ?? 0;
  const warnPercent = data?.autoWarnPercent ?? 80;
  const usagePercent = quotaBytes > 0 ? Math.min(100, (totalBinBytes / quotaBytes) * 100) : 0;

  const healthStatus =
    usagePercent >= 90
      ? {
          label: 'Critical',
          dotClass: 'bg-rose-500',
          textClass: 'text-rose-700 dark:text-rose-300',
        }
      : usagePercent >= warnPercent
        ? {
            label: 'Warning',
            dotClass: 'bg-amber-500',
            textClass: 'text-amber-700 dark:text-amber-300',
          }
        : {
            label: 'Healthy',
            dotClass: 'bg-emerald-500',
            textClass: 'text-emerald-700 dark:text-emerald-300',
          };

  const metrics = [
    {
      label: 'Total Deleted Files',
      value: String(data?.totalDeletedAllTime ?? 0),
      detail: 'All-time files moved to bin',
    },
    {
      label: 'Available for Recovery',
      value: String(data?.recoverableCount ?? 0),
      detail: 'Currently inside Recycle Bin',
    },
    {
      label: 'Space Occupied in Bin',
      value: formatBytes(totalBinBytes),
      detail: `Quota limit ${formatBytes(quotaBytes)}`,
      health: healthStatus,
      usagePctText: `${usagePercent.toFixed(1)}%`,
    },
    {
      label: 'Files Successfully Restored',
      value: String(data?.recoveredCount ?? 0),
      detail: `${data?.activeCount ?? 0} active files in vault`,
    },
  ];

  const breakdown = data?.categoryBreakdown ?? [];

  return (
    <div className="space-y-6">
      {/* KPI Overview Grid */}
      <section aria-label="Recovery Summary Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {metrics.map((m) => (
          <div
            key={m.label}
            className="p-5 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700/90 transition-colors"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{m.label}</div>
              {m.health && (
                <div className={`inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums ${m.health.textClass}`}>
                  <span className={`w-2 h-2 rounded-full ${m.health.dotClass}`} aria-hidden="true" />
                  <span>{m.health.label}</span>
                  <span className="font-mono opacity-80">· {m.usagePctText}</span>
                </div>
              )}
            </div>
            <div className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums tracking-tight">
              {m.value}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-500 tabular-nums">{m.detail}</div>
          </div>
        ))}
      </section>

      {/* Storage Distribution Strip */}
      <section className="p-5 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recycle Bin Storage by File Type
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {formatBytes(totalBinBytes)} used in quarantine
          </span>
        </div>

        <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800/90 overflow-hidden flex">
          {totalBinBytes === 0 ? (
            <div className="h-full w-full bg-slate-200 dark:bg-slate-800" />
          ) : (
            breakdown.map((cat) => {
              const pct = Math.max(2, (cat.bytes / totalBinBytes) * 100);
              return (
                <div
                  key={cat.category}
                  className={`h-full ${CATEGORY_COLORS[cat.category] || 'bg-slate-500'} transition-all duration-300`}
                  style={{ width: `${pct}%` }}
                  title={`${categoryLabel(cat.category)}: ${formatBytes(cat.bytes)}`}
                />
              );
            })
          )}
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          {breakdown.length === 0 ? (
            <span>No deleted files currently occupy Recycle Bin storage.</span>
          ) : (
            breakdown.map((cat) => (
              <div key={cat.category} className="flex items-center gap-2 tabular-nums">
                <span
                  className={`w-2 h-2 rounded-xs ${CATEGORY_COLORS[cat.category] || 'bg-slate-500'}`}
                  aria-hidden="true"
                />
                <span className="text-slate-700 dark:text-slate-200 font-medium">
                  {categoryLabel(cat.category)}
                </span>
                <span className="text-slate-400 dark:text-slate-500">·</span>
                <span className="font-mono text-slate-600 dark:text-slate-400">
                  {cat.count} ({formatBytes(cat.bytes)})
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Recently Deleted Files Table */}
      <section className="rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800/80">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Recently Deleted Files
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Inspect metadata, preview contents, or restore files back to their original folder.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('recycle-bin')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:text-indigo-700 dark:hover:text-indigo-200 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Recycle Bin</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {!data?.recentDeleted.length ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Recycle Bin is clean
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 mt-1 max-w-md mx-auto">
              Files deleted from My Files appear here so you can preview and recover them whenever needed.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('my-files')}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              Go to My Files
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/80 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0B1121]/60">
                  <th className="py-2.5 px-5">File Name</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Original Location</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4">Deleted</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60 text-sm">
                {data.recentDeleted.map((file) => (
                  <tr
                    key={file.id}
                    className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors group"
                  >
                    <td className="py-2 px-5">
                      <button
                        type="button"
                        onClick={() => onPreview(file)}
                        className="flex items-center gap-2.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors max-w-[260px]"
                      >
                        <FileIcon category={file.category} extension={file.extension} />
                        <span className="truncate">{file.name}</span>
                      </button>
                    </td>
                    <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {categoryLabel(file.category)} · {file.extension}
                    </td>
                    <td className="py-2 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      /{file.original_folder}
                      {file.originalFolderExists === false && (
                        <span className="text-amber-600 dark:text-amber-400 ml-1.5">(missing)</span>
                      )}
                    </td>
                    <td className="py-2 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 text-right tabular-nums whitespace-nowrap">
                      {formatBytes(file.size_bytes)}
                    </td>
                    <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatRelativeTime(file.deleted_at)}
                    </td>
                    <td className="py-2 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onPreview(file)}
                          className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Preview file"
                          aria-label={`Preview ${file.name}`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRestore(file)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/55 transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestPermanentDelete([file])}
                          className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                          title="Delete permanently"
                          aria-label={`Permanently delete ${file.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
