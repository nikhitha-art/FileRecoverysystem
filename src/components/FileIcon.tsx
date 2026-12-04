import {
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
} from 'lucide-react';
import type { FileCategory } from '../types.ts';

interface FileIconProps {
  category: FileCategory;
  extension?: string;
  className?: string;
}

export function FileIcon({ category, extension = '', className = 'w-4 h-4' }: FileIconProps) {
  const ext = extension.toLowerCase();

  if (category === 'image') {
    return <FileImage className={`${className} text-sky-600 dark:text-sky-400 shrink-0`} aria-hidden="true" />;
  }
  if (category === 'pdf') {
    return <FileText className={`${className} text-rose-600 dark:text-rose-400 shrink-0`} aria-hidden="true" />;
  }
  if (category === 'video') {
    return <FileVideo className={`${className} text-violet-600 dark:text-violet-400 shrink-0`} aria-hidden="true" />;
  }
  if (ext === '.csv' || ext === '.xls' || ext === '.xlsx') {
    return <FileSpreadsheet className={`${className} text-emerald-600 dark:text-emerald-400 shrink-0`} aria-hidden="true" />;
  }
  if (category === 'document') {
    return <FileText className={`${className} text-indigo-600 dark:text-indigo-400 shrink-0`} aria-hidden="true" />;
  }
  return <File className={`${className} text-slate-500 dark:text-slate-400 shrink-0`} aria-hidden="true" />;
}
