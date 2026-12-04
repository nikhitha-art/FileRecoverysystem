import { ArrowRight, Download, Eye, FolderOpen } from 'lucide-react';
import type { ManagedFile, RecoveryRecord } from '../types.ts';
import { categoryLabel, formatBytes, formatDateTime } from '../utils/format.ts';
import { withAuthToken } from '../utils/api.ts';
import { FileIcon } from './FileIcon.tsx';

interface RecoveredFilesViewProps {
  records: RecoveryRecord[];
  activeFiles: ManagedFile[];
  loading: boolean;
  onPreviewById: (fileId: number) => void;
  onOpenFolder: (folder: string) => void;
}

export function RecoveredFilesView({
  records,
  activeFiles,
  loading,
  onPreviewById,
  onOpenFolder,
}: RecoveredFilesViewProps) {
  return (
    <div className="space-y-5">
      <div className="p-5 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Recovery Audit History
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Every file restored from the Recycle Bin, including original paths and alternate recovery destinations.
          </p>
        </div>
        <div className="font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
          {records.length} restoration{records.length === 1 ? '' : 's'} logged
        </div>
      </div>

      <div className="rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 overflow-hidden">
        {loading && records.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading recovery history...
          </div>
        ) : records.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No recovered files yet
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              When you restore a file from the Recycle Bin, its recovery record and destination path will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/80 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0B1121]/60">
                  <th className="py-2.5 px-5">File Name</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Recovery Path</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4">Restored On</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60 text-sm">
                {records.map((rec) => {
                  const isCurrentlyActive = activeFiles.some((f) => f.id === rec.file_id);
                  return (
                    <tr key={rec.id} className="h-11 hover:bg-slate-50 dark:hover:bg-slate-800/35 transition-colors">
                      <td className="py-2 px-5">
                        <div className="flex items-center gap-2.5 max-w-[250px]">
                          <FileIcon category={rec.category} />
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {rec.file_name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {categoryLabel(rec.category)}
                      </td>
                      <td className="py-2 px-4 text-xs font-mono whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                          <span>/{rec.original_folder}</span>
                          <ArrowRight className="w-3 h-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                          <span className="text-emerald-700 dark:text-emerald-300">/{rec.restored_folder}</span>
                          {rec.used_fallback === 1 && (
                            <span className="text-slate-500 font-sans">· alternate folder</span>
                          )}
                        </span>
                      </td>
                      <td className="py-2 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 text-right tabular-nums whitespace-nowrap">
                        {formatBytes(rec.size_bytes)}
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDateTime(rec.recovered_at)}
                      </td>
                      <td className="py-2 px-5 text-right whitespace-nowrap">
                        {rec.fileExists ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPreviewById(rec.file_id)}
                              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Preview restored file"
                              aria-label={`Preview ${rec.file_name}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={withAuthToken(`/api/files/${rec.file_id}/content?download=1`)}
                              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              title="Download file"
                              aria-label={`Download ${rec.file_name}`}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                            {isCurrentlyActive && (
                              <button
                                type="button"
                                onClick={() => onOpenFolder(rec.restored_folder)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/45 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/55 transition-colors"
                              >
                                <FolderOpen className="w-3 h-3" aria-hidden="true" />
                                <span>Open Folder</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Erased later</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
