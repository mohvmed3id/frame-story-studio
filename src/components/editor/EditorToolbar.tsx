import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Undo2,
  Redo2,
  Save,
  Download,
  ZoomIn,
  ZoomOut,
  Magnet,
  Smartphone,
  Loader2,
  Check,
  Scan,
} from 'lucide-react';

interface EditorToolbarProps {
  title: string;
  onTitleChange: (val: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomChange: (val: number) => void;
  onZoomFit: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  safeZoneVisible: boolean;
  onToggleSafeZone: () => void;
  showHandles: boolean;
  onToggleHandles: () => void;
  saving: boolean;
  dirty: boolean;
  onSave: () => void;
  onOpenExport: () => void;
}

export function EditorToolbar({
  title,
  onTitleChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomChange,
  onZoomFit,
  snapEnabled,
  onToggleSnap,
  safeZoneVisible,
  onToggleSafeZone,
  showHandles,
  onToggleHandles,
  saving,
  dirty,
  onSave,
  onOpenExport,
}: EditorToolbarProps) {
  return (
    <header className="h-13 sm:h-14 shrink-0 border-b border-slate-800/90 bg-[#0d131f] px-2.5 sm:px-4 flex items-center justify-between gap-1.5 sm:gap-2 z-30">
      {/* Left: Back + Title */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-initial">
        <Link
          to="/dashboard"
          className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-800 bg-[#121926] text-slate-300 hover:text-white hover:border-slate-700 transition-colors shrink-0"
          title="Back to Dashboard"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>

        <Link
          to="/dashboard"
          className="flex items-center -space-x-1 px-1.5 py-1 rounded-lg hover:bg-slate-800/80 transition-colors shrink-0"
          title="FRAME — Back to Dashboard"
          aria-label="Back to Dashboard"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff8000]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#00e054]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#40bcf4]" />
        </Link>

        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Story design title"
          className="min-w-0 flex-1 sm:w-48 md:w-56 rounded-lg border border-transparent bg-transparent px-1.5 sm:px-2 py-1 text-xs sm:text-sm font-semibold text-white hover:border-slate-700 focus:border-[#00e054]/60 focus:bg-[#0b0f17] focus:outline-none truncate"
        />

        <span className="hidden xl:inline-flex items-center rounded-md bg-slate-800/80 px-2 py-0.5 font-mono text-[10px] text-slate-400">
          1080 × 1920
        </span>
      </div>

      {/* Center: Undo/Redo + Zoom + Guides */}
      <div className="flex items-center gap-1 sm:gap-1.5">
        <div className="flex items-center rounded-lg border border-slate-800 bg-[#101622] p-0.5">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            className="inline-flex items-center justify-center h-7 w-8 rounded-md text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            className="inline-flex items-center justify-center h-7 w-8 rounded-md text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center rounded-lg border border-slate-800 bg-[#101622] p-0.5">
          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.15, +(zoom - 0.08).toFixed(2)))}
            className="inline-flex items-center justify-center h-7 w-7 rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onZoomFit}
            className="px-2 h-7 font-mono text-xs text-slate-200 hover:bg-slate-800 rounded-md min-w-[52px]"
            title="Fit to screen"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(1.2, +(zoom + 0.08).toFixed(2)))}
            className="inline-flex items-center justify-center h-7 w-7 rounded-md text-slate-300 hover:bg-slate-800 hover:text-white"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleSnap}
          className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
            snapEnabled
              ? 'border-[#00e054]/40 bg-[#00e054]/12 text-[#00e054]'
              : 'border-slate-800 bg-[#101622] text-slate-400 hover:text-white'
          }`}
          title="Toggle Magnetic Alignment Guides"
        >
          <Magnet className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Snap</span>
        </button>

        <button
          type="button"
          onClick={onToggleSafeZone}
          className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
            safeZoneVisible
              ? 'border-[#40bcf4]/40 bg-[#40bcf4]/12 text-[#40bcf4]'
              : 'border-slate-800 bg-[#101622] text-slate-400 hover:text-white'
          }`}
          title="Toggle Instagram Story Safe Zones"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Safe Zone</span>
        </button>

        <button
          type="button"
          onClick={onToggleHandles}
          className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
            showHandles
              ? 'border-[#00e054]/40 bg-[#00e054]/12 text-[#00e054]'
              : 'border-slate-800 bg-[#101622] text-slate-400 hover:text-white'
          }`}
          title="Show or hide resize handles on canvas"
        >
          <Scan className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Handles</span>
        </button>
      </div>

      {/* Right: Save + Export */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-700 bg-[#141d2c] text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white disabled:opacity-50 transition-colors"
          title="Save Story"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00e054]" />
          ) : dirty ? (
            <Save className="w-3.5 h-3.5 text-[#40bcf4]" />
          ) : (
            <Check className="w-3.5 h-3.5 text-[#00e054]" />
          )}
          <span className="hidden sm:inline">{saving ? 'Saving' : dirty ? 'Save' : 'Saved'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-[#00e054] px-3 sm:px-4 text-xs font-semibold text-[#06110a] hover:bg-[#1ef26d] shadow-lg shadow-[#00e054]/20 transition-all"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
          <span className="hidden sm:inline">PNG</span>
        </button>
      </div>
    </header>
  );
}
