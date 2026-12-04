export type FileCategory = 'image' | 'pdf' | 'document' | 'video' | 'other';
export type FileStatus = 'active' | 'deleted';

export type NavSection =
  | 'dashboard'
  | 'my-files'
  | 'recycle-bin'
  | 'recovered'
  | 'settings';

export interface ManagedFile {
  id: number;
  name: string;
  stored_name: string;
  mime_type: string;
  extension: string;
  category: FileCategory;
  size_bytes: number;
  original_folder: string;
  current_folder: string;
  disk_path: string;
  status: FileStatus;
  created_at: string;
  deleted_at: string | null;
  restored_at: string | null;
  restored_folder: string | null;
  fileMissingOnDisk?: boolean;
  originalFolderExists?: boolean;
}

export interface FolderItem {
  id: number;
  name: string;
  is_default: number;
  created_at: string;
  activeCount: number;
  activeBytes: number;
  existsOnDisk: boolean;
}

export interface RecoveryRecord {
  id: number;
  file_id: number;
  file_name: string;
  category: FileCategory;
  size_bytes: number;
  original_folder: string;
  restored_folder: string;
  used_fallback: number;
  recovered_at: string;
  fileExists: boolean;
  currentStatus: FileStatus | null;
}

export interface CategoryStat {
  category: FileCategory;
  count: number;
  bytes: number;
}

export interface DashboardData {
  totalDeletedAllTime: number;
  recoverableCount: number;
  activeCount: number;
  recoveredCount: number;
  recycleBinBytes: number;
  activeBytes: number;
  quotaBytes: number;
  autoWarnPercent: number;
  recentDeleted: ManagedFile[];
  categoryBreakdown: CategoryStat[];
}

export interface AppSettings {
  storage_quota_mb: string;
  auto_warn_percent: string;
  default_upload_folder: string;
  retention_days: string;
  total_deleted_all_time: string;
}

export interface RestoreResponse {
  restored: ManagedFile[];
  needsDestination?: {
    fileIds: number[];
    missingFolders: string[];
    files: ManagedFile[];
  };
  missingOnDisk?: number[];
  message: string;
}

export interface PythonProjectFile {
  path: string;
  content: string;
}

export type ThemeMode = 'light' | 'dark';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  created_at: string;
  last_login_at: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  matchedFiles?: ManagedFile[];
  createdAt: string;
  isError?: boolean;
}
