import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Eye,
  FolderOpen,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage, ManagedFile } from '../types.ts';
import { categoryLabel, formatBytes, formatDateTime } from '../utils/format.ts';
import { apiFetch } from '../utils/api.ts';
import { FileIcon } from './FileIcon.tsx';

interface FileAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onPreviewFile: (file: ManagedFile) => void;
  onRestoreFile: (file: ManagedFile) => Promise<void>;
  onOpenFolder: (folder: string) => void;
  onGoToBin: () => void;
}

const STARTER_QUESTIONS = [
  'Where are all my files located and how much storage does each occupy?',
  'How much total storage is occupied in the Recycle Bin vs Active Vault?',
  'Find any PDF, presentation, or diagram files with their exact disk paths.',
  'Which files are currently deleted and available to restore?',
];

export function FileAssistantDrawer({
  isOpen,
  onClose,
  onPreviewFile,
  onRestoreFile,
  onOpenFolder,
  onGoToBin,
}: FileAssistantDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Ask me to locate any file in My Files or the Recycle Bin, check exact storage occupied (in KB/MB and bytes), inspect disk paths, or review deletion and recovery timestamps.',
      createdAt: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  if (!isOpen) return null;

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => m.id !== 'welcome' && !m.isError)
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await apiFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload.slice(0, -1),
        }),
      });
      const body = await res.json();

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            content: body.error || 'The assistant could not process your request.',
            createdAt: new Date().toISOString(),
            isError: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: body.reply,
          matchedFiles: Array.isArray(body.matchedFiles) ? body.matchedFiles : [],
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: 'Network error while reaching the File Assistant endpoint.',
          createdAt: new Date().toISOString(),
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleClear = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'Conversation cleared. Ask about any file location, storage size, MIME type, or Recycle Bin status.',
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/45 dark:bg-black/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className="relative z-10 w-full max-w-md h-full bg-white dark:bg-[#0B1121] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="File Finder & Storage Assistant"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1528]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                File Finder Assistant
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Locations, storage sizes & metadata · Ctrl+J
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleClear}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close assistant"
              className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Starter Prompts */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#080D1A]/60 space-y-2">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Quick Prompts</div>
          <div className="flex flex-wrap gap-1.5">
            {STARTER_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => sendMessage(q)}
                className="text-left px-2.5 py-1.5 rounded-lg text-[11px] text-slate-700 dark:text-slate-300 bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/50 hover:text-indigo-700 dark:hover:text-indigo-200 transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/40 dark:bg-transparent">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white'
                    : msg.isError
                      ? 'bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200'
                      : 'bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                {msg.content}
              </div>

              {/* Matched File Result Cards */}
              {msg.matchedFiles && msg.matchedFiles.length > 0 && (
                <div className="w-full space-y-2">
                  {msg.matchedFiles.map((file) => {
                    const isDeleted = file.status === 'deleted';
                    return (
                      <div
                        key={file.id}
                        className="p-3 rounded-xl bg-white dark:bg-[#0E1528]/95 border border-slate-200 dark:border-slate-800/90 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileIcon category={file.category} extension={file.extension} />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {file.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {categoryLabel(file.category)} · {formatBytes(file.size_bytes)} (
                                {file.size_bytes.toLocaleString()} B)
                              </div>
                            </div>
                          </div>
                          <span
                            className={`text-[11px] font-medium shrink-0 ${
                              isDeleted
                                ? 'text-amber-600 dark:text-amber-300'
                                : 'text-emerald-600 dark:text-emerald-300'
                            }`}
                          >
                            {isDeleted ? 'Recycle Bin' : 'Active'}
                          </span>
                        </div>

                        <div className="text-[11px] font-mono text-slate-700 dark:text-slate-300 space-y-0.5 bg-slate-50 dark:bg-[#080D1A] p-2 rounded-lg border border-slate-200 dark:border-slate-800/80">
                          <div>
                            Location:{' '}
                            <span className="text-indigo-600 dark:text-indigo-300">
                              {isDeleted ? 'Recycle Bin' : `/${file.current_folder}`}
                            </span>{' '}
                            (Original: /{file.original_folder})
                          </div>
                          <div className="truncate text-slate-500 dark:text-slate-400">
                            Disk: storage/{file.disk_path}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400 font-sans">
                            {isDeleted
                              ? `Deleted ${formatDateTime(file.deleted_at)}`
                              : `Added ${formatDateTime(file.created_at)}`}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onPreviewFile(file)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>

                          {isDeleted ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onRestoreFile(file)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Restore</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onGoToBin();
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-indigo-600 dark:text-indigo-300 hover:text-indigo-700 dark:hover:text-indigo-200"
                              >
                                <span>Open Bin</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onOpenFolder(file.current_folder);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/45 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/55 transition-colors"
                            >
                              <FolderOpen className="w-3 h-3" />
                              <span>Open /{file.current_folder}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-start">
              <div className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0E1528] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                Searching vault inventory...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1528] flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask where a file is or how much space it uses..."
            className="flex-1 px-3.5 py-2 rounded-lg text-xs bg-white dark:bg-[#080D1A] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="p-2.5 rounded-lg text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
