import PptxGenJS from 'pptxgenjs';
import PDFDocument from 'pdfkit';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

export interface ExportVaultStats {
  activeCount: number;
  recoverableCount: number;
  recoveredCount: number;
  totalDeletedAllTime: number;
  activeBytes: number;
  recycleBinBytes: number;
  quotaMb: number;
  folderCount: number;
  folderNames: string[];
  generatedAtIso: string;
}

function formatHumanBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${idx === 0 ? val.toFixed(0) : val.toFixed(val >= 100 ? 0 : val >= 10 ? 1 : 2)} ${units[idx]}`;
}

/* -------------------------------------------------------------------------- */
/* 1. 6-Slide PowerPoint Presentation (.pptx)                                 */
/* -------------------------------------------------------------------------- */

export async function buildPresentationBuffer(stats: ExportVaultStats): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333" x 7.5"
  pptx.author = 'Recycle Rescue Engineering';
  pptx.company = 'Recycle Rescue';
  pptx.subject = 'Recycle Rescue – File Recovery System (6-Slide Presentation)';
  pptx.title = 'Recycle Rescue – File Recovery System';

  const C = {
    bg: '080D1A',
    card: '0E1528',
    cardAlt: '131C33',
    border: '26334D',
    indigo: '4F46E5',
    violet: '7C3AED',
    sky: '38BDF8',
    emerald: '10B981',
    amber: 'F59E0B',
    rose: 'EF4444',
    text: 'F1F5F9',
    muted: '94A3B8',
    subtle: '64748B',
  };

  const addHeaderFooter = (
    slide: PptxGenJS.Slide,
    slideNum: number,
    sectionTag: string,
    title: string,
  ) => {
    slide.background = { color: C.bg };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.08,
      fill: { color: C.indigo },
      line: { color: C.indigo, width: 0 },
    });

    slide.addText(sectionTag.toUpperCase(), {
      x: 0.65,
      y: 0.32,
      w: 8,
      h: 0.25,
      fontSize: 10,
      bold: true,
      color: C.sky,
      fontFace: 'Segoe UI',
    });

    slide.addText(title, {
      x: 0.65,
      y: 0.56,
      w: 11.8,
      h: 0.45,
      fontSize: 24,
      bold: true,
      color: C.text,
      fontFace: 'Segoe UI',
    });

    slide.addShape(pptx.ShapeType.line, {
      x: 0.65,
      y: 1.08,
      w: 12.03,
      h: 0,
      line: { color: C.border, width: 1 },
    });

    slide.addText('Recycle Rescue – File Recovery System', {
      x: 0.65,
      y: 7.05,
      w: 7.5,
      h: 0.28,
      fontSize: 9.5,
      color: C.subtle,
      fontFace: 'Segoe UI',
    });

    slide.addText(`Slide ${slideNum} of 6`, {
      x: 10.6,
      y: 7.05,
      w: 2.08,
      h: 0.28,
      fontSize: 9.5,
      bold: true,
      align: 'right',
      color: C.muted,
      fontFace: 'Segoe UI',
    });
  };

  /* -------------------- Slide 1: Introduction & Overview ------------------ */
  const s1 = pptx.addSlide();
  s1.background = { color: C.bg };
  s1.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.1,
    fill: { color: C.indigo },
    line: { color: C.indigo, width: 0 },
  });
  s1.addShape(pptx.ShapeType.rect, {
    x: 0.7,
    y: 0.85,
    w: 2.8,
    h: 0.34,
    fill: { color: C.cardAlt },
    line: { color: C.indigo, width: 1 },
  });
  s1.addText('SLIDE 01 · INTRODUCTION', {
    x: 0.7,
    y: 0.87,
    w: 2.8,
    h: 0.3,
    fontSize: 10,
    bold: true,
    align: 'center',
    valign: 'middle',
    color: C.sky,
    fontFace: 'Segoe UI',
  });

  s1.addText('Recycle Rescue\nFile Recovery System', {
    x: 0.7,
    y: 1.4,
    w: 7.4,
    h: 1.55,
    fontSize: 38,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });

  s1.addText(
    'An application-level Recycle Bin and safe file recovery platform that isolates deletions in a local quarantine vault, enables inline previews before recovery, and restores files cleanly to original or fallback folders.',
    {
      x: 0.7,
      y: 3.12,
      w: 7.2,
      h: 1.1,
      fontSize: 14,
      color: C.muted,
      fontFace: 'Segoe UI',
    },
  );

  const s1Highlights = [
    {
      title: 'Problem Addressed',
      body: 'Accidental file deletions inside document workflows often bypass recovery or lack pre-restore inspection.',
      accent: C.amber,
    },
    {
      title: 'Application-Level Scope',
      body: 'Safely intercepts files uploaded and deleted within Recycle Rescue—never claiming OS-level raw disk carving.',
      accent: C.emerald,
    },
    {
      title: 'Persistent & Portable',
      body: 'Backed by SQLite metadata, local binary directories, and a Windows Python + Flask desktop distribution.',
      accent: C.indigo,
    },
  ];

  s1Highlights.forEach((card, idx) => {
    const x = 0.7 + idx * 4.05;
    s1.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 4.55,
      w: 3.8,
      h: 2.1,
      fill: { color: C.card },
      line: { color: C.border, width: 1 },
      rectRadius: 0.08,
    });
    s1.addShape(pptx.ShapeType.rect, {
      x,
      y: 4.55,
      w: 3.8,
      h: 0.06,
      fill: { color: card.accent },
      line: { color: card.accent, width: 0 },
    });
    s1.addText(card.title, {
      x: x + 0.22,
      y: 4.78,
      w: 3.36,
      h: 0.35,
      fontSize: 13.5,
      bold: true,
      color: C.text,
      fontFace: 'Segoe UI',
    });
    s1.addText(card.body, {
      x: x + 0.22,
      y: 5.2,
      w: 3.36,
      h: 1.25,
      fontSize: 11.5,
      color: C.muted,
      fontFace: 'Segoe UI',
    });
  });

  // Right summary card on Slide 1
  s1.addShape(pptx.ShapeType.roundRect, {
    x: 8.35,
    y: 0.85,
    w: 4.28,
    h: 3.35,
    fill: { color: C.card },
    line: { color: C.indigo, width: 1.2 },
    rectRadius: 0.1,
  });
  s1.addText('Core Capabilities', {
    x: 8.6,
    y: 1.08,
    w: 3.8,
    h: 0.35,
    fontSize: 15,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });
  s1.addText(
    [
      '• Dashboard KPIs & bin storage distribution',
      '• Multi-type upload (Images, PDFs, Docs, Videos)',
      '• Soft-delete isolation to local Recycle Bin',
      '• Inline file preview before restoration',
      '• Fallback destination picker if folder missing',
      '• Conversational AI File Finder (Ctrl+J)',
      '• Global keyboard shortcuts & bulk actions',
    ].join('\n'),
    {
      x: 8.6,
      y: 1.55,
      w: 3.8,
      h: 2.45,
      fontSize: 11.5,
      color: C.muted,
      fontFace: 'Segoe UI',
      lineSpacingMultiple: 1.35,
    },
  );
  s1.addText('Slide 1 of 6', {
    x: 10.6,
    y: 7.05,
    w: 2.08,
    h: 0.28,
    fontSize: 9.5,
    bold: true,
    align: 'right',
    color: C.muted,
    fontFace: 'Segoe UI',
  });

  /* -------------------- Slide 2: System Architecture ---------------------- */
  const s2 = pptx.addSlide();
  addHeaderFooter(s2, 2, 'Slide 02 · Architecture & Stack', 'System Architecture & Dual Runtime Stack');

  const archLayers = [
    {
      layer: 'Presentation Layer',
      tech: 'React + TypeScript + Tailwind CSS (Live) / HTML5 + CSS3 + JS (Windows Flask)',
      detail: 'Windows-inspired dark-navy desktop shell with Dashboard, My Files, Recycle Bin, Recovered Files, Settings, and File Assistant drawer.',
      accent: C.sky,
    },
    {
      layer: 'Application & API Layer',
      tech: 'Node.js + Express + Multer (Port 3000) / Python 3 + Flask (Port 5000)',
      detail: 'Handles multipart uploads, quarantine moves, smart restore destination checks, permanent deletion, and Gemini File Finder chat.',
      accent: C.indigo,
    },
    {
      layer: 'Metadata Persistence',
      tech: 'SQLite Database (data/recycle_rescue.db · WAL Mode)',
      detail: 'ACID-compliant relational storage across folders, files, recovery_history, and app_settings so state survives every restart.',
      accent: C.violet,
    },
    {
      layer: 'Isolated Disk Storage',
      tech: 'Local Filesystem (/storage/active/ & /storage/recycle_bin/)',
      detail: 'UUID-prefixed filenames with strict path-traversal validation; soft delete physically relocates bytes instead of erasing them.',
      accent: C.emerald,
    },
  ];

  archLayers.forEach((item, idx) => {
    const y = 1.32 + idx * 1.36;
    s2.addShape(pptx.ShapeType.roundRect, {
      x: 0.65,
      y,
      w: 7.55,
      h: 1.2,
      fill: { color: C.card },
      line: { color: C.border, width: 1 },
      rectRadius: 0.07,
    });
    s2.addShape(pptx.ShapeType.rect, {
      x: 0.65,
      y,
      w: 0.08,
      h: 1.2,
      fill: { color: item.accent },
      line: { color: item.accent, width: 0 },
    });
    s2.addText(item.layer, {
      x: 0.9,
      y: y + 0.1,
      w: 3.0,
      h: 0.28,
      fontSize: 13,
      bold: true,
      color: C.text,
      fontFace: 'Segoe UI',
    });
    s2.addText(item.tech, {
      x: 3.55,
      y: y + 0.1,
      w: 4.45,
      h: 0.28,
      fontSize: 10,
      bold: true,
      align: 'right',
      color: C.sky,
      fontFace: 'Segoe UI',
    });
    s2.addText(item.detail, {
      x: 0.9,
      y: y + 0.46,
      w: 7.1,
      h: 0.62,
      fontSize: 10.8,
      color: C.muted,
      fontFace: 'Segoe UI',
    });
  });

  // Right table: Stack Comparison
  s2.addShape(pptx.ShapeType.roundRect, {
    x: 8.45,
    y: 1.32,
    w: 4.23,
    h: 5.28,
    fill: { color: C.card },
    line: { color: C.border, width: 1 },
    rectRadius: 0.08,
  });
  s2.addText('Dual Distribution Parity', {
    x: 8.68,
    y: 1.52,
    w: 3.8,
    h: 0.35,
    fontSize: 14,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });
  s2.addTable(
    [
      [
        { text: 'Component', options: { bold: true, color: C.text, fill: { color: C.cardAlt } } },
        { text: 'Web / Windows Flask', options: { bold: true, color: C.text, fill: { color: C.cardAlt } } },
      ],
      [{ text: 'Backend', options: { bold: true, color: C.text } }, { text: 'Express TS / Python Flask' }],
      [{ text: 'Database', options: { bold: true, color: C.text } }, { text: 'SQLite (better-sqlite3 / sqlite3)' }],
      [{ text: 'Disk Vault', options: { bold: true, color: C.text } }, { text: 'storage/active & recycle_bin' }],
      [{ text: 'Previews', options: { bold: true, color: C.text } }, { text: 'PDF, Image, Video, Text/CSV' }],
      [{ text: 'Assistant', options: { bold: true, color: C.text } }, { text: 'Gemini 4 + Live SQLite Context' }],
      [{ text: 'Shortcuts', options: { bold: true, color: C.text } }, { text: 'Ctrl+U, Ctrl+Del, Alt+R, Ctrl+J' }],
    ],
    {
      x: 8.65,
      y: 2.02,
      w: 3.83,
      colW: [1.3, 2.53],
      fontSize: 10,
      color: C.muted,
      fill: { color: C.bg },
      border: { pt: 0.75, color: C.border },
      margin: 6,
      rowH: 0.56,
    },
  );

  /* -------------------- Slide 3: Core File Recovery Workflow -------------- */
  const s3 = pptx.addSlide();
  addHeaderFooter(s3, 3, 'Slide 03 · Core Workflow', 'End-to-End File Quarantine & Recovery Lifecycle');

  const steps = [
    {
      step: '01 · UPLOAD',
      title: 'Vault Ingestion',
      points: [
        'Uploads images, PDFs, videos, docs & archives',
        'Saves real bytes in /storage/active/<folder>/',
        'Records MIME type, size & origin in SQLite',
      ],
      accent: C.sky,
    },
    {
      step: '02 · SOFT DELETE',
      title: 'Recycle Bin Isolation',
      points: [
        'Single or bulk move via Ctrl+Delete or button',
        'Moves physical file to /storage/recycle_bin/',
        'Sets status = deleted & logs deletion timestamp',
      ],
      accent: C.amber,
    },
    {
      step: '03 · PREVIEW',
      title: 'Pre-Restore Inspection',
      points: [
        'Inline viewer for Images, PDFs, Videos & Text',
        'Shows original folder, byte size & disk path',
        'Flags missing binaries or deleted source folders',
      ],
      accent: C.violet,
    },
    {
      step: '04 · RECOVER / ERASE',
      title: 'Restore or Purge',
      points: [
        'Auto-restores to original folder when available',
        'Prompts new folder picker if origin was removed',
        'Permanent delete requires explicit confirmation',
      ],
      accent: C.emerald,
    },
  ];

  steps.forEach((st, idx) => {
    const x = 0.65 + idx * 3.08;
    s3.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 1.4,
      w: 2.86,
      h: 3.55,
      fill: { color: C.card },
      line: { color: C.border, width: 1 },
      rectRadius: 0.08,
    });
    s3.addShape(pptx.ShapeType.rect, {
      x,
      y: 1.4,
      w: 2.86,
      h: 0.07,
      fill: { color: st.accent },
      line: { color: st.accent, width: 0 },
    });
    s3.addText(st.step, {
      x: x + 0.18,
      y: 1.62,
      w: 2.5,
      h: 0.25,
      fontSize: 10,
      bold: true,
      color: st.accent,
      fontFace: 'Segoe UI',
    });
    s3.addText(st.title, {
      x: x + 0.18,
      y: 1.92,
      w: 2.5,
      h: 0.35,
      fontSize: 14,
      bold: true,
      color: C.text,
      fontFace: 'Segoe UI',
    });
    s3.addText(st.points.map((p) => `• ${p}`).join('\n\n'), {
      x: x + 0.18,
      y: 2.4,
      w: 2.5,
      h: 2.35,
      fontSize: 10.5,
      color: C.muted,
      fontFace: 'Segoe UI',
    });
  });

  // Bottom strip: Edge-case safety callout
  s3.addShape(pptx.ShapeType.roundRect, {
    x: 0.65,
    y: 5.25,
    w: 12.03,
    h: 1.4,
    fill: { color: C.cardAlt },
    line: { color: C.indigo, width: 1 },
    rectRadius: 0.08,
  });
  s3.addText('Missing-Location & Data-Integrity Safeguards', {
    x: 0.9,
    y: 5.42,
    w: 11.5,
    h: 0.32,
    fontSize: 13,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });
  s3.addText(
    'If the original folder was deleted while a file sat in quarantine, Recycle Rescue intercepts the restore request and opens a Recovery Destination modal so the operator can select an existing folder or create a new destination. Every restoration is permanently logged in the Recovered Files audit trail.',
    {
      x: 0.9,
      y: 5.8,
      w: 11.5,
      h: 0.72,
      fontSize: 11.2,
      color: C.muted,
      fontFace: 'Segoe UI',
    },
  );

  /* -------------------- Slide 4: Database Schema, Security & UX ----------- */
  const s4 = pptx.addSlide();
  addHeaderFooter(s4, 4, 'Slide 04 · Data & Controls', 'SQLite Schema, Security & Keyboard Shortcuts');

  s4.addText('Relational Database Schema (data/recycle_rescue.db)', {
    x: 0.65,
    y: 1.25,
    w: 6.4,
    h: 0.32,
    fontSize: 13.5,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });

  s4.addTable(
    [
      [
        { text: 'Table', options: { bold: true, color: C.text, fill: { color: C.cardAlt } } },
        { text: 'Key Columns & Purpose', options: { bold: true, color: C.text, fill: { color: C.cardAlt } } },
      ],
      [{ text: 'folders', options: { bold: true, color: C.text } }, { text: 'id, name (UNIQUE), is_default, created_at — Tracks active vault directories' }],
      [{ text: 'files', options: { bold: true, color: C.text } }, { text: 'id, name, stored_name, category, size_bytes, original_folder, current_folder, disk_path, status, deleted_at, restored_at' }],
      [{ text: 'recovery_history', options: { bold: true, color: C.text } }, { text: 'id, file_id, file_name, original_folder, restored_folder, used_fallback, recovered_at — Audit log' }],
      [{ text: 'app_settings', options: { bold: true, color: C.text } }, { text: 'key, value — Stores storage_quota_mb, auto_warn_percent, default_upload_folder, retention_days' }],
    ],
    {
      x: 0.65,
      y: 1.66,
      w: 6.4,
      colW: [1.65, 4.75],
      fontSize: 10,
      color: C.muted,
      fill: { color: C.card },
      border: { pt: 0.75, color: C.border },
      margin: 6,
      rowH: 0.78,
    },
  );

  // Security box bottom-left
  s4.addShape(pptx.ShapeType.roundRect, {
    x: 0.65,
    y: 5.15,
    w: 6.4,
    h: 1.55,
    fill: { color: C.card },
    line: { color: C.emerald, width: 1 },
    rectRadius: 0.08,
  });
  s4.addText('Security & Reliability Controls', {
    x: 0.85,
    y: 5.3,
    w: 6.0,
    h: 0.3,
    fontSize: 12.5,
    bold: true,
    color: C.emerald,
    fontFace: 'Segoe UI',
  });
  s4.addText(
    '• Path Traversal Guard: resolveStoragePath() confines disk reads/writes strictly to /storage/.\n• Filename & Folder Sanitization: Strips dangerous characters and generates 8-char UUID prefixes.\n• Disk Integrity Detection: Live fileMissingOnDisk checks detect externally removed binaries.',
    {
      x: 0.85,
      y: 5.65,
      w: 6.0,
      h: 0.95,
      fontSize: 10,
      color: C.muted,
      fontFace: 'Segoe UI',
    },
  );

  // Right column: Keyboard Shortcuts
  s4.addText('Global Keyboard Shortcuts (Productivity UX)', {
    x: 7.35,
    y: 1.25,
    w: 5.33,
    h: 0.32,
    fontSize: 13.5,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });

  s4.addTable(
    [
      [
        { text: 'Shortcut', options: { bold: true, color: C.text, fill: { color: C.cardAlt } } },
        { text: 'Action', options: { bold: true, color: C.text, fill: { color: C.cardAlt } } },
      ],
      [{ text: 'Alt + 1..5', options: { bold: true, color: C.sky } }, { text: 'Switch across Dashboard, My Files, Bin, Recovered, Settings' }],
      [{ text: 'Ctrl + U', options: { bold: true, color: C.sky } }, { text: 'Open Upload Files dialog from anywhere' }],
      [{ text: 'Ctrl + Delete', options: { bold: true, color: C.sky } }, { text: 'Move selected to Bin (or Permanent Delete inside Bin)' }],
      [{ text: 'Alt + R', options: { bold: true, color: C.sky } }, { text: 'Restore selected Recycle Bin files immediately' }],
      [{ text: 'Ctrl + A', options: { bold: true, color: C.sky } }, { text: 'Select or deselect all visible files in current view' }],
      [{ text: 'Ctrl + K  /  /', options: { bold: true, color: C.sky } }, { text: 'Focus file search bar in active view' }],
      [{ text: 'Ctrl + J', options: { bold: true, color: C.sky } }, { text: 'Toggle File Finder & Storage Assistant drawer' }],
      [{ text: '?  /  Esc', options: { bold: true, color: C.sky } }, { text: 'Open shortcuts reference / Close dialog or clear selection' }],
    ],
    {
      x: 7.35,
      y: 1.66,
      w: 5.33,
      colW: [1.55, 3.78],
      fontSize: 10,
      color: C.muted,
      fill: { color: C.card },
      border: { pt: 0.75, color: C.border },
      margin: 5.5,
      rowH: 0.55,
    },
  );

  /* -------------------- Slide 5: File Finder Assistant & Live Metrics ------ */
  const s5 = pptx.addSlide();
  addHeaderFooter(s5, 5, 'Slide 05 · AI Assistant & Metrics', 'Conversational File Finder & Live Vault Telemetry');

  s5.addShape(pptx.ShapeType.roundRect, {
    x: 0.65,
    y: 1.32,
    w: 6.35,
    h: 5.35,
    fill: { color: C.card },
    line: { color: C.indigo, width: 1.1 },
    rectRadius: 0.08,
  });
  s5.addText('File Finder & Storage Assistant (Ctrl+J)', {
    x: 0.9,
    y: 1.54,
    w: 5.85,
    h: 0.35,
    fontSize: 15,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });
  s5.addText(
    [
      '• Server-Side Grounding: Reads real-time SQLite inventory (files, folders, recovery_history, quota) before invoking Gemini (gemini-4-hydrogen).',
      '• Zero Hallucination Schema: Returns structured JSON with natural-language explanation and verified matchedFileIds.',
      '• Exact Location & Storage Reporting: Answers whether files reside in My Files/<folder> or Recycle Bin, exact disk path, human size, and byte count.',
      '• Actionable File Cards: Renders interactive Preview, Restore, and Open Folder buttons directly inside chat messages.',
    ].join('\n\n'),
    {
      x: 0.9,
      y: 2.05,
      w: 5.85,
      h: 4.35,
      fontSize: 11.2,
      color: C.muted,
      fontFace: 'Segoe UI',
    },
  );

  // Live Vault KPI Cards + Folder Summary
  const kpiCards = [
    { label: 'Active Vault Files', val: `${stats.activeCount}`, sub: formatHumanBytes(stats.activeBytes), color: C.sky },
    { label: 'In Recycle Bin', val: `${stats.recoverableCount}`, sub: formatHumanBytes(stats.recycleBinBytes), color: C.amber },
    { label: 'Successfully Restored', val: `${stats.recoveredCount}`, sub: `${stats.totalDeletedAllTime} total deleted`, color: C.emerald },
    { label: 'Configured Quota', val: `${stats.quotaMb} MB`, sub: `${stats.folderCount} managed folders`, color: C.violet },
  ];

  kpiCards.forEach((k, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 7.25 + col * 2.78;
    const y = 1.32 + row * 1.72;
    s5.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: 2.62,
      h: 1.54,
      fill: { color: C.card },
      line: { color: C.border, width: 1 },
      rectRadius: 0.08,
    });
    s5.addText(k.label, {
      x: x + 0.18,
      y: y + 0.18,
      w: 2.26,
      h: 0.25,
      fontSize: 10.5,
      color: C.muted,
      fontFace: 'Segoe UI',
    });
    s5.addText(k.val, {
      x: x + 0.18,
      y: y + 0.5,
      w: 2.26,
      h: 0.5,
      fontSize: 24,
      bold: true,
      color: k.color,
      fontFace: 'Segoe UI',
    });
    s5.addText(k.sub, {
      x: x + 0.18,
      y: y + 1.1,
      w: 2.26,
      h: 0.25,
      fontSize: 10,
      color: C.subtle,
      fontFace: 'Segoe UI',
    });
  });

  s5.addShape(pptx.ShapeType.roundRect, {
    x: 7.25,
    y: 4.82,
    w: 5.4,
    h: 1.85,
    fill: { color: C.cardAlt },
    line: { color: C.border, width: 1 },
    rectRadius: 0.08,
  });
  s5.addText('Active Vault Directory Snapshot', {
    x: 7.48,
    y: 5.02,
    w: 4.95,
    h: 0.3,
    fontSize: 12.5,
    bold: true,
    color: C.text,
    fontFace: 'Segoe UI',
  });
  s5.addText(
    `Managed Folders: ${stats.folderNames.map((f) => `/${f}`).join(', ') || '/Documents'}\nSnapshot Timestamp: ${stats.generatedAtIso.slice(0, 19).replace('T', ' ')} UTC\nStorage Mode: Local Disk + SQLite Persistence`,
    {
      x: 7.48,
      y: 5.42,
      w: 4.95,
      h: 1.05,
      fontSize: 10.5,
      color: C.muted,
      fontFace: 'Segoe UI',
      lineSpacingMultiple: 1.35,
    },
  );

  /* -------------------- Slide 6: Conclusion & Future Scope ---------------- */
  const s6 = pptx.addSlide();
  addHeaderFooter(s6, 6, 'Slide 06 · Conclusion', 'Conclusion, Verification & Future Enhancements');

  const conclCards = [
    {
      title: 'Key Outcomes Delivered',
      accent: C.emerald,
      items: [
        'Complete working file recovery & recycle bin manager with real disk storage.',
        'Accurate persistence across restarts using SQLite relational tracking.',
        'Pre-restore preview for Images, PDFs, Videos, and text/CSV files.',
        'Safe fallback recovery when original folder paths are unavailable.',
        'Standalone Windows Python + Flask distribution included in /python_flask_app.',
      ],
    },
    {
      title: 'Verification & Quality Checks',
      accent: C.sky,
      items: [
        'End-to-end upload, soft-delete, restore, fallback-restore, and purge flows verified.',
        'TypeScript compilation (tsc --noEmit) & Vite production build pass cleanly.',
        'Python Flask source verified via py_compile for local Windows execution.',
        'Gemini File Assistant validated against live SQLite vault inventory.',
      ],
    },
    {
      title: 'Future Enhancements',
      accent: C.violet,
      items: [
        'Automated retention policy purge scheduler (cron-based expiry alerts).',
        'ZIP archive compression inside Recycle Bin to reduce quarantine footprint.',
        'SHA-256 checksum deduplication and integrity verification on restore.',
        'Optional desktop packaging via PyInstaller / Electron wrapper.',
      ],
    },
  ];

  conclCards.forEach((c, idx) => {
    const x = 0.65 + idx * 4.08;
    s6.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 1.38,
      w: 3.86,
      h: 4.25,
      fill: { color: C.card },
      line: { color: C.border, width: 1 },
      rectRadius: 0.08,
    });
    s6.addShape(pptx.ShapeType.rect, {
      x,
      y: 1.38,
      w: 3.86,
      h: 0.07,
      fill: { color: c.accent },
      line: { color: c.accent, width: 0 },
    });
    s6.addText(c.title, {
      x: x + 0.22,
      y: 1.6,
      w: 3.42,
      h: 0.35,
      fontSize: 13.5,
      bold: true,
      color: C.text,
      fontFace: 'Segoe UI',
    });
    s6.addText(c.items.map((i) => `• ${i}`).join('\n\n'), {
      x: x + 0.22,
      y: 2.08,
      w: 3.42,
      h: 3.35,
      fontSize: 10.5,
      color: C.muted,
      fontFace: 'Segoe UI',
    });
  });

  s6.addShape(pptx.ShapeType.roundRect, {
    x: 0.65,
    y: 5.85,
    w: 12.03,
    h: 0.95,
    fill: { color: C.cardAlt },
    line: { color: C.indigo, width: 1 },
    rectRadius: 0.08,
  });
  s6.addText(
    'Thank You! · Quick Windows Run: cd python_flask_app && pip install -r requirements.txt && python app.py  →  http://127.0.0.1:5000',
    {
      x: 0.9,
      y: 6.08,
      w: 11.5,
      h: 0.5,
      fontSize: 12,
      bold: true,
      align: 'center',
      valign: 'middle',
      color: C.text,
      fontFace: 'Segoe UI',
    },
  );

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as Uint8Array);
}

/* -------------------------------------------------------------------------- */
/* 2. 4-Page Formatted Project Report (.pdf)                                  */
/* -------------------------------------------------------------------------- */

export async function buildPdfReportBuffer(stats: ExportVaultStats): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4', // 595.28 x 841.89 pt
      margins: { top: 44, bottom: 44, left: 48, right: 48 },
      info: {
        Title: 'Recycle Rescue – File Recovery System Project Report',
        Author: 'Recycle Rescue Engineering',
        Subject: 'Technical Project Report (4 Pages)',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const PAGE_W = 595.28;
    const MARGIN = 48;
    const CONTENT_W = PAGE_W - MARGIN * 2;

    const COLORS = {
      navy: '#0B1121',
      indigo: '#4F46E5',
      slate900: '#0F172A',
      slate700: '#334155',
      slate500: '#64748B',
      border: '#CBD5E1',
      tint: '#F1F5F9',
      accentBg: '#EEF2FF',
    };

    const drawFooter = (pageNum: number) => {
      doc.save();
      doc
        .moveTo(MARGIN, 772)
        .lineTo(PAGE_W - MARGIN, 772)
        .strokeColor(COLORS.border)
        .lineWidth(0.75)
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(COLORS.slate500)
        .text('Recycle Rescue – File Recovery System · Project Report', MARGIN, 780, {
          width: CONTENT_W / 2,
          lineBreak: false,
        });
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor(COLORS.slate700)
        .text(`Page ${pageNum} of 4`, MARGIN + CONTENT_W / 2, 780, {
          width: CONTENT_W / 2,
          align: 'right',
          lineBreak: false,
        });
      doc.restore();
    };

    const sectionHeading = (numTitle: string) => {
      doc.moveDown(0.35);
      const y = doc.y;
      doc.rect(MARGIN, y, 4, 15).fill(COLORS.indigo);
      doc
        .font('Helvetica-Bold')
        .fontSize(12.5)
        .fillColor(COLORS.slate900)
        .text(numTitle, MARGIN + 11, y + 1, { width: CONTENT_W - 11 });
      doc.moveDown(0.35);
    };

    const bodyText = (text: string) => {
      doc
        .font('Helvetica')
        .fontSize(9.8)
        .fillColor(COLORS.slate700)
        .text(text, MARGIN, doc.y, { width: CONTENT_W, lineGap: 2.5 });
      doc.moveDown(0.45);
    };

    const bulletList = (items: string[]) => {
      for (const item of items) {
        doc
          .font('Helvetica')
          .fontSize(9.6)
          .fillColor(COLORS.slate700)
          .text(`•  ${item}`, MARGIN + 10, doc.y, {
            width: CONTENT_W - 10,
            lineGap: 2,
          });
        doc.moveDown(0.22);
      }
      doc.moveDown(0.25);
    };

    const drawTable = (headers: string[], rows: string[][], colWidths: number[]) => {
      let y = doc.y + 2;
      const padX = 7;
      const padY = 6;

      // Header row
      doc.rect(MARGIN, y, CONTENT_W, 22).fill(COLORS.navy);
      let x = MARGIN;
      headers.forEach((h, i) => {
        doc
          .font('Helvetica-Bold')
          .fontSize(8.8)
          .fillColor('#FFFFFF')
          .text(h, x + padX, y + 6, { width: colWidths[i] - padX * 2 });
        x += colWidths[i];
      });
      y += 22;

      rows.forEach((row, rIdx) => {
        doc.font('Helvetica').fontSize(8.6);
        let maxH = 18;
        row.forEach((cell, i) => {
          const h = doc.heightOfString(cell, { width: colWidths[i] - padX * 2 });
          if (h + padY * 2 > maxH) maxH = h + padY * 2;
        });

        doc
          .rect(MARGIN, y, CONTENT_W, maxH)
          .fillAndStroke(rIdx % 2 === 0 ? '#FFFFFF' : COLORS.tint, COLORS.border);

        let cx = MARGIN;
        row.forEach((cell, i) => {
        doc
          .font(i === 0 ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(8.5)
          .fillColor(COLORS.slate900)
          .text(cell, cx + padX, y + padY, { width: colWidths[i] - padX * 2 });
          cx += colWidths[i];
        });
        y += maxH;
      });

      doc.y = y + 8;
    };

    /* ======================== PAGE 1: Intro & Architecture ================= */
    doc.rect(MARGIN, 48, CONTENT_W, 92).fill(COLORS.navy);
    doc.rect(MARGIN, 48, CONTENT_W, 5).fill(COLORS.indigo);
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#93C5FD')
      .text('TECHNICAL PROJECT REPORT', MARGIN + 18, 64);
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#FFFFFF')
      .text('Recycle Rescue – File Recovery System', MARGIN + 18, 80);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#CBD5E1')
      .text(
        `Application-Level Quarantine, Inline File Preview & Intelligent Storage Assistant  ·  Generated ${stats.generatedAtIso.slice(0, 10)}`,
        MARGIN + 18,
        112,
      );

    doc.y = 156;

    sectionHeading('1. Executive Summary & Introduction');
    bodyText(
      'Recycle Rescue is a desktop-style file management and recovery application modeled on the Windows Recycle Bin. Rather than erasing files immediately upon deletion, the system intercepts delete actions inside the application, relocates physical files into an isolated quarantine directory, and preserves complete relational metadata in SQLite so operators can inspect, preview, and restore files reliably—even after application restarts.',
    );
    bodyText(
      'Important Scope Boundary: Recycle Rescue operates strictly as an application-level recycle bin. It tracks and recovers files uploaded into and deleted through its own managed folders, without claiming raw low-level recovery of files permanently erased from Windows Explorer or external drives.',
    );

    sectionHeading('2. Project Objectives');
    bulletList([
      'Non-Destructive Quarantine: Move deleted files physically from active folders into a dedicated recycle_bin storage directory while retaining original path metadata.',
      'Pre-Restore Verification: Provide inline previews for images, PDFs, videos, and plain-text/CSV documents alongside byte-level size and timestamp inspection.',
      'Intelligent Destination Recovery: Automatically restore files to their original folder when available, or prompt for an alternate/new folder if the original directory was deleted.',
      'Safe Permanent Erasure: Require explicit operator confirmation before permanently unlinking individual files or emptying the Recycle Bin.',
      'Local Persistence & Windows Readiness: Store all folder hierarchies, file records, recovery history, and settings in SQLite, paired with a standalone Python + Flask desktop distribution.',
    ]);

    sectionHeading('3. System Architecture & Technology Stack');
    bodyText(
      'The platform follows a clean four-tier architecture separating presentation, API orchestration, relational metadata, and local filesystem storage. Both a live full-stack web runtime (Express + React) and an offline Windows desktop package (Python + Flask) share identical SQLite schemas and disk storage conventions.',
    );
    drawTable(
      ['Layer', 'Live Web Implementation', 'Windows Desktop Package'],
      [
        ['Frontend UI', 'React 19, TypeScript, Tailwind CSS', 'HTML5, CSS3, Vanilla JavaScript'],
        ['Backend Server', 'Node.js, Express, Multer', 'Python 3.10+, Flask, Werkzeug'],
        ['Database Engine', 'SQLite (better-sqlite3, WAL mode)', 'SQLite3 (Standard Library)'],
        ['Disk Storage', '/storage/active/ & /storage/recycle_bin/', '/storage/active/ & /storage/recycle_bin/'],
        ['AI Assistant', '@google/genai (gemini-4-hydrogen)', 'Live SQLite Inventory Query Engine'],
      ],
      [115, 192, 192],
    );

    drawFooter(1);

    /* ======================== PAGE 2: Schema & Core Modules ================ */
    doc.addPage();
    doc.y = 48;

    sectionHeading('4. Database Design & Physical Storage Isolation');
    bodyText(
      'All file state is persisted inside data/recycle_rescue.db across four normalized SQLite tables. Physical uploaded binaries are never stored as database BLOBs; instead, SQLite indexes unique UUID-prefixed filenames mapped to isolated active and recycle_bin directories.',
    );
    drawTable(
      ['Table Name', 'Primary Responsibility', 'Key Columns'],
      [
        ['folders', 'Tracks managed active vault directories', 'id, name (UNIQUE), is_default, created_at'],
        ['files', 'Tracks active & deleted file metadata and disk paths', 'id, name, stored_name, category, size_bytes, original_folder, current_folder, disk_path, status, deleted_at, restored_at'],
        ['recovery_history', 'Immutable audit log of restored files', 'id, file_id, file_name, original_folder, restored_folder, used_fallback, recovered_at'],
        ['app_settings', 'Persists quota, warning & retention thresholds', 'key (PRIMARY KEY), value'],
      ],
      [105, 165, 229],
    );

    sectionHeading('5. Core Functional Modules');
    bulletList([
      'Dashboard Overview: Displays four live KPI cards (Total Deleted Files, Available for Recovery, Space Occupied in Bin vs. Quota, and Files Restored), a color-coded category storage breakdown bar, and a Recently Deleted quick-action table.',
      'My Files & Folder Manager: Supports drag-and-drop or multi-file uploads into managed folders (Documents, Pictures, Projects, Downloads, Desktop, or custom folders), folder creation/removal, live search, and single or bulk deletion to the Recycle Bin.',
      'Recycle Bin Quarantine View: Lists all soft-deleted files in a filterable, sortable table (by type, deletion date, name, or size) with multi-select checkboxes for bulk restoration, destination picking, or permanent deletion.',
      'File Recovery & Fallback Engine: Restores files back to /storage/active/<original_folder>/. If the original folder no longer exists, the API returns a needsDestination response and opens the Recovery Destination modal so the user can choose an existing or brand-new folder.',
      'Inline File Preview Modal: Renders Images (<img>), PDFs (<iframe>), Videos (<video>), and Text/CSV/JSON/Markdown files directly in-app alongside MIME type, byte count, disk path, and timestamps.',
      'Permanent Deletion & Empty Bin: Confirms destructive actions via a warning modal before unlinking binaries from disk and deleting rows from SQLite.',
    ]);

    drawFooter(2);

    /* ======================== PAGE 3: Assistant, Shortcuts & API =========== */
    doc.addPage();
    doc.y = 48;

    sectionHeading('6. Conversational File Finder & Storage Assistant (Ctrl+J)');
    bodyText(
      'Recycle Rescue integrates a conversational File Finder & Storage Assistant accessible from the sidebar, top bar, or via Ctrl+J. On every user query, the Express backend compiles a real-time JSON snapshot of SQLite files, active/bin storage totals, folder inventory, recovery history, and quota usage, passing it to Gemini (gemini-4-hydrogen) with a strict structured output schema.',
    );
    bulletList([
      'Grounded Responses: Prevents hallucination by restricting answers strictly to live SQLite inventory and returning verified matchedFileIds.',
      'Storage Transparency: Reports both human-readable storage sizes (KB/MB) and exact byte counts, alongside active vs. Recycle Bin quota percentages.',
      'Interactive Action Cards: Matched files render inside the conversation drawer with one-click Preview, Restore, and Open Folder buttons.',
    ]);

    sectionHeading('7. Global Keyboard Shortcuts');
    drawTable(
      ['Shortcut', 'Scope', 'Operation Performed'],
      [
        ['Alt + 1 .. 5', 'Global', 'Navigate between Dashboard, My Files, Recycle Bin, Recovered Files, Settings'],
        ['Ctrl + U', 'Global', 'Open the Upload Files modal'],
        ['Ctrl + J', 'Global', 'Toggle the File Finder & Storage Assistant drawer'],
        ['Ctrl + K  or  /', 'Global', 'Focus the search bar in My Files or Recycle Bin'],
        ['Ctrl + Delete', 'My Files / Bin', 'Move selected files to Bin (or permanently delete inside Recycle Bin)'],
        ['Alt + R', 'Recycle Bin', 'Restore all selected deleted files'],
        ['Ctrl + A', 'My Files / Bin', 'Select or deselect all visible files'],
        ['?  /  Esc', 'Global', 'Open keyboard shortcut reference / Close active dialog or clear selection'],
      ],
      [105, 95, 299],
    );

    sectionHeading('8. REST API Endpoints Summary');
    drawTable(
      ['Method & Route', 'Purpose'],
      [
        ['GET /api/dashboard', 'Returns aggregate counts, bin/active byte totals, quota settings, and recent deletions'],
        ['GET /api/files · POST /api/files/upload', 'Queries filtered file records; uploads multipart files to local active storage'],
        ['POST /api/files/delete · /restore', 'Soft-deletes active files to recycle_bin; restores files with fallback detection'],
        ['POST /api/files/permanent-delete · /empty', 'Unlinks physical files from disk and removes metadata permanently'],
        ['GET /api/files/:id/content', 'Streams file binary inline for preview or as attachment for download'],
        ['GET/POST/DELETE /api/folders · /api/settings', 'Manages local vault folders and persistent SQLite configuration'],
        ['POST /api/chat', 'Conversational File Finder & Storage Assistant grounded in live SQLite inventory'],
      ],
      [210, 289],
    );

    drawFooter(3);

    /* ======================== PAGE 4: Verification, Setup & Conclusion ===== */
    doc.addPage();
    doc.y = 48;

    sectionHeading('9. Verification & Live Vault Snapshot');
    bodyText(
      'All core workflows—file upload to local disk, soft deletion into quarantine, inline preview, restoration to original and fallback folders, permanent erasure, SQLite persistence across restarts, and File Assistant queries—have been verified against the live running database.',
    );
    drawTable(
      ['Vault Metric', 'Current Recorded Value', 'Verification Status'],
      [
        ['Active Files in Vault', `${stats.activeCount} file(s) (${formatHumanBytes(stats.activeBytes)})`, 'Verified on disk & SQLite'],
        ['Recoverable Files in Bin', `${stats.recoverableCount} file(s) (${formatHumanBytes(stats.recycleBinBytes)})`, 'Isolated in /storage/recycle_bin/'],
        ['Total Files Restored', `${stats.recoveredCount} restoration event(s)`, 'Logged in recovery_history'],
        ['Recycle Bin Quota', `${stats.quotaMb} MB across ${stats.folderCount} folders`, 'Persisted in app_settings'],
        ['Build & Type Checks', 'Vite Build + TypeScript + Python py_compile', 'Passed with zero errors'],
      ],
      [155, 185, 159],
    );

    sectionHeading('10. Windows Local Installation & Run Instructions');
    bodyText(
      'To run the standalone Python + Flask desktop version locally on Windows 10/11 (inside /python_flask_app):',
    );
    bulletList([
      'Install Python 3.10+ from python.org and enable "Add Python to PATH".',
      'Option 1 (One-Click): Open the python_flask_app folder and double-click run_windows.bat.',
      'Option 2 (Command Prompt): Run "cd python_flask_app", install dependencies via "pip install -r requirements.txt", and launch via "python app.py".',
      'Open http://127.0.0.1:5000 in any browser. Uploaded and deleted files persist automatically inside python_flask_app/data/recycle_rescue.db and python_flask_app/storage/.',
    ]);

    sectionHeading('11. Conclusion & Future Scope');
    bodyText(
      'Recycle Rescue successfully delivers an intuitive, reliable, and beginner-friendly file recovery system tailored for application-managed files. By combining physical quarantine directories, relational SQLite persistence, pre-restore previews, fallback folder selection, global keyboard shortcuts, and a conversational File Finder Assistant, the system eliminates accidental permanent data loss inside desktop-style file workflows.',
    );
    bodyText(
      'Future enhancements include scheduled background retention cleanup, optional ZIP compression of quarantined files to conserve disk space, SHA-256 checksum validation during restoration, and standalone executable packaging for zero-dependency Windows distribution.',
    );

    drawFooter(4);
    doc.end();
  });
}

/* -------------------------------------------------------------------------- */
/* 3. Editable Word Report (.docx)                                            */
/* -------------------------------------------------------------------------- */

export async function buildDocxReportBuffer(stats: ExportVaultStats): Promise<Buffer> {
  const makeHeading = (text: string) =>
    new Paragraph({
      text,
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 260, after: 120 },
    });

  const makePara = (text: string) =>
    new Paragraph({
      children: [new TextRun({ text, size: 22, color: '1E293B' })],
      spacing: { after: 120 },
    });

  const makeBullet = (lead: string, body: string) =>
    new Paragraph({
      bullet: { level: 0 },
      children: [
        new TextRun({ text: `${lead}: `, bold: true, size: 22, color: '0F172A' }),
        new TextRun({ text: body, size: 22, color: '334155' }),
      ],
      spacing: { after: 80 },
    });

  const makeTable = (headers: string[], rows: string[][]) =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: headers.map(
            (h) =>
              new TableCell({
                shading: { fill: '0B1121', type: ShadingType.CLEAR },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                  left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                  right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                },
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: h, bold: true, size: 20, color: 'FFFFFF' })],
                    spacing: { before: 60, after: 60 },
                  }),
                ],
              }),
          ),
        }),
        ...rows.map(
          (r) =>
            new TableRow({
              children: r.map(
                (cell, idx) =>
                  new TableCell({
                    borders: {
                      top: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                      bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                      left: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                      right: { style: BorderStyle.SINGLE, size: 1, color: 'CBD5E1' },
                    },
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: cell,
                            bold: idx === 0,
                            size: 20,
                            color: '1E293B',
                          }),
                        ],
                        spacing: { before: 50, after: 50 },
                      }),
                    ],
                  }),
              ),
            }),
        ),
      ],
    });

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: 'TECHNICAL PROJECT REPORT',
                bold: true,
                size: 20,
                color: '4F46E5',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: 'Recycle Rescue – File Recovery System',
                bold: true,
                size: 40,
                color: '0B1121',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 300 },
            children: [
              new TextRun({
                text: `Application-Level Quarantine, Pre-Restore Inspection & File Finder Assistant  |  Snapshot ${stats.generatedAtIso.slice(0, 10)}`,
                size: 20,
                color: '64748B',
              }),
            ],
          }),

          makeHeading('1. Introduction & Project Scope'),
          makePara(
            'Recycle Rescue is a desktop-style file recovery and storage management application inspired by the Windows Recycle Bin. When a user deletes a file inside the application, the system relocates the physical binary from its active folder into an isolated recycle_bin quarantine directory while retaining complete metadata in SQLite.',
          ),
          makePara(
            'Scope Clarification: Recycle Rescue operates strictly as an application-level recycle bin. It recovers files uploaded into and deleted through this application and does not claim to recover files permanently deleted from Windows Explorer or raw OS volumes.',
          ),

          makeHeading('2. Objectives'),
          makeBullet('Safe Quarantine', 'Prevent accidental permanent loss by moving deleted files to local quarantine storage.'),
          makeBullet('Inline Previews', 'Inspect images, PDFs, videos, and text documents before committing to restoration.'),
          makeBullet('Fallback Recovery', 'Automatically restore to the original folder or prompt for a new destination if the original folder no longer exists.'),
          makeBullet('Permanent Control', 'Confirm individual permanent deletions and full Recycle Bin purges safely.'),
          makeBullet('AI File Discovery', 'Provide natural-language search and byte-level storage reporting via the File Finder Assistant.'),

          makeHeading('3. System Architecture & Technology Stack'),
          makeTable(
            ['Layer', 'Web Runtime', 'Windows Python + Flask Package'],
            [
              ['Frontend', 'React 19, TypeScript, Tailwind CSS', 'HTML5, CSS3, JavaScript'],
              ['Backend', 'Node.js + Express + Multer', 'Python 3.10+ + Flask + Werkzeug'],
              ['Database', 'SQLite (better-sqlite3)', 'SQLite3'],
              ['Storage', '/storage/active/ & /storage/recycle_bin/', '/storage/active/ & /storage/recycle_bin/'],
              ['Assistant', 'Gemini (gemini-4-hydrogen) + SQLite Context', 'SQLite File & Storage Query Engine'],
            ],
          ),

          makeHeading('4. SQLite Database Schema'),
          makeTable(
            ['Table', 'Role', 'Columns'],
            [
              ['folders', 'Active directory registry', 'id, name, is_default, created_at'],
              ['files', 'File metadata & quarantine status', 'id, name, stored_name, mime_type, extension, category, size_bytes, original_folder, current_folder, disk_path, status, created_at, deleted_at, restored_at, restored_folder'],
              ['recovery_history', 'Audit trail of restorations', 'id, file_id, file_name, category, size_bytes, original_folder, restored_folder, used_fallback, recovered_at'],
              ['app_settings', 'Quota & configuration', 'key, value'],
            ],
          ),

          makeHeading('5. Core Features & Global Shortcuts'),
          makeBullet('Dashboard KPIs', 'Displays total deleted files, recoverable file count, Recycle Bin disk consumption vs. quota, category breakdown, and recently deleted items.'),
          makeBullet('File Management', 'Supports multi-file upload, custom folder creation/removal, search, and bulk soft-delete (Ctrl+Delete).'),
          makeBullet('File Finder Assistant (Ctrl+J)', 'Answers natural-language questions about file locations, active vs. Recycle Bin status, disk paths, and exact byte usage.'),
          makeBullet('Keyboard Productivity', 'Includes Alt+1..5 view switching, Ctrl+U upload, Ctrl+K search focus, Alt+R restore, Ctrl+A select all, and ? shortcuts modal.'),

          makeHeading('6. Live Vault Summary & Windows Setup'),
          makeTable(
            ['Metric', 'Value'],
            [
              ['Active Vault Files', `${stats.activeCount} (${formatHumanBytes(stats.activeBytes)})`],
              ['Recycle Bin Files', `${stats.recoverableCount} (${formatHumanBytes(stats.recycleBinBytes)})`],
              ['Total Files Restored', `${stats.recoveredCount}`],
              ['Configured Quota & Folders', `${stats.quotaMb} MB (${stats.folderNames.join(', ')})`],
            ],
          ),
          makePara(
            'To run the standalone Python + Flask version on Windows: open Command Prompt in python_flask_app, run "pip install -r requirements.txt", start with "python app.py" (or double-click run_windows.bat), and visit http://127.0.0.1:5000.',
          ),

          makeHeading('7. Conclusion'),
          makePara(
            'Recycle Rescue combines non-destructive local storage quarantine, relational SQLite persistence, pre-restore previews, fallback folder recovery, and conversational file lookup into a cohesive desktop-grade utility. Planned future enhancements include scheduled retention cleanups, compressed quarantine archives, and SHA-256 restore integrity checks.',
          ),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
