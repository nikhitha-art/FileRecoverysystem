import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import Database from 'better-sqlite3';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import type {
  AuthUser,
  FileCategory,
  ManagedFile,
  FolderItem,
  RecoveryRecord,
  CategoryStat,
} from './src/types.ts';
import {
  buildDocxReportBuffer,
  buildPdfReportBuffer,
  buildPresentationBuffer,
  type ExportVaultStats,
} from './exportGenerators.ts';

const PORT = 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.join(ROOT_DIR, 'data');
const STORAGE_DIR = path.join(ROOT_DIR, 'storage');
const ACTIVE_DIR = path.join(STORAGE_DIR, 'active');
const BIN_DIR = path.join(STORAGE_DIR, 'recycle_bin');
const TEMP_UPLOAD_DIR = path.join(STORAGE_DIR, 'tmp_uploads');
const DB_PATH = path.join(DATA_DIR, 'recycle_rescue.db');
const PYTHON_APP_DIR = path.join(ROOT_DIR, 'python_flask_app');

const DEFAULT_FOLDERS = ['Documents', 'Pictures', 'Projects', 'Downloads', 'Desktop'];

function ensureDirectories() {
  for (const dir of [DATA_DIR, STORAGE_DIR, ACTIVE_DIR, BIN_DIR, TEMP_UPLOAD_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

ensureDirectories();

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    extension TEXT NOT NULL,
    category TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    original_folder TEXT NOT NULL,
    current_folder TEXT NOT NULL,
    disk_path TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('active', 'deleted')),
    created_at TEXT NOT NULL,
    deleted_at TEXT,
    restored_at TEXT,
    restored_folder TEXT
  );

  CREATE TABLE IF NOT EXISTS recovery_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_id INTEGER NOT NULL,
    file_name TEXT NOT NULL,
    category TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    original_folder TEXT NOT NULL,
    restored_folder TEXT NOT NULL,
    used_fallback INTEGER NOT NULL DEFAULT 0,
    recovered_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function initAuthSchema() {
  const existingCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const hasEmailCol = existingCols.some((c) => c.name === 'email');
  if (existingCols.length > 0 && !hasEmailCol) {
    db.exec('DROP TABLE IF EXISTS sessions; DROP TABLE IF EXISTS users;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      created_at TEXT NOT NULL,
      last_login_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

initAuthSchema();

const SESSION_COOKIE_NAME = 'rr_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  if (!raw) return {};
  const result: Record<string, string> = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || req.protocol === 'https' || xfProto.includes('https');
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const crossSiteAttrs = isHttpsRequest(req) ? '; SameSite=None; Secure' : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/${crossSiteAttrs}; Max-Age=${maxAge}`,
  );
}

function clearSessionCookie(req: Request, res: Response): void {
  const crossSiteAttrs = isHttpsRequest(req) ? '; SameSite=None; Secure' : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/${crossSiteAttrs}; Max-Age=0`,
  );
}

function extractSessionToken(req: Request): string | null {
  const authHeader = String(req.headers.authorization || '').trim();
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }

  const queryToken = req.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }

  return null;
}

function getSessionUser(req: Request): AuthUser | null {
  const token = extractSessionToken(req);
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.created_at, u.last_login_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token) as (AuthUser & { expires_at: string }) | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    created_at: row.created_at,
    last_login_at: row.last_login_at,
  };
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const user = getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in with your name and email.' });
    return;
  }
  (req as Request & { authUser?: AuthUser }).authUser = user;
  next();
}

function formatBytesHuman(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${idx === 0 ? val.toFixed(0) : val.toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2)} ${units[idx]}`;
}

function getSetting(key: string, fallback: string): string {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

function initDefaultSettingsAndFolders() {
  const defaults: Record<string, string> = {
    storage_quota_mb: '500',
    auto_warn_percent: '80',
    default_upload_folder: 'Documents',
    retention_days: '30',
    total_deleted_all_time: '0',
  };

  for (const [k, v] of Object.entries(defaults)) {
    const existing = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(k);
    if (!existing) {
      setSetting(k, v);
    }
  }

  const now = new Date().toISOString();
  const folderCount = (db.prepare('SELECT COUNT(*) as c FROM folders').get() as { c: number }).c;
  if (folderCount === 0) {
    for (const name of DEFAULT_FOLDERS) {
      fs.mkdirSync(path.join(ACTIVE_DIR, name), { recursive: true });
      db.prepare('INSERT OR IGNORE INTO folders (name, is_default, created_at) VALUES (?, 1, ?)').run(
        name,
        now,
      );
    }
  } else {
    // Ensure folder directories on disk match DB folders
    const rows = db.prepare('SELECT name FROM folders').all() as { name: string }[];
    for (const r of rows) {
      fs.mkdirSync(path.join(ACTIVE_DIR, r.name), { recursive: true });
    }
  }
}

function createSamplePdfBuffer(title: string, subtitle: string, lines: string[]): Buffer {
  const escapePdfText = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const textOps: string[] = [
    'BT',
    '/F1 20 Tf',
    '54 740 Td',
    `(${escapePdfText(title)}) Tj`,
    '/F1 11 Tf',
    '0 -26 Td',
    `(${escapePdfText(subtitle)}) Tj`,
    '0 -18 Td',
    '(----------------------------------------------------------------------) Tj',
  ];

  for (const line of lines) {
    textOps.push('0 -20 Td');
    textOps.push(`(${escapePdfText(line)}) Tj`);
  }
  textOps.push('ET');

  const streamContent = textOps.join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function createSampleSvgBlueprint(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#080D1A"/>
      <stop offset="100%" stop-color="#171B3A"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#7C3AED"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bg)"/>
  <g stroke="#1E293B" stroke-width="1">
    <path d="M0 90H960 M0 180H960 M0 270H960 M0 360H960 M0 450H960"/>
    <path d="M160 0V540 M320 0V540 M480 0V540 M640 0V540 M800 0V540"/>
  </g>
  <rect x="72" y="64" width="816" height="412" rx="14" fill="#0F172A" fill-opacity="0.9" stroke="#334155" stroke-width="1.5"/>
  <text x="108" y="114" fill="#F8FAFC" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700">Recycle Rescue - Storage Isolation Blueprint</text>
  <text x="108" y="142" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="14">Application-level quarantine vault with SQLite metadata tracking</text>
  <rect x="108" y="184" width="210" height="170" rx="10" fill="#131C33" stroke="#3B82F6" stroke-width="1.5"/>
  <text x="128" y="220" fill="#93C5FD" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600">1. Active Vault</text>
  <text x="128" y="248" fill="#CBD5E1" font-family="monospace" font-size="12">/storage/active/</text>
  <text x="128" y="276" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="12">Documents, Pictures,</text>
  <text x="128" y="294" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="12">Projects, Downloads</text>
  <path d="M326 269H368" stroke="#6366F1" stroke-width="2.5" stroke-dasharray="5 4"/>
  <polygon points="368,263 380,269 368,275" fill="#6366F1"/>
  <rect x="386" y="184" width="210" height="170" rx="10" fill="#181936" stroke="#8B5CF6" stroke-width="1.5"/>
  <text x="406" y="220" fill="#C4B5FD" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600">2. Recycle Bin</text>
  <text x="406" y="248" fill="#CBD5E1" font-family="monospace" font-size="12">/storage/recycle_bin/</text>
  <text x="406" y="276" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="12">Quarantined binaries</text>
  <text x="406" y="294" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="12">awaiting recovery</text>
  <path d="M604 269H646" stroke="#10B981" stroke-width="2.5"/>
  <polygon points="646,263 658,269 646,275" fill="#10B981"/>
  <rect x="664" y="184" width="190" height="170" rx="10" fill="#0F2426" stroke="#10B981" stroke-width="1.5"/>
  <text x="684" y="220" fill="#6EE7B7" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600">3. Safe Restore</text>
  <text x="684" y="248" fill="#CBD5E1" font-family="monospace" font-size="12">Original or Custom</text>
  <text x="684" y="276" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="12">Validates target path</text>
  <text x="684" y="294" fill="#94A3B8" font-family="Segoe UI, Arial, sans-serif" font-size="12">before moving bytes</text>
  <rect x="108" y="388" width="746" height="48" rx="8" fill="url(#accent)" fill-opacity="0.22" stroke="#6366F1" stroke-opacity="0.45"/>
  <text x="128" y="417" fill="#E2E8F0" font-family="monospace" font-size="13">SQLite Persistence: data/recycle_rescue.db (files · folders · recovery_history)</text>
</svg>`;
}

function seedInitialFilesIfFirstRun() {
  const alreadySeeded = getSetting('initial_seed_complete', '0');
  if (alreadySeeded === '1') return;

  const now = Date.now();
  const iso = (offsetMins: number) => new Date(now - offsetMins * 60_000).toISOString();

  const samples: Array<{
    name: string;
    folder: string;
    mime: string;
    ext: string;
    category: FileCategory;
    status: 'active' | 'deleted';
    deletedAt: string | null;
    content: Buffer | string;
  }> = [
    {
      name: 'Q4_Recovery_Plan.pdf',
      folder: 'Documents',
      mime: 'application/pdf',
      ext: '.pdf',
      category: 'pdf',
      status: 'deleted',
      deletedAt: iso(18),
      content: createSamplePdfBuffer(
        'Q4 Recovery Plan - Recycle Rescue',
        'Document Reference: RR-2026-04 | Folder: Documents',
        [
          '1. Purpose: Verify safe file quarantine and non-destructive deletion.',
          '2. Storage Layer: Local disk quarantine directory backed by SQLite.',
          '3. Restoration Policy: Restores to original folder when available,',
          '   or prompts operator to select an alternate destination folder.',
          '4. Preview Support: Inline PDF, Image, Video, and Text inspection.',
        ],
      ),
    },
    {
      name: 'Storage_Architecture_Diagram.svg',
      folder: 'Pictures',
      mime: 'image/svg+xml',
      ext: '.svg',
      category: 'image',
      status: 'deleted',
      deletedAt: iso(42),
      content: createSampleSvgBlueprint(),
    },
    {
      name: 'Release_Checklist_v2.txt',
      folder: 'Projects',
      mime: 'text/plain',
      ext: '.txt',
      category: 'document',
      status: 'deleted',
      deletedAt: iso(95),
      content: [
        'Recycle Rescue - Release Verification Notes',
        '==========================================',
        '- Confirm file upload writes real bytes to local storage',
        '- Confirm delete moves file to recycle_bin directory',
        '- Confirm restore returns file to original folder or custom target',
        '- Confirm permanent delete unlinks file from disk and SQLite',
      ].join('\n'),
    },
    {
      name: 'System_Audit_Policy.pdf',
      folder: 'Documents',
      mime: 'application/pdf',
      ext: '.pdf',
      category: 'pdf',
      status: 'active',
      deletedAt: null,
      content: createSamplePdfBuffer(
        'System Audit & Retention Policy',
        'Active File Sample | Folder: Documents',
        [
          'This file currently resides in the active Documents folder.',
          'Try deleting it to test moving a file into the Recycle Bin,',
          'then preview and restore it back to Documents or a new location.',
        ],
      ),
    },
    {
      name: 'Telemetry_Export_2026.csv',
      folder: 'Downloads',
      mime: 'text/csv',
      ext: '.csv',
      category: 'document',
      status: 'active',
      deletedAt: null,
      content: [
        'timestamp,folder,action,bytes,status',
        '2026-11-18T08:10:00Z,Documents,upload,1420,success',
        '2026-11-18T08:25:00Z,Pictures,upload,2984,success',
        '2026-11-18T08:40:00Z,Projects,quarantine,312,deleted',
      ].join('\n'),
    },
  ];

  let deletedSeedCount = 0;
  for (const s of samples) {
    const storedName = `${crypto.randomUUID().slice(0, 8)}_${sanitizeFilename(s.name)}`;
    const buf = typeof s.content === 'string' ? Buffer.from(s.content, 'utf8') : s.content;

    let diskRelPath = '';
    if (s.status === 'active') {
      fs.mkdirSync(path.join(ACTIVE_DIR, s.folder), { recursive: true });
      diskRelPath = path.join('active', s.folder, storedName);
    } else {
      diskRelPath = path.join('recycle_bin', storedName);
      deletedSeedCount += 1;
    }

    fs.writeFileSync(path.join(STORAGE_DIR, diskRelPath), buf);

    db.prepare(
      `INSERT INTO files (
        name, stored_name, mime_type, extension, category, size_bytes,
        original_folder, current_folder, disk_path, status, created_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      s.name,
      storedName,
      s.mime,
      s.ext,
      s.category,
      buf.length,
      s.folder,
      s.status === 'active' ? s.folder : 'Recycle Bin',
      diskRelPath,
      s.status,
      iso(180),
      s.deletedAt,
    );
  }

  setSetting('total_deleted_all_time', String(deletedSeedCount));
  setSetting('initial_seed_complete', '1');
}

function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base || `file_${Date.now()}`;
}

function sanitizeFolderName(name: string): string {
  return name.trim().replace(/[\\/:*?"<>|]/g, '').replace(/\.\./g, '').trim();
}

function classifyFile(filename: string, mimeType: string): FileCategory {
  const ext = path.extname(filename).toLowerCase();
  const mime = (mimeType || '').toLowerCase();

  if (mime.startsWith('image/') || ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico'].includes(ext)) {
    return 'image';
  }
  if (mime === 'application/pdf' || ext === '.pdf') {
    return 'pdf';
  }
  if (mime.startsWith('video/') || ['.mp4', '.webm', '.mov', '.avi', '.mkv'].includes(ext)) {
    return 'video';
  }
  if (
    mime.startsWith('text/') ||
    [
      '.txt',
      '.md',
      '.csv',
      '.json',
      '.doc',
      '.docx',
      '.xls',
      '.xlsx',
      '.ppt',
      '.pptx',
      '.rtf',
      '.log',
      '.xml',
      '.yaml',
      '.yml',
    ].includes(ext)
  ) {
    return 'document';
  }
  return 'other';
}

function inferMimeType(filename: string, providedMime?: string): string {
  if (providedMime && providedMime !== 'application/octet-stream') {
    return providedMime;
  }
  const ext = path.extname(filename).toLowerCase();
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.csv': 'text/csv',
    '.json': 'application/json',
    '.log': 'text/plain',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
  };
  return map[ext] || providedMime || 'application/octet-stream';
}

function resolveStoragePath(relPath: string): string {
  const resolved = path.resolve(STORAGE_DIR, relPath);
  if (!resolved.startsWith(path.resolve(STORAGE_DIR))) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

function enrichFileRow(row: ManagedFile): ManagedFile {
  const absPath = resolveStoragePath(row.disk_path);
  const existsOnDisk = fs.existsSync(absPath);
  const origFolderRow = db.prepare('SELECT name FROM folders WHERE name = ?').get(row.original_folder);
  const origFolderOnDisk = fs.existsSync(path.join(ACTIVE_DIR, row.original_folder));
  return {
    ...row,
    fileMissingOnDisk: !existsOnDisk,
    originalFolderExists: Boolean(origFolderRow && origFolderOnDisk),
  };
}

initDefaultSettingsAndFolders();
seedInitialFilesIfFirstRun();

const upload = multer({
  dest: TEMP_UPLOAD_DIR,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB per file
    files: 20,
  },
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Health (public)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, database: 'sqlite', storage: 'local' });
  });

  // Authentication (Name + Email)
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getSessionUser(req);
    if (!user) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({ authenticated: true, user });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    try {
      const rawName = String(req.body?.name || '').trim();
      const rawEmail = String(req.body?.email || '').trim().toLowerCase();

      if (rawName.length < 1 || rawName.length > 80) {
        res.status(400).json({ error: 'Please enter your name (1 to 80 characters).' });
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(rawEmail) || rawEmail.length > 160) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO users (name, email, created_at, last_login_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
           name = excluded.name,
           last_login_at = excluded.last_login_at`,
      ).run(rawName, rawEmail, now, now);

      const user = db
        .prepare('SELECT id, name, email, created_at, last_login_at FROM users WHERE email = ?')
        .get(rawEmail) as AuthUser;

      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      db.prepare(
        'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      ).run(token, user.id, now, expiresAt);

      setSessionCookie(req, res, token);
      res.json({ authenticated: true, user, token });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sign-in failed' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    try {
      const token = extractSessionToken(req);
      if (token) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      }
      clearSessionCookie(req, res);
      res.json({ ok: true, message: 'Signed out cleanly.' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sign-out failed' });
    }
  });

  // Protect all vault, settings, chat, and export APIs
  app.use('/api', requireAuth);

  // Conversational File Finder & Storage Assistant (Gemini API)
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Please configure your Gemini API key in Settings > Secrets.',
        });
        return;
      }

      const message = String(req.body?.message || '').trim();
      const history = Array.isArray(req.body?.history) ? req.body.history : [];

      if (!message) {
        res.status(400).json({ error: 'Please enter a message for the file assistant.' });
        return;
      }

      const allFiles = (db.prepare('SELECT * FROM files ORDER BY id ASC').all() as ManagedFile[]).map(
        enrichFileRow,
      );
      const folders = db.prepare('SELECT name, is_default, created_at FROM folders ORDER BY name ASC').all();
      const recoveryHistory = db
        .prepare('SELECT * FROM recovery_history ORDER BY datetime(recovered_at) DESC LIMIT 20')
        .all();

      const activeBytes = allFiles
        .filter((f) => f.status === 'active')
        .reduce((sum, f) => sum + f.size_bytes, 0);
      const recycleBinBytes = allFiles
        .filter((f) => f.status === 'deleted')
        .reduce((sum, f) => sum + f.size_bytes, 0);
      const quotaMb = Math.max(10, Number(getSetting('storage_quota_mb', '500')) || 500);
      const quotaBytes = quotaMb * 1024 * 1024;

      const vaultSnapshot = {
        summary: {
          totalFilesTracked: allFiles.length,
          activeFileCount: allFiles.filter((f) => f.status === 'active').length,
          recycleBinFileCount: allFiles.filter((f) => f.status === 'deleted').length,
          activeStorage: `${formatBytesHuman(activeBytes)} (${activeBytes} bytes)`,
          recycleBinStorage: `${formatBytesHuman(recycleBinBytes)} (${recycleBinBytes} bytes)`,
          totalVaultStorage: `${formatBytesHuman(activeBytes + recycleBinBytes)} (${activeBytes + recycleBinBytes} bytes)`,
          recycleBinQuota: `${quotaMb} MB (${quotaBytes} bytes)`,
          recycleBinQuotaUsedPercent: Number(((recycleBinBytes / quotaBytes) * 100).toFixed(2)),
        },
        folders,
        files: allFiles.map((f) => ({
          id: f.id,
          name: f.name,
          category: f.category,
          extension: f.extension,
          mime_type: f.mime_type,
          size_human: formatBytesHuman(f.size_bytes),
          size_bytes: f.size_bytes,
          status: f.status,
          current_location: f.status === 'active' ? `My Files / ${f.current_folder}` : 'Recycle Bin',
          original_folder: f.original_folder,
          original_folder_available: f.originalFolderExists,
          disk_path: `storage/${f.disk_path}`,
          file_missing_on_disk: f.fileMissingOnDisk,
          uploaded_at: f.created_at,
          deleted_at: f.deleted_at,
          restored_at: f.restored_at,
          restored_folder: f.restored_folder,
        })),
        recentRecoveryHistory: recoveryHistory,
      };

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const recentHistoryText = history
        .slice(-8)
        .map((h: { role?: string; content?: string }) =>
          `${h.role === 'user' ? 'User' : 'Assistant'}: ${String(h.content || '')}`,
        )
        .join('\n');

      const prompt = [
        'LIVE SQLITE VAULT INVENTORY (AUTHORITATIVE DATA):',
        JSON.stringify(vaultSnapshot, null, 2),
        '',
        recentHistoryText ? `RECENT CONVERSATION:\n${recentHistoryText}\n` : '',
        `USER QUESTION: ${message}`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are the Recycle Rescue File & Storage Assistant. Answer questions strictly using the provided LIVE SQLITE VAULT INVENTORY. ' +
            'Help users find files, report exact locations (whether in My Files/<folder> or Recycle Bin, plus exact disk_path and original_folder), ' +
            'exact storage occupied (both human-readable size and exact byte count), file type/MIME type, upload/deletion/recovery timestamps, ' +
            'and overall Recycle Bin quota usage. Never invent files or sizes not present in the inventory. ' +
            'Keep answers clear, concise, and well-structured. Return all matching file IDs in matchedFileIds.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description:
                  'Helpful, conversational answer with exact file locations, storage sizes, paths, and metadata.',
              },
              matchedFileIds: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
                description:
                  'Array of file IDs from the vault inventory that directly match or were referenced in the answer.',
              },
            },
            required: ['reply', 'matchedFileIds'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      let parsed: { reply?: string; matchedFileIds?: number[] } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { reply: rawText || 'I could not parse the assistant response.', matchedFileIds: [] };
      }

      const idSet = new Set(
        Array.isArray(parsed.matchedFileIds)
          ? parsed.matchedFileIds.map((n) => Number(n)).filter((n) => Number.isInteger(n))
          : [],
      );
      const matchedFiles = allFiles.filter((f) => idSet.has(f.id));

      res.json({
        reply: parsed.reply || 'No response generated.',
        matchedFiles,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Assistant request failed';
      res.status(502).json({ error: `Gemini Assistant Error: ${errMsg}` });
    }
  });

  // Dashboard summary
  app.get('/api/dashboard', (_req: Request, res: Response) => {
    try {
      const deletedRows = db
        .prepare("SELECT * FROM files WHERE status = 'deleted' ORDER BY datetime(deleted_at) DESC")
        .all() as ManagedFile[];

      const activeStats = db
        .prepare("SELECT COUNT(*) as c, COALESCE(SUM(size_bytes), 0) as bytes FROM files WHERE status = 'active'")
        .get() as { c: number; bytes: number };

      const recoveredStats = db
        .prepare('SELECT COUNT(*) as c FROM recovery_history')
        .get() as { c: number };

      const binStats = db
        .prepare("SELECT COUNT(*) as c, COALESCE(SUM(size_bytes), 0) as bytes FROM files WHERE status = 'deleted'")
        .get() as { c: number; bytes: number };

      const catRows = db
        .prepare(
          "SELECT category, COUNT(*) as count, COALESCE(SUM(size_bytes), 0) as bytes FROM files WHERE status = 'deleted' GROUP BY category",
        )
        .all() as CategoryStat[];

      const quotaMb = Math.max(10, Number(getSetting('storage_quota_mb', '500')) || 500);
      const warnPct = Math.min(99, Math.max(10, Number(getSetting('auto_warn_percent', '80')) || 80));
      const totalDeletedAllTime = Math.max(
        binStats.c,
        Number(getSetting('total_deleted_all_time', String(binStats.c))) || 0,
      );

      res.json({
        totalDeletedAllTime,
        recoverableCount: binStats.c,
        activeCount: activeStats.c,
        recoveredCount: recoveredStats.c,
        recycleBinBytes: binStats.bytes,
        activeBytes: activeStats.bytes,
        quotaBytes: quotaMb * 1024 * 1024,
        autoWarnPercent: warnPct,
        recentDeleted: deletedRows.slice(0, 6).map(enrichFileRow),
        categoryBreakdown: catRows,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load dashboard' });
    }
  });

  // Folders CRUD
  app.get('/api/folders', (_req: Request, res: Response) => {
    try {
      const folders = db.prepare('SELECT * FROM folders ORDER BY is_default DESC, name ASC').all() as FolderItem[];
      const enriched = folders.map((f) => {
        const stats = db
          .prepare(
            "SELECT COUNT(*) as c, COALESCE(SUM(size_bytes), 0) as bytes FROM files WHERE status = 'active' AND current_folder = ?",
          )
          .get(f.name) as { c: number; bytes: number };
        return {
          ...f,
          activeCount: stats.c,
          activeBytes: stats.bytes,
          existsOnDisk: fs.existsSync(path.join(ACTIVE_DIR, f.name)),
        };
      });
      res.json(enriched);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list folders' });
    }
  });

  app.post('/api/folders', (req: Request, res: Response) => {
    try {
      const clean = sanitizeFolderName(String(req.body?.name || ''));
      if (!clean || clean.toLowerCase() === 'recycle bin') {
        res.status(400).json({ error: 'Please provide a valid folder name.' });
        return;
      }
      const existing = db.prepare('SELECT id FROM folders WHERE LOWER(name) = LOWER(?)').get(clean);
      if (existing) {
        res.status(409).json({ error: `Folder "${clean}" already exists.` });
        return;
      }
      fs.mkdirSync(path.join(ACTIVE_DIR, clean), { recursive: true });
      const now = new Date().toISOString();
      const result = db
        .prepare('INSERT INTO folders (name, is_default, created_at) VALUES (?, 0, ?)')
        .run(clean, now);

      res.status(201).json({
        id: result.lastInsertRowid,
        name: clean,
        is_default: 0,
        created_at: now,
        activeCount: 0,
        activeBytes: 0,
        existsOnDisk: true,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create folder' });
    }
  });

  app.delete('/api/folders/:name', (req: Request, res: Response) => {
    try {
      const folderName = sanitizeFolderName(decodeURIComponent(req.params.name));
      if (!folderName) {
        res.status(400).json({ error: 'Invalid folder name.' });
        return;
      }
      const activeCount = (
        db
          .prepare("SELECT COUNT(*) as c FROM files WHERE status = 'active' AND current_folder = ?")
          .get(folderName) as { c: number }
      ).c;
      if (activeCount > 0) {
        res.status(409).json({
          error: `Folder "${folderName}" contains ${activeCount} active file(s). Delete or move them before removing the folder.`,
        });
        return;
      }
      db.prepare('DELETE FROM folders WHERE name = ?').run(folderName);
      const folderDiskPath = path.join(ACTIVE_DIR, folderName);
      if (fs.existsSync(folderDiskPath)) {
        fs.rmSync(folderDiskPath, { recursive: true, force: true });
      }
      res.json({ deleted: folderName });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to remove folder' });
    }
  });

  // List files
  app.get('/api/files', (req: Request, res: Response) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const folder = typeof req.query.folder === 'string' ? req.query.folder : '';
      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'date_desc';

      const conditions: string[] = [];
      const params: Array<string | number> = [];

      if (status === 'active' || status === 'deleted') {
        conditions.push('status = ?');
        params.push(status);
      }
      if (folder && folder !== 'all') {
        conditions.push('current_folder = ?');
        params.push(folder);
      }
      if (category && category !== 'all') {
        conditions.push('category = ?');
        params.push(category);
      }
      if (search) {
        conditions.push('(LOWER(name) LIKE ? OR LOWER(original_folder) LIKE ? OR LOWER(extension) LIKE ?)');
        const q = `%${search}%`;
        params.push(q, q, q);
      }

      let orderBy = 'datetime(COALESCE(deleted_at, created_at)) DESC';
      if (sort === 'date_asc') orderBy = 'datetime(COALESCE(deleted_at, created_at)) ASC';
      else if (sort === 'name_asc') orderBy = 'LOWER(name) ASC';
      else if (sort === 'size_desc') orderBy = 'size_bytes DESC';

      const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = db.prepare(`SELECT * FROM files ${where} ORDER BY ${orderBy}`).all(...params) as ManagedFile[];
      res.json(rows.map(enrichFileRow));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load files' });
    }
  });

  // Upload files
  app.post('/api/files/upload', upload.array('files', 20), (req: Request, res: Response) => {
    const uploaded = (req.files as Express.Multer.File[]) || [];
    try {
      if (uploaded.length === 0) {
        res.status(400).json({ error: 'No files were selected for upload.' });
        return;
      }

      const requestedFolder = sanitizeFolderName(String(req.body?.folder || getSetting('default_upload_folder', 'Documents')));
      const targetFolder = requestedFolder || 'Documents';

      // Ensure target folder exists in DB and disk
      const existingFolder = db.prepare('SELECT name FROM folders WHERE name = ?').get(targetFolder);
      if (!existingFolder) {
        db.prepare('INSERT INTO folders (name, is_default, created_at) VALUES (?, 0, ?)').run(
          targetFolder,
          new Date().toISOString(),
        );
      }
      const folderDiskDir = path.join(ACTIVE_DIR, targetFolder);
      fs.mkdirSync(folderDiskDir, { recursive: true });

      const created: ManagedFile[] = [];
      const now = new Date().toISOString();

      for (const file of uploaded) {
        const cleanOriginal = path.basename(file.originalname) || 'unnamed_file';
        const ext = path.extname(cleanOriginal).toLowerCase();
        const mimeType = inferMimeType(cleanOriginal, file.mimetype);
        const category = classifyFile(cleanOriginal, mimeType);
        const storedName = `${crypto.randomUUID().slice(0, 8)}_${sanitizeFilename(cleanOriginal)}`;
        const diskRelPath = path.join('active', targetFolder, storedName);
        const destAbs = resolveStoragePath(diskRelPath);

        fs.renameSync(file.path, destAbs);

        const info = db
          .prepare(
            `INSERT INTO files (
              name, stored_name, mime_type, extension, category, size_bytes,
              original_folder, current_folder, disk_path, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
          )
          .run(
            cleanOriginal,
            storedName,
            mimeType,
            ext || '.bin',
            category,
            file.size,
            targetFolder,
            targetFolder,
            diskRelPath,
            now,
          );

        const row = db.prepare('SELECT * FROM files WHERE id = ?').get(info.lastInsertRowid) as ManagedFile;
        created.push(enrichFileRow(row));
      }

      res.status(201).json({ uploaded: created, count: created.length });
    } catch (err) {
      // Clean up any temp files left behind
      for (const f of uploaded) {
        if (fs.existsSync(f.path)) {
          try {
            fs.unlinkSync(f.path);
          } catch {
            // ignore cleanup error
          }
        }
      }
      res.status(500).json({ error: err instanceof Error ? err.message : 'Upload failed' });
    }
  });

  // Move files to Recycle Bin
  app.post('/api/files/delete', (req: Request, res: Response) => {
    try {
      const ids: number[] = Array.isArray(req.body?.ids)
        ? req.body.ids.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];

      if (ids.length === 0) {
        res.status(400).json({ error: 'No valid file IDs provided.' });
        return;
      }

      const moved: ManagedFile[] = [];
      const missing: number[] = [];
      const now = new Date().toISOString();

      for (const id of ids) {
        const row = db.prepare('SELECT * FROM files WHERE id = ?').get(id) as ManagedFile | undefined;
        if (!row || row.status !== 'active') continue;

        const srcAbs = resolveStoragePath(row.disk_path);
        const newRelPath = path.join('recycle_bin', row.stored_name);
        const destAbs = resolveStoragePath(newRelPath);

        if (fs.existsSync(srcAbs)) {
          fs.mkdirSync(path.dirname(destAbs), { recursive: true });
          fs.renameSync(srcAbs, destAbs);
        } else {
          missing.push(id);
        }

        db.prepare(
          `UPDATE files
           SET status = 'deleted', current_folder = 'Recycle Bin', disk_path = ?, deleted_at = ?
           WHERE id = ?`,
        ).run(newRelPath, now, id);

        const updated = db.prepare('SELECT * FROM files WHERE id = ?').get(id) as ManagedFile;
        moved.push(enrichFileRow(updated));
      }

      const prevTotal = Number(getSetting('total_deleted_all_time', '0')) || 0;
      setSetting('total_deleted_all_time', String(prevTotal + moved.length));

      res.json({
        moved,
        missingOnDisk: missing,
        message:
          moved.length === 1
            ? `Moved "${moved[0].name}" to the Recycle Bin.`
            : `Moved ${moved.length} file(s) to the Recycle Bin.`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to move files to Recycle Bin' });
    }
  });

  // Restore files from Recycle Bin
  app.post('/api/files/restore', (req: Request, res: Response) => {
    try {
      const ids: number[] = Array.isArray(req.body?.ids)
        ? req.body.ids.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      const requestedTarget = req.body?.targetFolder
        ? sanitizeFolderName(String(req.body.targetFolder))
        : '';

      if (ids.length === 0) {
        res.status(400).json({ error: 'No valid file IDs provided for recovery.' });
        return;
      }

      const filesToRestore = ids
        .map((id) => db.prepare('SELECT * FROM files WHERE id = ? AND status = ?').get(id, 'deleted') as ManagedFile | undefined)
        .filter((f): f is ManagedFile => Boolean(f));

      if (filesToRestore.length === 0) {
        res.status(404).json({ error: 'No deleted files matching those IDs were found in the Recycle Bin.' });
        return;
      }

      // Check if any file needs a fallback destination because original_folder no longer exists
      if (!requestedTarget) {
        const missingFolderFiles = filesToRestore.filter((f) => {
          const folderRow = db.prepare('SELECT name FROM folders WHERE name = ?').get(f.original_folder);
          const folderDiskExists = fs.existsSync(path.join(ACTIVE_DIR, f.original_folder));
          return !folderRow || !folderDiskExists;
        });

        if (missingFolderFiles.length > 0) {
          const missingFolders = Array.from(new Set(missingFolderFiles.map((f) => f.original_folder)));
          res.status(200).json({
            restored: [],
            needsDestination: {
              fileIds: filesToRestore.map((f) => f.id),
              missingFolders,
              files: missingFolderFiles.map(enrichFileRow),
            },
            message: `Original folder (${missingFolders.join(', ')}) is unavailable. Choose a new destination folder to complete recovery.`,
          });
          return;
        }
      }

      const now = new Date().toISOString();
      const restored: ManagedFile[] = [];
      const missingOnDisk: number[] = [];

      // If custom targetFolder was provided, ensure it exists in DB + disk
      if (requestedTarget) {
        const existsFolder = db.prepare('SELECT name FROM folders WHERE name = ?').get(requestedTarget);
        if (!existsFolder) {
          db.prepare('INSERT INTO folders (name, is_default, created_at) VALUES (?, 0, ?)').run(
            requestedTarget,
            now,
          );
        }
        fs.mkdirSync(path.join(ACTIVE_DIR, requestedTarget), { recursive: true });
      }

      for (const file of filesToRestore) {
        const destFolder = requestedTarget || file.original_folder;
        const usedFallback = destFolder !== file.original_folder ? 1 : 0;

        const srcAbs = resolveStoragePath(file.disk_path);
        if (!fs.existsSync(srcAbs)) {
          missingOnDisk.push(file.id);
          continue;
        }

        const newRelPath = path.join('active', destFolder, file.stored_name);
        const destAbs = resolveStoragePath(newRelPath);
        fs.mkdirSync(path.dirname(destAbs), { recursive: true });
        fs.renameSync(srcAbs, destAbs);

        db.prepare(
          `UPDATE files
           SET status = 'active', current_folder = ?, disk_path = ?, restored_at = ?, restored_folder = ?
           WHERE id = ?`,
        ).run(destFolder, newRelPath, now, destFolder, file.id);

        db.prepare(
          `INSERT INTO recovery_history (
            file_id, file_name, category, size_bytes, original_folder, restored_folder, used_fallback, recovered_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          file.id,
          file.name,
          file.category,
          file.size_bytes,
          file.original_folder,
          destFolder,
          usedFallback,
          now,
        );

        const updated = db.prepare('SELECT * FROM files WHERE id = ?').get(file.id) as ManagedFile;
        restored.push(enrichFileRow(updated));
      }

      if (restored.length === 0 && missingOnDisk.length > 0) {
        res.status(404).json({
          error: 'The selected file(s) could not be restored because their underlying storage binary is missing from disk.',
          missingOnDisk,
        });
        return;
      }

      res.json({
        restored,
        missingOnDisk,
        message:
          restored.length === 1
            ? `Successfully restored "${restored[0].name}" to ${restored[0].current_folder}.`
            : `Successfully restored ${restored.length} file(s).`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'File recovery failed' });
    }
  });

  // Permanently delete selected files
  app.post('/api/files/permanent-delete', (req: Request, res: Response) => {
    try {
      const ids: number[] = Array.isArray(req.body?.ids)
        ? req.body.ids.map((n: unknown) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];

      if (ids.length === 0) {
        res.status(400).json({ error: 'No valid file IDs provided.' });
        return;
      }

      let deletedCount = 0;
      for (const id of ids) {
        const row = db.prepare('SELECT * FROM files WHERE id = ?').get(id) as ManagedFile | undefined;
        if (!row) continue;

        const absPath = resolveStoragePath(row.disk_path);
        if (fs.existsSync(absPath)) {
          fs.unlinkSync(absPath);
        }
        db.prepare('DELETE FROM files WHERE id = ?').run(id);
        deletedCount += 1;
      }

      res.json({
        deletedCount,
        message:
          deletedCount === 1
            ? 'Permanently deleted 1 file from disk and database.'
            : `Permanently deleted ${deletedCount} files from disk and database.`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Permanent deletion failed' });
    }
  });

  // Empty Recycle Bin
  app.post('/api/recycle-bin/empty', (_req: Request, res: Response) => {
    try {
      const deletedRows = db.prepare("SELECT * FROM files WHERE status = 'deleted'").all() as ManagedFile[];
      let removed = 0;
      for (const row of deletedRows) {
        const absPath = resolveStoragePath(row.disk_path);
        if (fs.existsSync(absPath)) {
          fs.unlinkSync(absPath);
        }
        removed += 1;
      }
      db.prepare("DELETE FROM files WHERE status = 'deleted'").run();

      res.json({
        removed,
        message:
          removed === 0
            ? 'Recycle Bin is already empty.'
            : `Emptied Recycle Bin (${removed} file${removed === 1 ? '' : 's'} permanently erased).`,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to empty Recycle Bin' });
    }
  });

  // Stream / Preview / Download file content
  app.get('/api/files/:id/content', (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const row = db.prepare('SELECT * FROM files WHERE id = ?').get(id) as ManagedFile | undefined;
      if (!row) {
        res.status(404).json({ error: 'File record not found.' });
        return;
      }

      const absPath = resolveStoragePath(row.disk_path);
      if (!fs.existsSync(absPath)) {
        res.status(404).json({ error: `Physical file "${row.name}" is missing from local storage.` });
        return;
      }

      const isDownload = req.query.download === '1';
      res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${encodeURIComponent(row.name)}"`,
      );
      res.sendFile(absPath);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to read file content' });
    }
  });

  // Recovered files history
  app.get('/api/recovered', (_req: Request, res: Response) => {
    try {
      const rows = db
        .prepare('SELECT * FROM recovery_history ORDER BY datetime(recovered_at) DESC')
        .all() as Array<{
          id: number;
          file_id: number;
          file_name: string;
          category: FileCategory;
          size_bytes: number;
          original_folder: string;
          restored_folder: string;
          used_fallback: number;
          recovered_at: string;
        }>;

      const result: RecoveryRecord[] = rows.map((r) => {
        const fileRow = db.prepare('SELECT status, disk_path FROM files WHERE id = ?').get(r.file_id) as
          | { status: 'active' | 'deleted'; disk_path: string }
          | undefined;
        const exists = Boolean(fileRow && fs.existsSync(resolveStoragePath(fileRow.disk_path)));
        return {
          ...r,
          fileExists: exists,
          currentStatus: fileRow ? fileRow.status : null,
        };
      });

      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load recovery history' });
    }
  });

  // Settings
  app.get('/api/settings', (_req: Request, res: Response) => {
    try {
      const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
      const obj: Record<string, string> = {};
      for (const r of rows) obj[r.key] = r.value;
      res.json(obj);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to read settings' });
    }
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    try {
      const allowed = ['storage_quota_mb', 'auto_warn_percent', 'default_upload_folder', 'retention_days'];
      for (const key of allowed) {
        if (req.body?.[key] !== undefined) {
          setSetting(key, String(req.body[key]));
        }
      }
      const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
      const obj: Record<string, string> = {};
      for (const r of rows) obj[r.key] = r.value;
      res.json(obj);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save settings' });
    }
  });

  app.post('/api/settings/reset-demo', (_req: Request, res: Response) => {
    try {
      setSetting('initial_seed_complete', '0');
      seedInitialFilesIfFirstRun();
      res.json({ ok: true, message: 'Sample recovery files added cleanly.' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to seed sample files' });
    }
  });

  // Expose standalone Python/Flask source code files for inspection in Settings
  app.get('/api/python-project', (_req: Request, res: Response) => {
    try {
      const collected: Array<{ path: string; content: string }> = [];
      function walk(dir: string) {
        if (!fs.existsSync(dir)) return;
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.name === '__pycache__' || entry.name.endsWith('.pyc') || entry.name === 'data' || entry.name === 'storage') {
            continue;
          }
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else {
            const rel = path.relative(PYTHON_APP_DIR, full).replace(/\\/g, '/');
            collected.push({
              path: rel,
              content: fs.readFileSync(full, 'utf8'),
            });
          }
        }
      }
      walk(PYTHON_APP_DIR);
      collected.sort((a, b) => a.path.localeCompare(b.path));
      res.json({ files: collected });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to read Python project files' });
    }
  });

  function collectExportVaultStats(): ExportVaultStats {
    const activeStats = db
      .prepare("SELECT COUNT(*) as c, COALESCE(SUM(size_bytes), 0) as bytes FROM files WHERE status = 'active'")
      .get() as { c: number; bytes: number };
    const binStats = db
      .prepare("SELECT COUNT(*) as c, COALESCE(SUM(size_bytes), 0) as bytes FROM files WHERE status = 'deleted'")
      .get() as { c: number; bytes: number };
    const recoveredStats = db.prepare('SELECT COUNT(*) as c FROM recovery_history').get() as { c: number };
    const folders = db.prepare('SELECT name FROM folders ORDER BY is_default DESC, name ASC').all() as Array<{
      name: string;
    }>;
    const quotaMb = Math.max(10, Number(getSetting('storage_quota_mb', '500')) || 500);
    const totalDeletedAllTime = Math.max(
      binStats.c,
      Number(getSetting('total_deleted_all_time', String(binStats.c))) || 0,
    );

    return {
      activeCount: activeStats.c,
      recoverableCount: binStats.c,
      recoveredCount: recoveredStats.c,
      totalDeletedAllTime,
      activeBytes: activeStats.bytes,
      recycleBinBytes: binStats.bytes,
      quotaMb,
      folderCount: folders.length,
      folderNames: folders.map((f) => f.name),
      generatedAtIso: new Date().toISOString(),
    };
  }

  // Export 6-slide PowerPoint presentation (.pptx)
  app.get('/api/export/presentation', async (_req: Request, res: Response) => {
    try {
      const stats = collectExportVaultStats();
      const buffer = await buildPresentationBuffer(stats);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="Recycle_Rescue_Presentation.pptx"');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate PowerPoint presentation',
      });
    }
  });

  // Export 4-page PDF report or editable Word DOCX report
  app.get('/api/export/report', async (req: Request, res: Response) => {
    try {
      const format = String(req.query.format || 'pdf').toLowerCase();
      const stats = collectExportVaultStats();

      if (format === 'docx') {
        const buffer = await buildDocxReportBuffer(stats);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        );
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="Recycle_Rescue_Project_Report.docx"',
        );
        res.send(buffer);
        return;
      }

      const buffer = await buildPdfReportBuffer(stats);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="Recycle_Rescue_Project_Report.pdf"',
      );
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate project report',
      });
    }
  });

  // Vite middleware in dev / static build in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Recycle Rescue server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
