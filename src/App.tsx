import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type {
  AppSettings,
  AuthUser,
  DashboardData,
  FolderItem,
  ManagedFile,
  NavSection,
  RecoveryRecord,
  RestoreResponse,
  ThemeMode,
} from './types.ts';
import { apiFetch, setSessionToken } from './utils/api.ts';
import { LoginView } from './components/LoginView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { TopBar } from './components/TopBar.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { MyFilesView } from './components/MyFilesView.tsx';
import { RecycleBinView } from './components/RecycleBinView.tsx';
import { RecoveredFilesView } from './components/RecoveredFilesView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { FileAssistantDrawer } from './components/FileAssistantDrawer.tsx';
import {
  ConfirmDeleteModal,
  FilePreviewModal,
  ProjectDocsModal,
  RestoreDestinationModal,
  ShortcutsModal,
  UploadModal,
} from './components/Modals.tsx';

interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [activeFiles, setActiveFiles] = useState<ManagedFile[]>([]);
  const [deletedFiles, setDeletedFiles] = useState<ManagedFile[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [recoveredRecords, setRecoveredRecords] = useState<RecoveryRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const [loading, setLoading] = useState(true);
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [myFilesSelectedIds, setMyFilesSelectedIds] = useState<number[]>([]);
  const [binSelectedIds, setBinSelectedIds] = useState<number[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const myFilesSearchRef = useRef<HTMLInputElement>(null);
  const binSearchRef = useRef<HTMLInputElement>(null);
  const myFilesVisibleIdsRef = useRef<number[]>([]);
  const binVisibleIdsRef = useRef<number[]>([]);

  // Modals & Drawers
  const [previewFile, setPreviewFile] = useState<ManagedFile | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [restoreDestState, setRestoreDestState] = useState<{
    open: boolean;
    files: ManagedFile[];
    missingFolders: string[];
  }>({ open: false, files: [], missingFolders: [] });
  const [deleteConfirmState, setDeleteConfirmState] = useState<{
    open: boolean;
    isEmptyAll: boolean;
    files: ManagedFile[];
  }>({ open: false, isEmptyAll: false, files: [] });

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem('rr_theme', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    const id = Date.now();
    setToast({ id, kind, text });
    setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 4500);
  }, []);

  useEffect(() => {
    let mounted = true;
    apiFetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : { authenticated: false, user: null }))
      .then((data) => {
        if (!mounted) return;
        if (data.authenticated && data.user) {
          setCurrentUser(data.user as AuthUser);
        } else {
          setSessionToken(null);
          setCurrentUser(null);
        }
      })
      .catch(() => {
        if (mounted) setCurrentUser(null);
      })
      .finally(() => {
        if (mounted) setAuthChecked(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const refreshAll = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [dashRes, activeRes, delRes, folderRes, recRes, setRes] = await Promise.all([
        apiFetch('/api/dashboard'),
        apiFetch('/api/files?status=active'),
        apiFetch('/api/files?status=deleted'),
        apiFetch('/api/folders'),
        apiFetch('/api/recovered'),
        apiFetch('/api/settings'),
      ]);

      if (
        dashRes.status === 401 ||
        activeRes.status === 401 ||
        delRes.status === 401 ||
        folderRes.status === 401 ||
        recRes.status === 401 ||
        setRes.status === 401
      ) {
        setSessionToken(null);
        setCurrentUser(null);
        return;
      }

      if (dashRes.ok) setDashboard(await dashRes.json());
      if (activeRes.ok) setActiveFiles(await activeRes.json());
      if (delRes.ok) setDeletedFiles(await delRes.json());
      if (folderRes.ok) setFolders(await folderRes.json());
      if (recRes.ok) setRecoveredRecords(await recRes.json());
      if (setRes.ok) setSettings(await setRes.json());
    } catch {
      notify('error', 'Failed to synchronize with local storage backend.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, notify]);

  useEffect(() => {
    if (currentUser) {
      setLoading(true);
      void refreshAll();
    }
  }, [currentUser, refreshAll]);

  const handleAuthenticated = useCallback((user: AuthUser) => {
    setLogoutNotice(null);
    setToast(null);
    setMyFilesSelectedIds([]);
    setBinSelectedIds([]);
    setSelectedFolder('all');
    setActiveSection('dashboard');
    setCurrentUser(user);
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // proceed with client cleanup even if network call fails
    }
    setSessionToken(null);
    setPreviewFile(null);
    setUploadModalOpen(false);
    setShortcutsModalOpen(false);
    setDocsModalOpen(false);
    setAssistantOpen(false);
    setMobileNavOpen(false);
    setRestoreDestState({ open: false, files: [], missingFolders: [] });
    setDeleteConfirmState({ open: false, isEmptyAll: false, files: [] });
    setMyFilesSelectedIds([]);
    setBinSelectedIds([]);
    setToast(null);
    setCurrentUser(null);
    setLogoutNotice('You have been signed out of Recycle Rescue.');
  }, []);

  const handleUploadFiles = async (fileList: FileList | File[], folder: string) => {
    const form = new FormData();
    form.append('folder', folder);
    Array.from(fileList).forEach((f) => form.append('files', f));

    const res = await apiFetch('/api/files/upload', {
      method: 'POST',
      body: form,
    });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = await res.json();
    if (!res.ok) {
      notify('error', body.error || 'Upload failed.');
      return;
    }
    notify('success', `Uploaded ${body.count} file${body.count === 1 ? '' : 's'} to /${folder}.`);
    await refreshAll();
  };

  const handleDeleteToBin = async (ids: number[]) => {
    const res = await apiFetch('/api/files/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = await res.json();
    if (!res.ok) {
      notify('error', body.error || 'Failed to move files to Recycle Bin.');
      return;
    }
    notify('success', body.message || 'Moved to Recycle Bin.');
    await refreshAll();
  };

  const handleRestore = async (ids: number[], targetFolder?: string) => {
    const res = await apiFetch('/api/files/restore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids, targetFolder }),
    });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = (await res.json()) as RestoreResponse & { error?: string };

    if (!res.ok) {
      notify('error', body.error || 'File recovery failed.');
      return;
    }

    if (body.needsDestination) {
      setRestoreDestState({
        open: true,
        files: body.needsDestination.files,
        missingFolders: body.needsDestination.missingFolders,
      });
      return;
    }

    setPreviewFile(null);
    notify('success', body.message || 'File restored successfully.');
    await refreshAll();
  };

  const handlePermanentDeleteConfirm = async () => {
    if (deleteConfirmState.isEmptyAll) {
      const res = await apiFetch('/api/recycle-bin/empty', { method: 'POST' });
      if (res.status === 401) {
        setSessionToken(null);
        setCurrentUser(null);
        return;
      }
      const body = await res.json();
      if (!res.ok) {
        notify('error', body.error || 'Failed to empty Recycle Bin.');
        return;
      }
      setPreviewFile(null);
      notify('success', body.message);
      await refreshAll();
      return;
    }

    const ids = deleteConfirmState.files.map((f) => f.id);
    const res = await apiFetch('/api/files/permanent-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = await res.json();
    if (!res.ok) {
      notify('error', body.error || 'Permanent delete failed.');
      return;
    }
    setPreviewFile(null);
    notify('success', body.message);
    await refreshAll();
  };

  const handleCreateFolder = async (name: string) => {
    const res = await apiFetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = await res.json();
    if (!res.ok) {
      notify('error', body.error || 'Could not create folder.');
      return;
    }
    notify('success', `Created folder /${body.name}.`);
    await refreshAll();
  };

  const handleDeleteFolder = async (name: string) => {
    const res = await apiFetch(`/api/folders/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = await res.json();
    if (!res.ok) {
      notify('error', body.error || 'Could not remove folder.');
      return;
    }
    if (selectedFolder === name) setSelectedFolder('all');
    notify('success', `Removed folder /${name}.`);
    await refreshAll();
  };

  const handleSaveSettings = async (next: Partial<AppSettings>) => {
    const res = await apiFetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = await res.json();
    if (!res.ok) {
      notify('error', body.error || 'Failed to save settings.');
      return;
    }
    setSettings(body);
    notify('success', 'Settings saved to SQLite.');
    await refreshAll();
  };

  const handleResetSamples = async () => {
    const res = await apiFetch('/api/settings/reset-demo', { method: 'POST' });
    if (res.status === 401) {
      setSessionToken(null);
      setCurrentUser(null);
      return;
    }
    const body = await res.json();
    if (!res.ok) {
      notify('error', body.error || 'Failed to add sample files.');
      return;
    }
    notify('success', body.message);
    await refreshAll();
  };

  const handlePreviewById = (fileId: number) => {
    const found =
      activeFiles.find((f) => f.id === fileId) || deletedFiles.find((f) => f.id === fileId);
    if (found) {
      setPreviewFile(found);
    } else {
      notify('error', 'File is no longer available for preview.');
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    if (!currentUser) return undefined;

    const isTypingTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const anyModalOpen =
      Boolean(previewFile) ||
      uploadModalOpen ||
      shortcutsModalOpen ||
      docsModalOpen ||
      assistantOpen ||
      restoreDestState.open ||
      deleteConfirmState.open;

    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const typing = isTypingTarget(e.target);

      // Escape: close topmost modal or clear selection
      if (e.key === 'Escape') {
        if (docsModalOpen) {
          setDocsModalOpen(false);
          return;
        }
        if (shortcutsModalOpen) {
          setShortcutsModalOpen(false);
          return;
        }
        if (deleteConfirmState.open) {
          setDeleteConfirmState({ open: false, isEmptyAll: false, files: [] });
          return;
        }
        if (restoreDestState.open) {
          setRestoreDestState({ open: false, files: [], missingFolders: [] });
          return;
        }
        if (uploadModalOpen) {
          setUploadModalOpen(false);
          return;
        }
        if (previewFile) {
          setPreviewFile(null);
          return;
        }
        if (assistantOpen) {
          setAssistantOpen(false);
          return;
        }
        if (activeSection === 'my-files' && myFilesSelectedIds.length > 0) {
          setMyFilesSelectedIds([]);
          return;
        }
        if (activeSection === 'recycle-bin' && binSelectedIds.length > 0) {
          setBinSelectedIds([]);
          return;
        }
        return;
      }

      // Ctrl/Cmd + J: Toggle File Finder Assistant
      if (mod && !e.shiftKey && !e.altKey && key === 'j') {
        e.preventDefault();
        setShortcutsModalOpen(false);
        setAssistantOpen((v) => !v);
        return;
      }

      // Ctrl/Cmd + U: Open Upload Files dialog
      if (mod && !e.shiftKey && !e.altKey && key === 'u') {
        e.preventDefault();
        setShortcutsModalOpen(false);
        setUploadModalOpen(true);
        return;
      }

      // Ctrl/Cmd + K: Focus search bar
      if (mod && !e.shiftKey && !e.altKey && key === 'k') {
        e.preventDefault();
        if (activeSection === 'my-files') {
          myFilesSearchRef.current?.focus();
        } else {
          setActiveSection('recycle-bin');
          requestAnimationFrame(() => binSearchRef.current?.focus());
        }
        return;
      }

      // Ctrl/Cmd + Delete or Ctrl/Cmd + Backspace: Move selected to bin (My Files) or Permanent Delete (Recycle Bin)
      if (mod && !e.shiftKey && !e.altKey && (e.key === 'Delete' || e.key === 'Backspace')) {
        if (typing || anyModalOpen) return;
        e.preventDefault();
        if (activeSection === 'my-files') {
          if (myFilesSelectedIds.length === 0) {
            notify('error', 'Select one or more files first, then press Ctrl+Delete to move them to the Recycle Bin.');
            return;
          }
          void handleDeleteToBin(myFilesSelectedIds).then(() => setMyFilesSelectedIds([]));
          return;
        }
        if (activeSection === 'recycle-bin') {
          const targets = deletedFiles.filter((f) => binSelectedIds.includes(f.id));
          if (targets.length === 0) {
            notify('error', 'Select one or more deleted files first, then press Ctrl+Delete to permanently erase.');
            return;
          }
          setDeleteConfirmState({ open: true, isEmptyAll: false, files: targets });
          return;
        }
        return;
      }

      // Alt + R: Restore selected files in Recycle Bin
      if (e.altKey && !mod && !e.shiftKey && key === 'r') {
        if (typing || anyModalOpen) return;
        if (activeSection === 'recycle-bin') {
          e.preventDefault();
          if (binSelectedIds.length === 0) {
            notify('error', 'Select one or more files in the Recycle Bin first, then press Alt+R to restore.');
            return;
          }
          void handleRestore(binSelectedIds).then(() => setBinSelectedIds([]));
        }
        return;
      }

      // Alt + 1..5: Switch views
      if (e.altKey && !mod && !e.shiftKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
        if (anyModalOpen) return;
        e.preventDefault();
        const sections: NavSection[] = [
          'dashboard',
          'my-files',
          'recycle-bin',
          'recovered',
          'settings',
        ];
        const targetSection = sections[Number(e.key) - 1];
        if (targetSection) setActiveSection(targetSection);
        return;
      }

      // Ctrl/Cmd + A: Select / Deselect all visible files (outside inputs)
      if (mod && !e.shiftKey && !e.altKey && key === 'a') {
        if (typing || anyModalOpen) return;
        if (activeSection === 'my-files') {
          e.preventDefault();
          const visible = myFilesVisibleIdsRef.current;
          const all = visible.length > 0 && visible.every((id) => myFilesSelectedIds.includes(id));
          setMyFilesSelectedIds(all ? [] : visible);
        } else if (activeSection === 'recycle-bin') {
          e.preventDefault();
          const visible = binVisibleIdsRef.current;
          const all = visible.length > 0 && visible.every((id) => binSelectedIds.includes(id));
          setBinSelectedIds(all ? [] : visible);
        }
        return;
      }

      // Non-modifier shortcuts outside text inputs
      if (typing || mod || e.altKey) return;

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsModalOpen((v) => !v);
        return;
      }

      if (e.key === '/' && !anyModalOpen) {
        e.preventDefault();
        if (activeSection === 'my-files') {
          myFilesSearchRef.current?.focus();
        } else {
          setActiveSection('recycle-bin');
          requestAnimationFrame(() => binSearchRef.current?.focus());
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeSection,
    assistantOpen,
    binSelectedIds,
    currentUser,
    deleteConfirmState.open,
    deletedFiles,
    docsModalOpen,
    myFilesSelectedIds,
    notify,
    previewFile,
    restoreDestState.open,
    shortcutsModalOpen,
    uploadModalOpen,
  ]);

  if (!authChecked) {
    return (
      <div className="min-h-screen desktop-canvas text-slate-900 dark:text-slate-100 flex items-center justify-center">
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Restoring session...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginView
        theme={theme}
        onToggleTheme={toggleTheme}
        notice={logoutNotice}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen desktop-canvas text-slate-900 dark:text-slate-100 flex">
      <Sidebar
        activeSection={activeSection}
        onSelect={setActiveSection}
        recycleBinCount={deletedFiles.length}
        recycleBinBytes={dashboard?.recycleBinBytes ?? 0}
        quotaBytes={dashboard?.quotaBytes ?? 500 * 1024 * 1024}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onOpenShortcuts={() => setShortcutsModalOpen(true)}
        onOpenAssistant={() => setAssistantOpen(true)}
        onOpenProjectDocs={() => setDocsModalOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        user={currentUser}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          recycleBinCount={deletedFiles.length}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onTriggerUpload={() => setUploadModalOpen(true)}
          onEmptyRecycleBin={() =>
            setDeleteConfirmState({ open: true, isEmptyAll: true, files: [] })
          }
          onOpenAssistant={() => setAssistantOpen(true)}
        />

        <main className="flex-1 px-5 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {toast && (
            <div
              role="status"
              className={`mb-5 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
                toast.kind === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-500/40 dark:text-emerald-200'
                  : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-500/40 dark:text-rose-200'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                )}
                <span>{toast.text}</span>
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loading}
              onNavigate={setActiveSection}
              onPreview={setPreviewFile}
              onRestore={(file) => handleRestore([file.id])}
              onRequestPermanentDelete={(files) =>
                setDeleteConfirmState({ open: true, isEmptyAll: false, files })
              }
            />
          )}

          {activeSection === 'my-files' && (
            <MyFilesView
              files={activeFiles}
              folders={folders}
              loading={loading}
              selectedFolder={selectedFolder}
              selectedIds={myFilesSelectedIds}
              onSelectedIdsChange={setMyFilesSelectedIds}
              searchInputRef={myFilesSearchRef}
              visibleIdsRef={myFilesVisibleIdsRef}
              onSelectFolder={setSelectedFolder}
              onUploadFiles={handleUploadFiles}
              onDeleteToBin={handleDeleteToBin}
              onPreview={setPreviewFile}
              onCreateFolder={handleCreateFolder}
              onDeleteFolder={handleDeleteFolder}
            />
          )}

          {activeSection === 'recycle-bin' && (
            <RecycleBinView
              files={deletedFiles}
              loading={loading}
              selectedIds={binSelectedIds}
              onSelectedIdsChange={setBinSelectedIds}
              searchInputRef={binSearchRef}
              visibleIdsRef={binVisibleIdsRef}
              onPreview={setPreviewFile}
              onRestore={(ids) => handleRestore(ids)}
              onChooseLocationRestore={(files) =>
                setRestoreDestState({ open: true, files, missingFolders: [] })
              }
              onRequestPermanentDelete={(files) =>
                setDeleteConfirmState({ open: true, isEmptyAll: false, files })
              }
              onEmptyRecycleBin={() =>
                setDeleteConfirmState({ open: true, isEmptyAll: true, files: [] })
              }
            />
          )}

          {activeSection === 'recovered' && (
            <RecoveredFilesView
              records={recoveredRecords}
              activeFiles={activeFiles}
              loading={loading}
              onPreviewById={handlePreviewById}
              onOpenFolder={(folder) => {
                setSelectedFolder(folder);
                setActiveSection('my-files');
              }}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={settings}
              folders={folders}
              theme={theme}
              onToggleTheme={toggleTheme}
              user={currentUser}
              onLogout={handleLogout}
              onSaveSettings={handleSaveSettings}
              onResetSampleFiles={handleResetSamples}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
        onRestore={(file) => handleRestore([file.id])}
        onChooseLocationRestore={(file) => {
          setPreviewFile(null);
          setRestoreDestState({ open: true, files: [file], missingFolders: [] });
        }}
        onRequestPermanentDelete={(file) => {
          setDeleteConfirmState({ open: true, isEmptyAll: false, files: [file] });
        }}
      />

      <RestoreDestinationModal
        isOpen={restoreDestState.open}
        files={restoreDestState.files}
        missingFolders={restoreDestState.missingFolders}
        folders={folders}
        onClose={() =>
          setRestoreDestState({ open: false, files: [], missingFolders: [] })
        }
        onConfirm={(ids, targetFolder) => handleRestore(ids, targetFolder)}
      />

      <ConfirmDeleteModal
        isOpen={deleteConfirmState.open}
        isEmptyAll={deleteConfirmState.isEmptyAll}
        files={deleteConfirmState.files}
        totalBinCount={deletedFiles.length}
        onClose={() =>
          setDeleteConfirmState({ open: false, isEmptyAll: false, files: [] })
        }
        onConfirm={handlePermanentDeleteConfirm}
      />

      <UploadModal
        isOpen={uploadModalOpen}
        folders={folders}
        defaultFolder={
          selectedFolder !== 'all'
            ? selectedFolder
            : settings?.default_upload_folder || 'Documents'
        }
        onClose={() => setUploadModalOpen(false)}
        onUpload={(fileList, folder) => handleUploadFiles(fileList, folder)}
      />

      <ShortcutsModal
        isOpen={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />

      <ProjectDocsModal
        isOpen={docsModalOpen}
        onClose={() => setDocsModalOpen(false)}
      />

      <FileAssistantDrawer
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        onPreviewFile={(file) => setPreviewFile(file)}
        onRestoreFile={(file) => handleRestore([file.id])}
        onOpenFolder={(folder) => {
          setSelectedFolder(folder);
          setActiveSection('my-files');
        }}
        onGoToBin={() => setActiveSection('recycle-bin')}
      />
    </div>
  );
}
