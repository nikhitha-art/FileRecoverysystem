import { useEffect, useState } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Eye,
  FolderInput,
  RotateCcw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import type { FileCategory, ManagedFile } from '../types.ts';
import { categoryLabel, formatBytes, formatDateTime } from '../utils/format.ts';
import { FileIcon } from './FileIcon.tsx';

interface RecycleBinViewProps {
  files: ManagedFile[];
  loading: boolean;
  selectedIds: number[];
  onSelectedIdsChange: (ids: number[]) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  visibleIdsRef?: MutableRefObject<number[]>;
  onPreview: (file: ManagedFile) => void;
  onRestore: (ids: number[]) => Promise<void>;
  onChooseLocationRestore: (files: ManagedFile[]) => void;
  onRequestPermanentDelete: (files: ManagedFile[]) => void;
  onEmptyRecycleBin: () => void;
}

const CATEGORIES: Array<{ id: 'all' | FileCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'document', label: 'Documents' },
  { id: 'video', label: 'Videos' },
  { id: 'other', label: 'Other' },
];

export function RecycleBinView({
  files,
  loading,
  selectedIds,
  onSelectedIdsChange,
  searchInputRef,
  visibleIdsRef,
  onPreview,
  onRestore,
  onChooseLocationRestore,
  onRequestPermanentDelete,
  onEmptyRecycleBin,
}: RecycleBinViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FileCategory>('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'name_asc' | 'size_desc'>('date_desc');

  const filtered = files
    .filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          f.name.toLowerCase().includes(q) ||
          f.original_folder.toLowerCase().includes(q) ||
          f.extension.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'date_asc') {
        return new Date(a.deleted_at || 0).getTime() - new Date(b.deleted_at || 0).getTime();
      }
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'size_desc') {
        return b.size_bytes - a.size_bytes;
      }
      return new Date(b.deleted_at || 0).getTime() - new Date(a.deleted_at || 0).getTime();
    });

  useEffect(() => {
    if (visibleIdsRef) {
      visibleIdsRef.current = filtered.map((f) => f.id);
    }
  });

  const selectedFiles = filtered.filter((f) => selectedIds.includes(f.id));
  const allSelected =
    filtered.length > 0 && filtered.every((f) => selectedIds.includes(f.id));

  const toggleAll = () => {
    if (allSelected) onSelectedIdsChange([]);
    else onSelectedIdsChange(filtered.map((f) => f.id));
  };

  const toggleOne = (id: number) => {
    onSelectedIdsChange(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id],
    );
  };

  const totalSelectedBytes = selectedFiles.reduce((acc, f) => acc + f.size_bytes, 0);

  return (
    <div className="space-y-5">
      {/* Search, Filter & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deleted files or paths... (/)"
              className="w-60 sm:w-72 pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800/90 overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'date_desc' | 'date_asc' | 'name_asc' | 'size_desc')
            }
            aria-label="Sort deleted files"
            className="px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
          >
            <option value="date_desc">Newest Deleted</option>
            <option value="date_asc">Oldest Deleted</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="size_desc">Largest Size</option>
          </select>

          {files.length > 0 && (
            <button
              type="button"
              onClick={onEmptyRecycleBin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Empty Recycle Bin</span>
            </button>
          )}
        </div>
      </div>

      {/* Multi-Select Bulk Action Bar */}
      {selectedFiles.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-500/35">
          <div className="text-xs text-indigo-900 dark:text-indigo-100 tabular-nums">
            <span className="font-semibold">{selectedFiles.length}</span> file
            {selectedFiles.length === 1 ? '' : 's'} selected ·{' '}
            <span className="font-mono text-indigo-700 dark:text-indigo-200">
              {formatBytes(totalSelectedBytes)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await onRestore(selectedFiles.map((f) => f.id));
                onSelectedIdsChange([]);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/35 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore Selected</span>
            </button>
            <button
              type="button"
              onClick={() => onChooseLocationRestore(selectedFiles)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              <FolderInput className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Restore to New Location</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRequestPermanentDelete(selectedFiles);
                onSelectedIdsChange([]);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/35 hover:bg-rose-100 dark:hover:bg-rose-900/70 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete Permanently</span>
            </button>
          </div>
        </div>
      )}

      {/* Deleted Files Table */}
      <div className="rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 overflow-hidden">
        {loading && files.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading Recycle Bin...
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {files.length === 0 ? 'Your Recycle Bin is empty' : 'No matching deleted files'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {files.length === 0
                ? 'Deleted files from My Files will be stored safely here until you restore or permanently erase them.'
                : 'Try adjusting your search query or clearing the category filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800/80 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0B1121]/60">
                  <th className="py-2.5 pl-5 pr-2 w-10">
                    <button
                      type="button"
                      onClick={toggleAll}
                      className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                      aria-label={allSelected ? 'Deselect all' : 'Select all'}
                    >
                      {allSelected ? (
                        <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-2.5 px-3">File Name</th>
                  <th className="py-2.5 px-4">Type</th>
                  <th className="py-2.5 px-4">Original Location</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4">Deleted Date</th>
                  <th className="py-2.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/60 text-sm">
                {filtered.map((file) => {
                  const checked = selectedIds.includes(file.id);
                  return (
                    <tr
                      key={file.id}
                      className={`h-11 transition-colors ${
                        checked
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/25'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/35'
                      }`}
                    >
                      <td className="py-2 pl-5 pr-2">
                        <button
                          type="button"
                          onClick={() => toggleOne(file.id)}
                          className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                          aria-label={`Select ${file.name}`}
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2 max-w-[260px]">
                          <button
                            type="button"
                            onClick={() => onPreview(file)}
                            className="flex items-center gap-2.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors truncate"
                          >
                            <FileIcon category={file.category} extension={file.extension} />
                            <span className="truncate">{file.name}</span>
                          </button>
                          {file.fileMissingOnDisk && (
                            <span
                              title="Physical file missing on disk"
                              className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 shrink-0"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {categoryLabel(file.category)} · {file.extension}
                      </td>
                      <td className="py-2 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        /{file.original_folder}
                        {file.originalFolderExists === false && (
                          <span className="text-amber-600 dark:text-amber-400 ml-1.5">(unavailable)</span>
                        )}
                      </td>
                      <td className="py-2 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 text-right tabular-nums whitespace-nowrap">
                        {formatBytes(file.size_bytes)}
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDateTime(file.deleted_at)}
                      </td>
                      <td className="py-2 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPreview(file)}
                            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Preview file & details"
                            aria-label={`Preview ${file.name}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRestore([file.id])}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/45 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/55 transition-colors"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onChooseLocationRestore([file])}
                            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Restore to custom location"
                            aria-label={`Choose destination for ${file.name}`}
                          >
                            <FolderInput className="w-3.5 h-3.5" />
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
