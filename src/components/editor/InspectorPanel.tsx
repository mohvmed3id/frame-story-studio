import React, { useRef } from 'react';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  Bold,
  Italic,
  Underline,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Copy,
  Trash2,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  Upload,
  ArrowUpToLine,
  ArrowDownToLine,
  SlidersHorizontal,
  Ungroup,
  Minus,
  Plus,
} from 'lucide-react';
import { STUDIO_FONTS } from '../../lib/fonts';
import type { FrameElementRole, StoryCardMeta } from '../../types';

export interface SelectedObjectProps {
  frameId: string;
  frameName: string;
  frameRole: FrameElementRole;
  objectType: string;
  left: number;
  top: number;
  width: number;
  height: number;
  scalePct: number;
  angle: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
  // Text props
  isText: boolean;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  underline?: boolean;
  textAlign?: string;
  lineHeight?: number;
  charSpacing?: number;
  fill?: string;
  textBackgroundColor?: string;
  hasShadow?: boolean;
  // Shape props
  isShape: boolean;
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
  // Stars props
  isStars: boolean;
  starRating?: number;
  starColor?: string;
  showEmptyStars?: boolean;
  starSize?: number;
  starGap?: number;
  // Unified Story Card props
  isStoryCard: boolean;
  storyCard?: StoryCardMeta;
}

interface InspectorPanelProps {
  selected: SelectedObjectProps | null;
  onUpdateProp: (patch: Record<string, unknown>, commitHistory?: boolean) => void;
  onUpdateStars: (patch: {
    rating?: number;
    starColor?: string;
    showEmpty?: boolean;
    starSize?: number;
    starGap?: number;
  }) => void;
  onUpdateStoryCard: (patch: Partial<StoryCardMeta>, commitHistory?: boolean) => void;
  onUngroupStoryCard: () => void;
  onAlign: (
    direction: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom'
  ) => void;
  onFlip: (axis: 'x' | 'y') => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleLock: () => void;
  onToggleVisible: () => void;
  onReplaceImage: (file: File, roleOverride?: 'poster' | 'avatar') => void;
}

const COLOR_SWATCHES = [
  '#ffffff',
  '#e2e8f0',
  '#94a3b8',
  '#00e054',
  '#40bcf4',
  '#ff8000',
  '#f5c518',
  '#f43f5e',
  '#0b0f17',
];

export function InspectorPanel({
  selected,
  onUpdateProp,
  onUpdateStars,
  onUpdateStoryCard,
  onUngroupStoryCard,
  onAlign,
  onFlip,
  onBringToFront,
  onSendToBack,
  onDuplicate,
  onDelete,
  onToggleLock,
  onToggleVisible,
  onReplaceImage,
}: InspectorPanelProps) {
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const avatarUploadRef = useRef<HTMLInputElement>(null);

  if (!selected) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3 text-slate-400">
        <div className="h-12 w-12 rounded-2xl border border-slate-800 bg-[#0b0f17] flex items-center justify-center text-slate-500">
          <SlidersHorizontal className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <div className="text-sm font-medium text-slate-200">No Element Selected</div>
          <p className="text-xs text-slate-500 leading-relaxed">
            Click any element on the 1080 × 1920 canvas or in the Layers panel to adjust position,
            size, rotation, typography, colors, and opacity.
          </p>
        </div>
        <div className="pt-2 text-[11px] font-mono text-slate-500 space-y-1">
          <div>Double-click text to edit inline</div>
          <div>Ctrl+Z / Ctrl+Shift+Z for Undo / Redo</div>
          <div>Arrow keys to nudge • Delete to remove</div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto p-4 space-y-5 text-xs">
      {/* Header & Quick Actions */}
      <div className="space-y-2.5 pb-3 border-b border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <input
            type="text"
            value={selected.frameName}
            onChange={(e) => onUpdateProp({ frameName: e.target.value }, false)}
            onBlur={() => onUpdateProp({}, true)}
            className="flex-1 min-w-0 rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5 text-xs font-semibold text-white focus:border-[#00e054] focus:outline-none"
          />
          <span className="rounded-md bg-slate-800 px-2 py-1 font-mono text-[10px] uppercase text-slate-400 shrink-0">
            {selected.frameRole}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onToggleVisible}
            className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 transition-colors ${
              selected.visible
                ? 'border-slate-800 bg-[#0b0f17] text-slate-300 hover:text-white'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
            title={selected.visible ? 'Hide' : 'Show'}
          >
            {selected.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleLock}
            className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 transition-colors ${
              selected.locked
                ? 'border-[#ff8000]/40 bg-[#ff8000]/15 text-[#ff8000]'
                : 'border-slate-800 bg-[#0b0f17] text-slate-300 hover:text-white'
            }`}
            title={selected.locked ? 'Unlock' : 'Lock'}
          >
            {selected.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onDuplicate}
            className="flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-slate-300 hover:text-white hover:border-slate-700"
            title="Duplicate"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/30"
            title="Delete"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Unified Story Card Inspector */}
      {selected.isStoryCard && selected.storyCard && (
        <div className="space-y-4 pb-4 border-b border-slate-800/80">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00e054]">
              Story Card Content
            </span>
            <button
              type="button"
              onClick={onUngroupStoryCard}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/70 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
              title="Split Story Card into separate editable layers"
            >
              <Ungroup className="w-3 h-3" /> Ungroup
            </button>
          </div>

          {/* Replace Poster & Avatar without moving card */}
          <div className="grid grid-cols-2 gap-2">
            <input
              ref={replaceInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                const file = e.target.files?.[0];
                if (file) onReplaceImage(file, 'poster');
                e.target.value = '';
              }}
            />
            <input
              ref={avatarUploadRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                const file = e.target.files?.[0];
                if (file) onReplaceImage(file, 'avatar');
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => replaceInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 py-2 text-[11px] font-medium text-white hover:bg-slate-800"
            >
              <Upload className="w-3 h-3 text-[#40bcf4]" />
              Poster
            </button>
            <button
              type="button"
              onClick={() => avatarUploadRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 py-2 text-[11px] font-medium text-white hover:bg-slate-800"
            >
              <Upload className="w-3 h-3 text-[#00e054]" />
              Avatar
            </button>
          </div>

          {/* Movie Title */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Movie Title</label>
            <input
              type="text"
              value={selected.storyCard.movieTitle}
              onChange={(e) => onUpdateStoryCard({ movieTitle: e.target.value }, false)}
              onBlur={() => onUpdateStoryCard({}, true)}
              className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-2 text-xs text-white focus:border-[#00e054] focus:outline-none"
            />
          </div>

          {/* Rating & Star Color */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] text-slate-400">Star Rating</label>
              <span className="font-mono text-xs font-bold text-[#00e054]">
                {selected.storyCard.rating.toFixed(1)} ★
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="5"
              step="0.5"
              value={selected.storyCard.rating}
              onChange={(e) => onUpdateStoryCard({ rating: Number(e.target.value) }, true)}
              className="w-full"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {['#00e054', '#f5c518', '#ff8000', '#40bcf4', '#ffffff', '#f43f5e'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateStoryCard({ starColor: c }, true)}
                  className={`h-5 w-5 rounded-full border-2 ${
                    selected.storyCard?.starColor === c ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={selected.storyCard.starColor}
                onChange={(e) => onUpdateStoryCard({ starColor: e.target.value }, true)}
                className="h-5 w-6 cursor-pointer bg-transparent border-0"
              />
            </div>
            <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={selected.storyCard.showEmptyStars}
                onChange={(e) => onUpdateStoryCard({ showEmptyStars: e.target.checked }, true)}
                className="accent-[#00e054]"
              />
              Show unlit background stars
            </label>
          </div>

          {/* Review Text */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Review Text</label>
            <textarea
              rows={3}
              value={selected.storyCard.reviewText}
              onChange={(e) =>
                onUpdateStoryCard(
                  { reviewText: e.target.value, showReview: e.target.value.trim().length > 0 },
                  false
                )
              }
              onBlur={() => onUpdateStoryCard({}, true)}
              placeholder="Add or edit your review..."
              className="w-full rounded-xl border border-slate-800 bg-[#0b0f17] p-2.5 text-xs text-white focus:border-[#00e054] focus:outline-none resize-y leading-relaxed"
            />
          </div>

          {/* Font & Text Color */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Font</label>
              <select
                value={selected.storyCard.fontFamily}
                onChange={(e) => onUpdateStoryCard({ fontFamily: e.target.value }, true)}
                className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2 py-1.5 text-xs text-white"
              >
                {STUDIO_FONTS.map((f) => (
                  <option key={f.family} value={f.family} className="bg-[#101622]">
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Text Color</label>
              <input
                type="color"
                value={selected.storyCard.textColor}
                onChange={(e) => onUpdateStoryCard({ textColor: e.target.value }, true)}
                className="h-8 w-full rounded bg-[#0b0f17] border border-slate-800 cursor-pointer"
              />
            </div>
          </div>

          {/* Title & Review sizes with thumb-friendly -/+ steppers */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>Title Size</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStoryCard(
                        { titleFontSize: Math.max(20, selected.storyCard!.titleFontSize - 3) },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-lg border border-slate-700 bg-[#0b0f17] flex items-center justify-center text-slate-200 hover:border-[#00e054] active:scale-95"
                    aria-label="Decrease title size"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-xs text-white w-10 text-center">
                    {selected.storyCard.titleFontSize}px
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStoryCard(
                        { titleFontSize: Math.min(72, selected.storyCard!.titleFontSize + 3) },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-lg border border-slate-700 bg-[#0b0f17] flex items-center justify-center text-slate-200 hover:border-[#00e054] active:scale-95"
                    aria-label="Increase title size"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="20"
                max="72"
                value={selected.storyCard.titleFontSize}
                onChange={(e) => onUpdateStoryCard({ titleFontSize: Number(e.target.value) }, true)}
                className="w-full h-2"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                <span>Review Size</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStoryCard(
                        { reviewFontSize: Math.max(16, selected.storyCard!.reviewFontSize - 3) },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-lg border border-slate-700 bg-[#0b0f17] flex items-center justify-center text-slate-200 hover:border-[#00e054] active:scale-95"
                    aria-label="Decrease review size"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-xs text-white w-10 text-center">
                    {selected.storyCard.reviewFontSize}px
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateStoryCard(
                        { reviewFontSize: Math.min(60, selected.storyCard!.reviewFontSize + 3) },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-lg border border-slate-700 bg-[#0b0f17] flex items-center justify-center text-slate-200 hover:border-[#00e054] active:scale-95"
                    aria-label="Increase review size"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min="16"
                max="60"
                value={selected.storyCard.reviewFontSize}
                onChange={(e) => onUpdateStoryCard({ reviewFontSize: Number(e.target.value) }, true)}
                className="w-full h-2"
              />
            </div>
          </div>

          {/* Visibility Toggles */}
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] text-slate-400">Included in Card</div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {[
                { key: 'showPoster' as const, label: 'Movie Poster' },
                { key: 'showAvatar' as const, label: 'Profile Pic' },
                { key: 'showUsername' as const, label: 'Username' },
                { key: 'showTitle' as const, label: 'Movie Title' },
                { key: 'showYear' as const, label: 'Release Year' },
                { key: 'showStars' as const, label: 'Star Rating' },
                { key: 'showBranding' as const, label: 'ON Letterboxd' },
                { key: 'showReview' as const, label: 'Review Text' },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      item.key === 'showPoster'
                        ? selected.storyCard?.showPoster !== false
                        : Boolean(selected.storyCard?.[item.key])
                    }
                    onChange={(e) => onUpdateStoryCard({ [item.key]: e.target.checked }, true)}
                    className="accent-[#00e054]"
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Replace Image for Poster or Avatar */}
      {(selected.frameRole === 'poster' || selected.frameRole === 'avatar') && (
        <div className="space-y-2 pb-3 border-b border-slate-800/80">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {selected.frameRole === 'poster' ? 'Poster Artwork' : 'Profile Picture'}
          </div>
          <input
            ref={replaceInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const file = e.target.files?.[0];
              if (file) onReplaceImage(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => replaceInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Upload className="w-3.5 h-3.5 text-[#00e054]" />
            Upload Replacement Image
          </button>
        </div>
      )}

      {/* Star Rating Controls */}
      {selected.isStars && (
        <div className="space-y-3 pb-4 border-b border-slate-800/80">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Star Rating
            </span>
            <span className="font-mono text-xs font-bold text-[#00e054]">
              {(selected.starRating ?? 4.5).toFixed(1)} ★
            </span>
          </div>
          <input
            type="range"
            min="0.5"
            max="5"
            step="0.5"
            value={selected.starRating ?? 4.5}
            onChange={(e) => onUpdateStars({ rating: Number(e.target.value) })}
            className="w-full"
          />

          <div className="space-y-1.5">
            <label className="text-[11px] text-slate-400">Star Color</label>
            <div className="flex flex-wrap items-center gap-1.5">
              {['#00e054', '#f5c518', '#ff8000', '#40bcf4', '#ffffff', '#f43f5e'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateStars({ starColor: c })}
                  className={`h-6 w-6 rounded-full border-2 ${
                    selected.starColor === c ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={selected.starColor || '#00e054'}
                onChange={(e) => onUpdateStars({ starColor: e.target.value })}
                className="h-6 w-7 cursor-pointer bg-transparent border-0"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-slate-400">Star Size</label>
              <input
                type="range"
                min="24"
                max="96"
                value={selected.starSize ?? 48}
                onChange={(e) => onUpdateStars({ starSize: Number(e.target.value) })}
                className="w-full mt-1"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400">Spacing</label>
              <input
                type="range"
                min="0"
                max="36"
                value={selected.starGap ?? 10}
                onChange={(e) => onUpdateStars({ starGap: Number(e.target.value) })}
                className="w-full mt-1"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={selected.showEmptyStars !== false}
              onChange={(e) => onUpdateStars({ showEmpty: e.target.checked })}
              className="accent-[#00e054]"
            />
            Show unlit background stars
          </label>
        </div>
      )}

      {/* Typography Controls */}
      {selected.isText && (
        <div className="space-y-3 pb-4 border-b border-slate-800/80">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Typography
          </div>

          <textarea
            rows={selected.frameRole === 'review' ? 4 : 2}
            value={selected.text || ''}
            onChange={(e) => onUpdateProp({ text: e.target.value }, false)}
            onBlur={() => onUpdateProp({}, true)}
            placeholder="Edit text..."
            className="w-full rounded-xl border border-slate-800 bg-[#0b0f17] p-2.5 text-xs text-white focus:border-[#00e054] focus:outline-none resize-y leading-relaxed"
          />

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Font Family</label>
            <select
              value={selected.fontFamily || 'DM Sans'}
              onChange={(e) => onUpdateProp({ fontFamily: e.target.value }, true)}
              className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-2 text-xs text-white focus:border-[#00e054] focus:outline-none"
            >
              {STUDIO_FONTS.map((f) => (
                <option key={f.family} value={f.family} className="bg-[#101622]">
                  {f.name} ({f.category})
                </option>
              ))}
            </select>
          </div>

          {/* Font size & style toggles */}
          <div className="grid grid-cols-2 gap-2 items-end">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Size ({Math.round(selected.fontSize || 32)}px)
              </label>
              <input
                type="number"
                min="12"
                max="260"
                value={Math.round(selected.fontSize || 32)}
                onChange={(e) => onUpdateProp({ fontSize: Math.max(10, Number(e.target.value)) }, true)}
                className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5 text-xs text-white font-mono"
              />
            </div>

            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateProp(
                    { fontWeight: selected.fontWeight === '700' || selected.fontWeight === 'bold' ? '400' : '700' },
                    true
                  )
                }
                className={`flex items-center justify-center rounded-lg border py-1.5 ${
                  selected.fontWeight === '700' || selected.fontWeight === 'bold'
                    ? 'border-[#00e054] bg-[#00e054]/15 text-[#00e054]'
                    : 'border-slate-800 bg-[#0b0f17] text-slate-300'
                }`}
                title="Bold"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateProp(
                    { fontStyle: selected.fontStyle === 'italic' ? 'normal' : 'italic' },
                    true
                  )
                }
                className={`flex items-center justify-center rounded-lg border py-1.5 ${
                  selected.fontStyle === 'italic'
                    ? 'border-[#00e054] bg-[#00e054]/15 text-[#00e054]'
                    : 'border-slate-800 bg-[#0b0f17] text-slate-300'
                }`}
                title="Italic"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onUpdateProp({ underline: !selected.underline }, true)}
                className={`flex items-center justify-center rounded-lg border py-1.5 ${
                  selected.underline
                    ? 'border-[#00e054] bg-[#00e054]/15 text-[#00e054]'
                    : 'border-slate-800 bg-[#0b0f17] text-slate-300'
                }`}
                title="Underline"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <input
            type="range"
            min="14"
            max="160"
            value={Math.min(160, Math.round(selected.fontSize || 32))}
            onChange={(e) => onUpdateProp({ fontSize: Number(e.target.value) }, false)}
            onMouseUp={() => onUpdateProp({}, true)}
            className="w-full"
          />

          {/* Text Alignment */}
          <div className="grid grid-cols-4 gap-1">
            {[
              { id: 'left', icon: AlignLeft },
              { id: 'center', icon: AlignCenter },
              { id: 'right', icon: AlignRight },
              { id: 'justify', icon: AlignJustify },
            ].map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateProp({ textAlign: id }, true)}
                className={`flex items-center justify-center rounded-lg border py-1.5 ${
                  selected.textAlign === id
                    ? 'border-[#00e054] bg-[#00e054]/15 text-[#00e054]'
                    : 'border-slate-800 bg-[#0b0f17] text-slate-400 hover:text-white'
                }`}
                title={`Align ${id}`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>

          {/* Line Height & Letter Spacing */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Line Height</span>
                <span className="font-mono">{(selected.lineHeight ?? 1.25).toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.8"
                max="2.2"
                step="0.05"
                value={selected.lineHeight ?? 1.25}
                onChange={(e) => onUpdateProp({ lineHeight: Number(e.target.value) }, false)}
                onMouseUp={() => onUpdateProp({}, true)}
                className="w-full"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Spacing</span>
                <span className="font-mono">{Math.round(selected.charSpacing ?? 0)}</span>
              </div>
              <input
                type="range"
                min="-40"
                max="400"
                step="10"
                value={selected.charSpacing ?? 0}
                onChange={(e) => onUpdateProp({ charSpacing: Number(e.target.value) }, false)}
                onMouseUp={() => onUpdateProp({}, true)}
                className="w-full"
              />
            </div>
          </div>

          {/* Text Color */}
          <div className="space-y-1.5">
            <label className="text-[11px] text-slate-400">Text Color</label>
            <div className="flex flex-wrap items-center gap-1.5">
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdateProp({ fill: c }, true)}
                  className={`h-5 w-5 rounded-full border ${
                    selected.fill?.toLowerCase() === c
                      ? 'border-[#00e054] scale-110'
                      : 'border-slate-700'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={selected.fill?.startsWith('#') ? selected.fill : '#ffffff'}
                onChange={(e) => onUpdateProp({ fill: e.target.value }, true)}
                className="h-6 w-7 cursor-pointer bg-transparent border-0"
              />
            </div>
          </div>

          {/* Text Shadow Toggle */}
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={Boolean(selected.hasShadow)}
              onChange={(e) => onUpdateProp({ toggleShadow: e.target.checked }, true)}
              className="accent-[#00e054]"
            />
            Cinematic Drop Shadow
          </label>
        </div>
      )}

      {/* Shape Appearance */}
      {selected.isShape && (
        <div className="space-y-3 pb-4 border-b border-slate-800/80">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Shape Style
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Fill Color</label>
              <input
                type="color"
                value={selected.fill?.startsWith('#') ? selected.fill : '#0f1726'}
                onChange={(e) => onUpdateProp({ fill: e.target.value }, true)}
                className="h-8 w-full rounded cursor-pointer bg-[#0b0f17] border border-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Border Color</label>
              <input
                type="color"
                value={selected.stroke?.startsWith('#') ? selected.stroke : '#ffffff'}
                onChange={(e) => onUpdateProp({ stroke: e.target.value }, true)}
                className="h-8 w-full rounded cursor-pointer bg-[#0b0f17] border border-slate-800"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Border Width</span>
                <span className="font-mono">{selected.strokeWidth ?? 0}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="14"
                value={selected.strokeWidth ?? 0}
                onChange={(e) => onUpdateProp({ strokeWidth: Number(e.target.value) }, true)}
                className="w-full"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Corners</span>
                <span className="font-mono">{selected.rx ?? 0}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="80"
                value={selected.rx ?? 0}
                onChange={(e) =>
                  onUpdateProp({ rx: Number(e.target.value), ry: Number(e.target.value) }, true)
                }
                className="w-full"
              />
            </div>
          </div>
        </div>
      )}

      {/* Transform: Exact Position, Size, Rotation, Opacity */}
      <div className="space-y-3 pb-4 border-b border-slate-800/80">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Position & Transform
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-slate-500 mb-1">X (px)</label>
            <input
              type="number"
              value={Math.round(selected.left)}
              onChange={(e) => onUpdateProp({ left: Number(e.target.value) }, true)}
              className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-500 mb-1">Y (px)</label>
            <input
              type="number"
              value={Math.round(selected.top)}
              onChange={(e) => onUpdateProp({ top: Number(e.target.value) }, true)}
              className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-500 mb-1">Width (px)</label>
            <input
              type="number"
              min="10"
              value={Math.round(selected.width)}
              onChange={(e) => onUpdateProp({ targetWidth: Math.max(10, Number(e.target.value)) }, true)}
              className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[10px] text-slate-500 mb-1">Height (px)</label>
            <input
              type="number"
              min="10"
              value={Math.round(selected.height)}
              onChange={(e) => onUpdateProp({ targetHeight: Math.max(10, Number(e.target.value)) }, true)}
              className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
        </div>

        {/* Scale Slider + Stepper Buttons (easy thumb resize on mobile) */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
            <span>Scale / Size</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateProp(
                    { uniformScale: Math.max(0.35, (selected.scalePct - 10) / 100) },
                    true
                  )
                }
                className="h-7 w-7 rounded-lg border border-slate-700 bg-[#0b0f17] flex items-center justify-center text-slate-200 hover:border-[#00e054] active:scale-95"
                aria-label="Scale down"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-xs text-slate-200 w-10 text-center">
                {Math.round(selected.scalePct)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateProp(
                    { uniformScale: Math.min(1.65, (selected.scalePct + 10) / 100) },
                    true
                  )
                }
                className="h-7 w-7 rounded-lg border border-slate-700 bg-[#0b0f17] flex items-center justify-center text-slate-200 hover:border-[#00e054] active:scale-95"
                aria-label="Scale up"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <input
            type="range"
            min="35"
            max="165"
            value={Math.max(35, Math.min(165, Math.round(selected.scalePct)))}
            onChange={(e) => onUpdateProp({ uniformScale: Number(e.target.value) / 100 }, false)}
            onMouseUp={() => onUpdateProp({}, true)}
            onTouchEnd={() => onUpdateProp({}, true)}
            className="w-full h-2"
          />
        </div>

        {/* Rotation */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span>Rotation</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-slate-200">{Math.round(selected.angle)}°</span>
              {Math.round(selected.angle) !== 0 && (
                <button
                  type="button"
                  onClick={() => onUpdateProp({ angle: 0 }, true)}
                  className="text-slate-500 hover:text-[#00e054]"
                  title="Reset rotation"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min="-180"
            max="180"
            value={Math.round(selected.angle > 180 ? selected.angle - 360 : selected.angle)}
            onChange={(e) => onUpdateProp({ angle: Number(e.target.value) }, false)}
            onMouseUp={() => onUpdateProp({}, true)}
            className="w-full"
          />
        </div>

        {/* Opacity */}
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
            <span>Opacity</span>
            <span className="font-mono text-slate-200">{Math.round(selected.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(selected.opacity * 100)}
            onChange={(e) => onUpdateProp({ opacity: Number(e.target.value) / 100 }, false)}
            onMouseUp={() => onUpdateProp({}, true)}
            className="w-full"
          />
        </div>
      </div>

      {/* Align & Order */}
      <div className="space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Align to Canvas & Order
        </div>

        <div className="grid grid-cols-6 gap-1">
          {[
            { id: 'left' as const, icon: AlignStartVertical, title: 'Align Left' },
            { id: 'centerH' as const, icon: AlignCenterVertical, title: 'Center Horizontally' },
            { id: 'right' as const, icon: AlignEndVertical, title: 'Align Right' },
            { id: 'top' as const, icon: AlignStartHorizontal, title: 'Align Top' },
            { id: 'centerV' as const, icon: AlignCenterHorizontal, title: 'Center Vertically' },
            { id: 'bottom' as const, icon: AlignEndHorizontal, title: 'Align Bottom' },
          ].map(({ id, icon: Icon, title }) => (
            <button
              key={id}
              type="button"
              onClick={() => onAlign(id)}
              className="flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-slate-300 hover:text-white hover:border-slate-700"
              title={title}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onBringToFront}
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] text-slate-300 hover:text-white"
            title="Bring to Front"
          >
            <ArrowUpToLine className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onSendToBack}
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] text-slate-300 hover:text-white"
            title="Send to Back"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFlip('x')}
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] text-slate-300 hover:text-white"
            title="Flip Horizontal"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onFlip('y')}
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] text-slate-300 hover:text-white"
            title="Flip Vertical"
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
