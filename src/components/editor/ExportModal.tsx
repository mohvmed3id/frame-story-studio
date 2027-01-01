import { useEffect, useState } from 'react';
import { X, Download, CheckCircle2, Loader2, Share2, Copy, Check, Smartphone } from 'lucide-react';

interface ExportModalProps {
  open: boolean;
  defaultFilename: string;
  generatePngDataUrl: () => Promise<string>;
  onClose: () => void;
}

async function dataUrlToPngFile(dataUrl: string, filename: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const cleanName = (filename.trim() || 'frame-story').replace(/\.png$/i, '') + '.png';
  return new File([blob], cleanName, { type: 'image/png' });
}

export function ExportModal({
  open,
  defaultFilename,
  generatePngDataUrl,
  onClose,
}: ExportModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filename, setFilename] = useState(defaultFilename);
  const [downloaded, setDownloaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFilename(defaultFilename);
    setDownloaded(false);
    setCopied(false);
    setShareNote(null);
    setLoading(true);
    setError(null);
    generatePngDataUrl()
      .then((url) => setDataUrl(url))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to render PNG.'))
      .finally(() => setLoading(false));
  }, [open, defaultFilename, generatePngDataUrl]);

  if (!open) return null;

  const sizeKb = dataUrl ? Math.round((dataUrl.length * 3) / 4 / 1024) : 0;

  const handleDownload = () => {
    if (!dataUrl) return;
    const cleanName = (filename.trim() || 'frame-story').replace(/\.png$/i, '') + '.png';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = cleanName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setDownloaded(true);
  };

  const handleCopyImage = async () => {
    if (!dataUrl) return;
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setShareNote('1080×1920 PNG copied to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShareNote('Clipboard copy is blocked by this browser — use Download PNG instead.');
    }
  };

  const handleNativeShare = async () => {
    if (!dataUrl) return;
    setSharing(true);
    setShareNote(null);
    try {
      const file = await dataUrlToPngFile(dataUrl, filename);
      if (
        typeof navigator !== 'undefined' &&
        'share' in navigator &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: 'FRAME Story',
          text: 'Created with FRAME Story Studio',
        });
        setShareNote('Opened native share sheet — select Instagram → Stories!');
      } else {
        // Desktop browsers without Web Share file support: download + guide
        handleDownload();
        setShareNote(
          'Instagram does not allow direct web-to-Story posting from desktop browsers. PNG downloaded — open FRAME on your phone for 1-tap Share Sheet to Instagram Stories!'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name !== 'AbortError') {
        setShareNote('Could not open share sheet — PNG is ready to download below.');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-800 bg-[#101622] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 sm:px-6 py-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-white">Export &amp; Share Story</h2>
            <p className="text-xs text-slate-400">
              Lossless PNG — exact 1080 × 1920 pixels
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-5 sm:gap-6 items-center">
          {/* Preview */}
          <div className="sm:col-span-5 flex justify-center">
            <div className="w-36 sm:w-48 aspect-[9/16] rounded-2xl border border-slate-700/80 bg-[#080c13] overflow-hidden shadow-2xl flex items-center justify-center">
              {loading ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#00e054]" />
              ) : error ? (
                <span className="text-xs text-rose-300 px-4 text-center">{error}</span>
              ) : dataUrl ? (
                <img src={dataUrl} alt="Export preview" className="h-full w-full object-contain" />
              ) : null}
            </div>
          </div>

          {/* Details & Actions */}
          <div className="sm:col-span-7 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3">
                <div className="text-[11px] text-slate-400">Resolution</div>
                <div className="font-mono text-sm font-semibold text-white mt-0.5">
                  1080 × 1920 px
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3">
                <div className="text-[11px] text-slate-400">Format &amp; Est. Size</div>
                <div className="font-mono text-sm font-semibold text-[#00e054] mt-0.5">
                  PNG • ~{sizeKb} KB
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                File Name
              </label>
              <div className="flex items-center rounded-xl border border-slate-700 bg-[#0b0f17] overflow-hidden focus-within:border-[#00e054]">
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="flex-1 bg-transparent px-3.5 py-2.5 text-sm text-white focus:outline-none"
                />
                <span className="px-3 text-xs font-mono text-slate-500">.png</span>
              </div>
            </div>

            {downloaded && !shareNote && (
              <div className="flex items-center gap-2 rounded-xl border border-[#00e054]/30 bg-[#00e054]/10 px-3.5 py-2.5 text-xs text-[#7df5a8]">
                <CheckCircle2 className="w-4 h-4 text-[#00e054] shrink-0" />
                PNG downloaded! Ready to post to your Instagram Story.
              </div>
            )}

            {shareNote && (
              <div className="flex items-start gap-2 rounded-xl border border-[#40bcf4]/30 bg-[#40bcf4]/10 px-3.5 py-2.5 text-xs text-slate-200 leading-relaxed">
                <Smartphone className="w-4 h-4 text-[#40bcf4] shrink-0 mt-0.5" />
                <span>{shareNote}</span>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={!dataUrl || loading}
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-5 py-3 text-sm font-semibold text-[#06110a] hover:bg-[#1ef26d] disabled:opacity-40 shadow-lg shadow-[#00e054]/20 transition-all"
              >
                <Download className="w-4 h-4" />
                Download 1080×1920 PNG
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!dataUrl || loading || sharing}
                  onClick={handleNativeShare}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40 transition-all"
                >
                  {sharing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Share2 className="w-3.5 h-3.5" />
                  )}
                  Share to IG Story
                </button>

                <button
                  type="button"
                  disabled={!dataUrl || loading}
                  onClick={handleCopyImage}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#141d2c] px-4 py-2.5 text-xs font-semibold text-slate-100 hover:bg-slate-800 disabled:opacity-40 transition-all"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#00e054]" />
                      Copied PNG
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#40bcf4]" />
                      Copy PNG
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
