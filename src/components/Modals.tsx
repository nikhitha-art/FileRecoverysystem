import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  FolderInput,
  Keyboard,
  Presentation,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import type { FolderItem, ManagedFile } from '../types.ts';
import {
  categoryLabel,
  formatBytes,
  formatDateTime,
  isTextPreviewable,
} from '../utils/format.ts';
import { apiFetch, withAuthToken } from '../utils/api.ts';
import { FileIcon } from './FileIcon.tsx';

/* -------------------------------------------------------------------------- */
/* 1. File Preview & Metadata Details Modal                                   */
/* -------------------------------------------------------------------------- */

interface FilePreviewModalProps {
  file: ManagedFile | null;
  onClose: () => void;
  onRestore: (file: ManagedFile) => void;
  onChooseLocationRestore: (file: ManagedFile) => void;
  onRequestPermanentDelete: (file: ManagedFile) => void;
}

export function FilePreviewModal({
  file,
  onClose,
  onRestore,
  onChooseLocationRestore,
  onRequestPermanentDelete,
}: FilePreviewModalProps) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, onClose]);

  useEffect(() => {
    setTextContent(null);
    setTextError(null);
    if (!file || file.fileMissingOnDisk) return;

    if (isTextPreviewable(file.name, file.mime_type)) {
      setTextLoading(true);
      apiFetch(`/api/files/${file.id}/content`)
        .then(async (res) => {
          if (!res.ok) throw new Error('Unable to load file text preview.');
          return res.text();
        })
        .then((txt) => setTextContent(txt))
        .catch((err) => setTextError(err instanceof Error ? err.message : 'Preview error'))
        .finally(() => setTextLoading(false));
    }
  }, [file]);

  if (!file) return null;

  const contentUrl = withAuthToken(`/api/files/${file.id}/content`);
  const isDeleted = file.status === 'deleted';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${file.name}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <FileIcon category={file.category} extension={file.extension} className="w-5 h-5" />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {file.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {categoryLabel(file.category)} · {formatBytes(file.size_bytes)} ·{' '}
                {isDeleted ? 'In Recycle Bin' : `Active in /${file.current_folder}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Preview Canvas + Details Sidebar */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 overflow-hidden">
          <div className="lg:col-span-2 bg-slate-100 dark:bg-[#070B16] flex items-center justify-center p-4 overflow-auto min-h-[320px] max-h-[65vh] lg:max-h-none">
            {file.fileMissingOnDisk ? (
              <div className="text-center max-w-sm p-6">
                <AlertTriangle className="w-8 h-8 text-amber-500 dark:text-amber-400 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  File binary missing on disk
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  The metadata record exists in SQLite, but the physical file at{' '}
                  <code className="text-slate-700 dark:text-slate-300">{file.disk_path}</code> could not be found.
                </p>
              </div>
            ) : file.category === 'image' ? (
              <img
                src={contentUrl}
                alt={file.name}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[58vh] object-contain rounded-lg border border-slate-200 dark:border-slate-800"
              />
            ) : file.category === 'pdf' ? (
              <iframe
                src={contentUrl}
                title={`PDF preview of ${file.name}`}
                className="w-full h-[58vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
              />
            ) : file.category === 'video' ? (
              <video
                src={contentUrl}
                controls
                className="max-w-full max-h-[58vh] rounded-lg border border-slate-200 dark:border-slate-800"
              />
            ) : isTextPreviewable(file.name, file.mime_type) ? (
              <div className="w-full h-full max-h-[58vh] overflow-auto rounded-lg bg-white dark:bg-[#0B1121] border border-slate-200 dark:border-slate-800 p-4">
                {textLoading ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">Loading text preview...</p>
                ) : textError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{textError}</p>
                ) : (
                  <pre className="text-xs font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                    {textContent}
                  </pre>
                )}
              </div>
            ) : (
              <div className="text-center max-w-sm p-6">
                <FileIcon
                  category={file.category}
                  extension={file.extension}
                  className="w-10 h-10 mx-auto mb-3"
                />
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Inline preview is unavailable for {file.extension || 'this binary format'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Inspect the file details on the right or download a copy to open locally.
                </p>
              </div>
            )}
          </div>

          {/* File Details Panel */}
          <div className="border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-5 overflow-y-auto bg-white dark:bg-[#0D1426]">
            <div className="space-y-4">
              <h3 className="font-display text-xs font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider">
                File Details
              </h3>
              <dl className="space-y-3 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">Type</dt>
                  <dd className="text-slate-900 dark:text-slate-100 font-medium text-right">
                    {categoryLabel(file.category)} ({file.extension})
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">MIME Type</dt>
                  <dd className="font-mono text-slate-700 dark:text-slate-300 text-right truncate max-w-[180px]">
                    {file.mime_type}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">File Size</dt>
                  <dd className="font-mono text-slate-900 dark:text-slate-100 tabular-nums text-right">
                    {formatBytes(file.size_bytes)} ({file.size_bytes.toLocaleString()} B)
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">Original Location</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200 text-right">
                    /{file.original_folder}
                    {file.originalFolderExists === false && (
                      <span className="block text-[11px] text-amber-600 dark:text-amber-400 font-sans">
                        Original folder unavailable
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500 dark:text-slate-400">Uploaded</dt>
                  <dd className="text-slate-800 dark:text-slate-200 tabular-nums text-right">
                    {formatDateTime(file.created_at)}
                  </dd>
                </div>
                {file.deleted_at && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500 dark:text-slate-400">Deleted Date</dt>
                    <dd className="text-slate-800 dark:text-slate-200 tabular-nums text-right">
                      {formatDateTime(file.deleted_at)}
                    </dd>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
                  <dt className="text-slate-500 dark:text-slate-400 mb-1">Storage Path</dt>
                  <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all bg-slate-50 dark:bg-[#080D1A] p-2 rounded-md border border-slate-200 dark:border-slate-800">
                    storage/{file.disk_path}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800/80">
              {isDeleted && !file.fileMissingOnDisk && (
                <>
                  <button
                    type="button"
                    onClick={() => onRestore(file)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChooseLocationRestore(file)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors"
                  >
                    <FolderInput className="w-3.5 h-3.5" />
                    <span>Choose New Location</span>
                  </button>
                </>
              )}

              {!file.fileMissingOnDisk && (
                <a
                  href={`${contentUrl}?download=1`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Copy</span>
                </a>
              )}

              {isDeleted && (
                <button
                  type="button"
                  onClick={() => onRequestPermanentDelete(file)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-500/30 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Permanently</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Recovery Destination Modal (Fallback / Custom Restore Location)         */
/* -------------------------------------------------------------------------- */

interface RestoreDestinationModalProps {
  isOpen: boolean;
  files: ManagedFile[];
  missingFolders: string[];
  folders: FolderItem[];
  onClose: () => void;
  onConfirm: (fileIds: number[], targetFolder: string) => Promise<void>;
}

export function RestoreDestinationModal({
  isOpen,
  files,
  missingFolders,
  folders,
  onClose,
  onConfirm,
}: RestoreDestinationModalProps) {
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [selectedFolder, setSelectedFolder] = useState(
    folders[0]?.name || 'Documents',
  );
  const [customFolder, setCustomFolder] = useState('Recovered');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (folders.length > 0 && !folders.some((f) => f.name === selectedFolder)) {
      setSelectedFolder(folders[0].name);
    }
  }, [folders, selectedFolder]);

  if (!isOpen) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = mode === 'existing' ? selectedFolder : customFolder.trim();
    if (!target) return;
    setSubmitting(true);
    try {
      await onConfirm(
        files.map((f) => f.id),
        target,
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Choose recovery destination"
      onClick={onClose}
    >
      <form
        onSubmit={handleConfirm}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-700/80 shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Choose Recovery Destination
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {missingFolders.length > 0
                ? `Original folder (${missingFolders.map((m) => `/${m}`).join(', ')}) is unavailable. Pick a new destination to restore ${files.length} file${files.length === 1 ? '' : 's'}.`
                : `Select where to restore ${files.length} file${files.length === 1 ? '' : 's'}.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex gap-2 p-1 rounded-lg bg-slate-100 dark:bg-[#080D1A] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMode('existing')}
              className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
                mode === 'existing'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Existing Folder
            </button>
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
                mode === 'new'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Create New Folder
            </button>
          </div>

          {mode === 'existing' ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Destination Folder
              </span>
              <select
                value={selectedFolder}
                onChange={(e) => setSelectedFolder(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              >
                {folders.map((f) => (
                  <option key={f.id} value={f.name}>
                    /{f.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                New Folder Name
              </span>
              <input
                type="text"
                required
                value={customFolder}
                onChange={(e) => setCustomFolder(e.target.value)}
                placeholder="e.g. Restored_Archive"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{submitting ? 'Restoring...' : 'Confirm Restore'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Permanent Delete Confirmation Modal                                     */
/* -------------------------------------------------------------------------- */

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  isEmptyAll: boolean;
  files: ManagedFile[];
  totalBinCount: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ConfirmDeleteModal({
  isOpen,
  isEmptyAll,
  files,
  totalBinCount,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const count = isEmptyAll ? totalBinCount : files.length;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm permanent deletion"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E1528] border border-rose-200 dark:border-rose-500/35 shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-500/40 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {isEmptyAll ? 'Empty Recycle Bin?' : 'Permanently Delete File(s)?'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {isEmptyAll
                ? `This will permanently erase all ${count} file${count === 1 ? '' : 's'} from local disk storage and SQLite. This action cannot be undone.`
                : files.length === 1
                  ? `Are you sure you want to permanently delete "${files[0].name}"? Once erased, it cannot be recovered.`
                  : `Are you sure you want to permanently delete ${count} selected files? Once erased, they cannot be recovered.`}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-50 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{submitting ? 'Deleting...' : 'Delete Permanently'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Global Upload Files Modal (Triggered from TopBar CTA)                   */
/* -------------------------------------------------------------------------- */

interface UploadModalProps {
  isOpen: boolean;
  folders: FolderItem[];
  defaultFolder: string;
  onClose: () => void;
  onUpload: (files: FileList, folder: string) => Promise<void>;
}

export function UploadModal({
  isOpen,
  folders,
  defaultFolder,
  onClose,
  onUpload,
}: UploadModalProps) {
  const [targetFolder, setTargetFolder] = useState(defaultFolder || 'Documents');
  const [selectedFiles, setSelectedFiles] = useState<FileList | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (defaultFolder) setTargetFolder(defaultFolder);
  }, [defaultFolder]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFiles || selectedFiles.length === 0) return;
    setUploading(true);
    try {
      await onUpload(selectedFiles, targetFolder);
      setSelectedFiles(null);
      onClose();
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Upload files"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-700/80 shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Upload Files to Vault
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close upload dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Destination Folder
          </span>
          <select
            value={targetFolder}
            onChange={(e) => setTargetFolder(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          >
            {folders.map((f) => (
              <option key={f.id} value={f.name}>
                /{f.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500/60 bg-slate-50 dark:bg-[#080D1A]/70 text-center cursor-pointer transition-colors">
          <input
            type="file"
            multiple
            className="hidden"
            onChange={(e) => setSelectedFiles(e.target.files)}
          />
          <UploadCloud className="w-6 h-6 text-indigo-600 dark:text-indigo-400 mx-auto mb-2" />
          <span className="block text-xs font-medium text-slate-800 dark:text-slate-200">
            {selectedFiles && selectedFiles.length > 0
              ? `${selectedFiles.length} file(s) ready to upload`
              : 'Click to browse files from your computer'}
          </span>
          <span className="block text-[11px] text-slate-500 mt-1">
            Supports images, PDFs, documents, videos & archives
          </span>
        </label>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading || !selectedFiles || selectedFiles.length === 0}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50"
          >
            {uploading ? 'Uploading...' : 'Upload Files'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Keyboard Shortcuts Reference Modal                                      */
/* -------------------------------------------------------------------------- */

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; description: string }>;
}> = [
  {
    title: 'Navigation',
    items: [
      { keys: ['Alt', '1'], description: 'Go to Dashboard' },
      { keys: ['Alt', '2'], description: 'Go to My Files' },
      { keys: ['Alt', '3'], description: 'Go to Recycle Bin' },
      { keys: ['Alt', '4'], description: 'Go to Recovered Files' },
      { keys: ['Alt', '5'], description: 'Go to Settings' },
    ],
  },
  {
    title: 'File Management & Recovery',
    items: [
      { keys: ['Ctrl', 'U'], description: 'Open Upload Files dialog' },
      { keys: ['Ctrl', 'Delete'], description: 'Move selected to Bin (My Files) or Delete Forever (Recycle Bin)' },
      { keys: ['Alt', 'R'], description: 'Restore selected files (Recycle Bin)' },
      { keys: ['Ctrl', 'A'], description: 'Select or deselect all visible files' },
    ],
  },
  {
    title: 'Search & Dialogs',
    items: [
      { keys: ['Ctrl', 'J'], description: 'Toggle File Finder Assistant chat' },
      { keys: ['Ctrl', 'K'], description: 'Focus search bar (or / outside inputs)' },
      { keys: ['?'], description: 'Toggle this shortcuts reference' },
      { keys: ['Esc'], description: 'Close active dialog or clear selection' },
    ],
  },
];

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close shortcuts dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">{group.title}</h3>
              <div className="divide-y divide-slate-200 dark:divide-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#080D1A]/60">
                {group.items.map((item) => (
                  <div
                    key={item.description}
                    className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-slate-700 dark:text-slate-200">{item.description}</span>
                    <span className="inline-flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <span key={k} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-slate-400 dark:text-slate-600">+</span>}
                          <kbd className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                            {k}
                          </kbd>
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Project Presentation (6 Slides) & Report (4 Pages) Export Modal         */
/* -------------------------------------------------------------------------- */

interface ProjectDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SLIDE_OUTLINE = [
  'Slide 1 · Introduction & Problem Overview',
  'Slide 2 · System Architecture & Dual Tech Stack',
  'Slide 3 · Quarantine, Preview & Recovery Lifecycle',
  'Slide 4 · SQLite Schema, Security & Shortcuts',
  'Slide 5 · AI File Finder Assistant & Live Metrics',
  'Slide 6 · Conclusion, Verification & Future Scope',
];

const REPORT_SECTIONS = [
  'Page 1 · Executive Summary, Objectives & Architecture',
  'Page 2 · SQLite Database Schema & Core Modules',
  'Page 3 · File Finder Assistant, Shortcuts & REST API',
  'Page 4 · Verification, Windows Setup & Conclusion',
];

export function ProjectDocsModal({ isOpen, onClose }: ProjectDocsModalProps) {
  const [downloading, setDownloading] = useState<'pptx' | 'pdf' | 'docx' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const triggerDownload = async (
    kind: 'pptx' | 'pdf' | 'docx',
    url: string,
    filename: string,
  ) => {
    setError(null);
    setDownloading(kind);
    try {
      const res = await apiFetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Download failed.');
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Download presentation and project report"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Presentation & Project Report Downloads
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generated directly from live Recycle Rescue architecture and SQLite vault telemetry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close downloads dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {error && (
            <div className="px-4 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 6-Slide PPTX Card */}
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#080D1A]/80 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <Presentation className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Presentation Deck (6 Slides)
                  </h3>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {SLIDE_OUTLINE.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={downloading !== null}
                onClick={() =>
                  triggerDownload(
                    'pptx',
                    '/api/export/presentation',
                    'Recycle_Rescue_Presentation.pptx',
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 transition-all"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {downloading === 'pptx' ? 'Generating .pptx...' : 'Download PowerPoint (.pptx)'}
                </span>
              </button>
            </div>

            {/* 4-Page Report Card */}
            <div className="p-5 rounded-xl bg-slate-50 dark:bg-[#080D1A]/80 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Project Report (4 Pages)
                  </h3>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {REPORT_SECTIONS.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() =>
                    triggerDownload(
                      'pdf',
                      '/api/export/report?format=pdf',
                      'Recycle_Rescue_Project_Report.pdf',
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {downloading === 'pdf' ? 'Generating PDF...' : 'Download Report (.pdf · 4 Pages)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() =>
                    triggerDownload(
                      'docx',
                      '/api/export/report?format=docx',
                      'Recycle_Rescue_Project_Report.docx',
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 disabled:opacity-50 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {downloading === 'docx' ? 'Generating Word...' : 'Download Editable Word (.docx)'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
