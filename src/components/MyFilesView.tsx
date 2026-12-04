import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import {
  CheckSquare,
  Download,
  Eye,
  Folder,
  FolderPlus,
  Search,
  Square,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { FileCategory, FolderItem, ManagedFile } from '../types.ts';
import { categoryLabel, formatBytes, formatDateTime } from '../utils/format.ts';
import { withAuthToken } from '../utils/api.ts';
import { FileIcon } from './FileIcon.tsx';

interface MyFilesViewProps {
  files: ManagedFile[];
  folders: FolderItem[];
  loading: boolean;
  selectedFolder: string;
  selectedIds: number[];
  onSelectedIdsChange: (ids: number[]) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  visibleIdsRef?: MutableRefObject<number[]>;
  onSelectFolder: (folder: string) => void;
  onUploadFiles: (files: FileList | File[], folder: string) => Promise<void>;
  onDeleteToBin: (ids: number[]) => Promise<void>;
  onPreview: (file: ManagedFile) => void;
  onCreateFolder: (name: string) => Promise<void>;
  onDeleteFolder: (name: string) => Promise<void>;
}

const CATEGORIES: Array<{ id: 'all' | FileCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'image', label: 'Images' },
  { id: 'pdf', label: 'PDFs' },
  { id: 'document', label: 'Documents' },
  { id: 'video', label: 'Videos' },
  { id: 'other', label: 'Other' },
];

export function MyFilesView({
  files,
  folders,
  loading,
  selectedFolder,
  selectedIds,
  onSelectedIdsChange,
  searchInputRef,
  visibleIdsRef,
  onSelectFolder,
  onUploadFiles,
  onDeleteToBin,
  onPreview,
  onCreateFolder,
  onDeleteFolder,
}: MyFilesViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FileCategory>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadDestination = selectedFolder === 'all' ? 'Documents' : selectedFolder;

  const filtered = files.filter((f) => {
    if (selectedFolder !== 'all' && f.current_folder !== selectedFolder) return false;
    if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        f.name.toLowerCase().includes(q) ||
        f.current_folder.toLowerCase().includes(q) ||
        f.extension.toLowerCase().includes(q)
      );
    }
    return true;
  });

  useEffect(() => {
    if (visibleIdsRef) {
      visibleIdsRef.current = filtered.map((f) => f.id);
    }
  });

  const allSelected =
    filtered.length > 0 && filtered.every((f) => selectedIds.includes(f.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      onSelectedIdsChange([]);
    } else {
      onSelectedIdsChange(filtered.map((f) => f.id));
    }
  };

  const toggleOne = (id: number) => {
    onSelectedIdsChange(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id],
    );
  };

  const handleFilesChosen = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploading(true);
    try {
      await onUploadFiles(list, uploadDestination);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCreateFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await onCreateFolder(newFolderName.trim());
    setNewFolderName('');
    setShowNewFolder(false);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    await onDeleteToBin(selectedIds);
    onSelectedIdsChange([]);
  };

  return (
    <div className="space-y-5">
      {/* Folder Toolbar & Upload Dropzone */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
        <div className="xl:col-span-2 p-5 rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Local Vault Folders
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Organize uploaded files or remove an empty folder to test alternate-location recovery.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewFolder((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>New Folder</span>
            </button>
          </div>

          {showNewFolder && (
            <form onSubmit={handleCreateFolderSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. Invoices)"
                className="flex-1 px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white whitespace-nowrap shrink-0"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowNewFolder(false)}
                className="px-3 py-2 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              >
                Cancel
              </button>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelectFolder('all');
                onSelectedIdsChange([]);
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                selectedFolder === 'all'
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-600/20 dark:text-indigo-200 dark:border-indigo-500/45'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300 dark:bg-[#090F1E] dark:text-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
              }`}
            >
              <Folder className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>All Folders</span>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">{files.length}</span>
            </button>

            {folders.map((folder) => {
              const active = selectedFolder === folder.name;
              return (
                <div key={folder.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFolder(folder.name);
                      onSelectedIdsChange([]);
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-600/20 dark:text-indigo-200 dark:border-indigo-500/45'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300 dark:bg-[#090F1E] dark:text-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    <span>{folder.name}</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {folder.activeCount}
                    </span>
                  </button>
                  {folder.activeCount === 0 && active && (
                    <button
                      type="button"
                      onClick={() => onDeleteFolder(folder.name)}
                      title={`Remove empty folder ${folder.name}`}
                      className="ml-1 p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                      aria-label={`Remove folder ${folder.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFilesChosen(e.dataTransfer.files);
          }}
          className={`p-5 rounded-xl border border-dashed transition-colors flex flex-col items-center justify-center text-center gap-2.5 ${
            isDragging
              ? 'bg-indigo-50 border-indigo-400 dark:bg-indigo-950/35 dark:border-indigo-400'
              : 'bg-white/80 dark:bg-[#0E1528]/70 border-slate-300 dark:border-slate-700/80 hover:border-indigo-400 dark:hover:border-indigo-500/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleFilesChosen(e.target.files)}
          />
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 flex items-center justify-center">
            <UploadCloud className="w-5 h-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {uploading ? 'Uploading files to storage...' : `Drop files into /${uploadDestination}`}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Images, PDFs, Documents, Videos, or any file type
            </p>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {uploading ? 'Uploading...' : 'Select From Computer'}
          </button>
        </div>
      </div>

      {/* Filter & Bulk Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
              placeholder="Search active files... (/)"
              className="w-56 sm:w-64 pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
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

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-700 dark:text-slate-300 tabular-nums">
              {selectedIds.length} selected
            </span>
            <button
              type="button"
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Move to Recycle Bin</span>
            </button>
          </div>
        )}
      </div>

      {/* Active Files Table */}
      <div className="rounded-xl bg-white/95 dark:bg-[#0E1528]/90 border border-slate-200 dark:border-slate-800/90 overflow-hidden">
        {loading && files.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading active files...
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No files found in this view
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Upload files from your computer above or switch folder filters.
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
                      onClick={toggleSelectAll}
                      className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                      aria-label={allSelected ? 'Deselect all files' : 'Select all files'}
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
                  <th className="py-2.5 px-4">Folder</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4">Added</th>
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
                        <button
                          type="button"
                          onClick={() => onPreview(file)}
                          className="flex items-center gap-2.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors max-w-[270px]"
                        >
                          <FileIcon category={file.category} extension={file.extension} />
                          <span className="truncate">{file.name}</span>
                        </button>
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {categoryLabel(file.category)} · {file.extension}
                      </td>
                      <td className="py-2 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        /{file.current_folder}
                      </td>
                      <td className="py-2 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 text-right tabular-nums whitespace-nowrap">
                        {formatBytes(file.size_bytes)}
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDateTime(file.created_at)}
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
                          <a
                            href={withAuthToken(`/api/files/${file.id}/content?download=1`)}
                            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Download file"
                            aria-label={`Download ${file.name}`}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onDeleteToBin([file.id])}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Delete</span>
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
