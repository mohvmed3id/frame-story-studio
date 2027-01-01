import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  FileArchive,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertCircle,
  Download,
  Loader2,
  AtSign,
  Search,
} from 'lucide-react';
import { api } from '../lib/api';
import { downloadSampleCsv } from '../lib/sampleLetterboxd';
import { useToast } from './Toast';

interface LetterboxdImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
  initialTab?: 'username' | 'upload';
}

export function LetterboxdImportModal({
  open,
  onClose,
  onImported,
  initialTab = 'username',
}: LetterboxdImportModalProps) {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<'username' | 'upload'>(initialTab);
  const [username, setUsername] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<'merge' | 'replace'>('replace');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    label: string;
    stats: { totalEntries: number; withReviews: number; withRatings: number; rewatches: number };
  } | null>(null);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const valid = Array.from(fileList).filter((f) => {
      const lower = f.name.toLowerCase();
      return lower.endsWith('.zip') || lower.endsWith('.csv');
    });
    if (valid.length === 0) {
      setError('Please select a Letterboxd .zip archive or .csv files (reviews.csv, diary.csv, ratings.csv, watched.csv).');
      return;
    }
    setError(null);
    setResult(null);
    setSelectedFiles(valid);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    handleFiles(e.dataTransfer.files);
  };

  const handleFetchUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await api.fetchLetterboxdUser(username.trim(), mode);
      setResult({
        label: `@${res.username} (${res.displayName})`,
        stats: res.stats,
      });
      notify(
        `Fetched ${res.stats.totalEntries} recent films (${res.stats.withReviews} reviews) from @${res.username}.`,
        'success'
      );
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch Letterboxd account.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async () => {
    if (selectedFiles.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.importLetterboxd(selectedFiles, mode);
      setResult({
        label: res.filesProcessed.join(', '),
        stats: res.stats,
      });
      notify(`Imported ${res.stats.totalEntries} films (${res.stats.withReviews} written reviews).`, 'success');
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setLoading(false);
    }
  };

  const resetAndClose = () => {
    setSelectedFiles([]);
    setError(null);
    setResult(null);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedFiles([]);
        setError(null);
        setResult(null);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl border border-slate-800 bg-[#101622] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 sm:px-6 py-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-white">Import Letterboxd Account</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Search your public @username or upload your full Letterboxd export ZIP/CSV
            </p>
          </div>
          <button
            onClick={resetAndClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-800/80 bg-[#0c111b] shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('username');
              setError(null);
              setResult(null);
            }}
            className={`inline-flex items-center justify-center gap-2 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'username'
                ? 'border-[#00e054] text-[#00e054] bg-[#00e054]/5'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <AtSign className="w-4 h-4" />
            Search by Username
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('upload');
              setError(null);
              setResult(null);
            }}
            className={`inline-flex items-center justify-center gap-2 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'upload'
                ? 'border-[#00e054] text-[#00e054] bg-[#00e054]/5'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Upload className="w-4 h-4" />
            Upload ZIP / CSV Export
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 min-h-0">
          {activeTab === 'username' ? (
            <form id="lb-username-form" onSubmit={handleFetchUsername} className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-[#0b0f17]/80 p-3.5 text-xs text-slate-400 leading-relaxed">
                Enter your public Letterboxd username or profile URL. FRAME fetches your recent
                public reviews, ratings, watched dates, and movie posters via Letterboxd&apos;s
                official public RSS feed (up to ~50 recent logs). For your full all-time archive,
                use the <strong className="text-slate-200">Upload ZIP / CSV</strong> tab.
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Letterboxd Username or Profile URL
                </label>
                <div className="relative">
                  <AtSign className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    autoFocus
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. username or https://letterboxd.com/username/"
                    className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="radio"
                    name="rssMode"
                    checked={mode === 'replace'}
                    onChange={() => setMode('replace')}
                    className="accent-[#00e054]"
                  />
                  Replace current library
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="radio"
                    name="rssMode"
                    checked={mode === 'merge'}
                    onChange={() => setMode('merge')}
                    className="accent-[#00e054]"
                  />
                  Merge with existing library
                </label>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-[#0b0f17]/80 p-3.5 text-xs text-slate-300 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">Full Archive Export:</span>
                  <button
                    type="button"
                    onClick={downloadSampleCsv}
                    className="inline-flex items-center gap-1.5 text-[#00e054] hover:text-[#2ef277] font-medium transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Sample CSV
                  </button>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Visit <span className="text-slate-200 font-mono">letterboxd.com/settings/data/</span> and click{' '}
                  <strong className="text-slate-200">Export Your Data</strong>. Drop the downloaded <code className="text-[#40bcf4]">.zip</code> or <code className="text-[#40bcf4]">reviews.csv</code> / <code className="text-[#40bcf4]">diary.csv</code> here.
                </p>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-7 text-center transition-all ${
                  dragActive
                    ? 'border-[#00e054] bg-[#00e054]/8'
                    : 'border-slate-700/80 bg-[#0b0f17]/50 hover:border-slate-600 hover:bg-[#0d131f]'
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".zip,.csv"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800/80 text-[#00e054]">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-sm font-medium text-white">
                  Drop Letterboxd <span className="text-[#00e054]">.zip</span> or{' '}
                  <span className="text-[#40bcf4]">.csv</span> files here
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Supports reviews.csv, diary.csv, ratings.csv, watched.csv, and profile.csv
                </p>
              </div>

              {selectedFiles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                    Selected Files ({selectedFiles.length})
                  </div>
                  <div className="space-y-1.5 max-h-28 overflow-y-auto">
                    {selectedFiles.map((file, idx) => (
                      <div
                        key={`${file.name}-${idx}`}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {file.name.toLowerCase().endsWith('.zip') ? (
                            <FileArchive className="w-4 h-4 text-[#ff8000] shrink-0" />
                          ) : (
                            <FileSpreadsheet className="w-4 h-4 text-[#00e054] shrink-0" />
                          )}
                          <span className="truncate text-slate-200 font-medium">{file.name}</span>
                          <span className="text-slate-500 shrink-0">
                            {(file.size / 1024).toFixed(1)} KB
                          </span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 pt-1 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                      <input
                        type="radio"
                        name="importMode"
                        checked={mode === 'merge'}
                        onChange={() => setMode('merge')}
                        className="accent-[#00e054]"
                      />
                      Merge with existing library
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-300">
                      <input
                        type="radio"
                        name="importMode"
                        checked={mode === 'replace'}
                        onChange={() => setMode('replace')}
                        className="accent-[#00e054]"
                      />
                      Replace existing library
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-[#00e054]/30 bg-[#00e054]/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#00e054]">
                <CheckCircle2 className="w-4 h-4" />
                Import Complete — {result.label}
              </div>
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="rounded-lg bg-[#0b0f17]/70 p-2">
                  <div className="text-lg font-bold text-white">{result.stats.totalEntries}</div>
                  <div className="text-[11px] text-slate-400">Films</div>
                </div>
                <div className="rounded-lg bg-[#0b0f17]/70 p-2">
                  <div className="text-lg font-bold text-[#00e054]">{result.stats.withReviews}</div>
                  <div className="text-[11px] text-slate-400">Reviews</div>
                </div>
                <div className="rounded-lg bg-[#0b0f17]/70 p-2">
                  <div className="text-lg font-bold text-[#40bcf4]">{result.stats.withRatings}</div>
                  <div className="text-[11px] text-slate-400">Rated</div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-800/80 bg-[#0c111b] px-5 sm:px-6 py-4 shrink-0">
          <button
            type="button"
            onClick={resetAndClose}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              result
                ? 'bg-[#00e054] text-[#06110a] font-semibold hover:bg-[#19f069]'
                : 'border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {result ? 'Done' : 'Cancel'}
          </button>
          {!result && activeTab === 'username' && (
            <button
              type="submit"
              form="lb-username-form"
              disabled={!username.trim() || loading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#00e054] px-5 py-2 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Fetching...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  Fetch Account
                </>
              )}
            </button>
          )}
          {!result && activeTab === 'upload' && (
            <button
              type="button"
              disabled={selectedFiles.length === 0 || loading}
              onClick={handleUpload}
              className="inline-flex items-center gap-2 rounded-lg bg-[#00e054] px-5 py-2 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Import Files
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
