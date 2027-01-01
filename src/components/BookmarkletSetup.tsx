import { useCallback } from 'react';
import { Bookmark, Copy } from 'lucide-react';
import { buildBookmarklet } from '../lib/bookmarklet';
import { useToast } from './Toast';

export function BookmarkletSetup() {
  const { notify } = useToast();
  const href = buildBookmarklet(window.location.origin);

  // React refuses javascript: URLs in JSX, so set the attribute directly.
  const linkRef = useCallback((el: HTMLAnchorElement | null) => el?.setAttribute('href', href), [href]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      notify('Bookmark code copied.', 'success');
    } catch {
      notify('Could not copy. Drag the button to your bookmarks bar instead.', 'error');
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0b0f17]/70 p-3.5 space-y-2.5">
      <div className="text-xs font-medium text-white">Get your real profile picture</div>
      <ol className="list-decimal pl-4 text-[11px] leading-relaxed text-slate-400 space-y-1">
        <li>Drag “Send to FRAME” to your bookmarks bar.</li>
        <li>Open your profile on letterboxd.com.</li>
        <li>Click the bookmark.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <a
          ref={linkRef}
          onClick={(e) => {
            e.preventDefault();
            notify('Drag this button to your bookmarks bar.', 'info');
          }}
          className="inline-flex cursor-grab items-center gap-1.5 rounded-lg bg-[#40bcf4] px-3 py-1.5 text-xs font-semibold text-[#04131c]"
        >
          <Bookmark className="w-3.5 h-3.5" />
          Send to FRAME
        </a>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
        >
          <Copy className="w-3.5 h-3.5" />
          Copy code
        </button>
      </div>
      <p className="text-[11px] text-slate-500">
        On a phone: bookmark any page, then replace its address with the copied code.
      </p>
    </div>
  );
}
