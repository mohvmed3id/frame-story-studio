import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusSquare,
  Film,
  BookOpen,
  Layers,
  Upload,
  Search,
  Loader2,
  Image as ImageIcon,
  User,
  AtSign,
  Heading,
  Calendar,
  Star,
  Quote,
  Sparkles,
  Type,
  Minus,
  Square,
  Clapperboard,
  AlertCircle,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Rows3,
  Shuffle,
  X,
  Link2,
  ClipboardPaste,
} from 'lucide-react';
import { GRADIENT_PRESETS } from '../../lib/fabricHelpers';
import { api } from '../../lib/api';
import { LayersPanel } from './LayersPanel';
import { StarDisplay } from '../StarDisplay';
import type {
  EditorLayerItem,
  LetterboxdReview,
  StoryBackgroundConfig,
  TmdbMovieDetail,
  TmdbMovieSummary,
  TmdbStatus,
} from '../../types';

export type SidebarTab = 'background' | 'elements' | 'tmdb' | 'reviews' | 'layers';

export type StoryToggleKey =
  | 'showPoster'
  | 'showAvatar'
  | 'showUsername'
  | 'showTitle'
  | 'showYear'
  | 'showStars'
  | 'showBranding'
  | 'showReview';

export type StoryElementVisibility = Record<StoryToggleKey, boolean>;

interface LeftSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  onAlignStack: (anchor: 'left' | 'center' | 'right') => void;
  elementVisibility: StoryElementVisibility;
  onToggleStoryElement: (key: StoryToggleKey) => void;
  onAddElement: (
    kind:
      | 'custom-text'
      | 'divider'
      | 'quote-mark'
      | 'glass-card'
      | 'film-strip'
      | 'corner-frame'
      | 'pill-badge'
  ) => void;
  background: StoryBackgroundConfig;
  onBackgroundChange: (next: StoryBackgroundConfig, commitHistory?: boolean) => void;
  onUploadBackground: (file: File, tripleSlotIndex?: number) => void;
  onApplyBackdropUrl: (url: string, tripleSlotIndex?: number) => Promise<void>;
  onUploadPoster: (file: File) => void;
  onApplyPosterUrl: (url: string) => Promise<void>;
  pasteTarget: 'backdrop' | 'poster';
  onPasteTargetChange: (target: 'backdrop' | 'poster') => void;
  activeTripleSlot: 0 | 1 | 2;
  onActiveTripleSlotChange: (slot: 0 | 1 | 2) => void;
  currentPosterUrl: string | null;
  tmdbStatus: TmdbStatus | null;
  loadedMovie: TmdbMovieDetail | null;
  onSelectTmdbMovie: (movieId: number) => void;
  onApplyMoviePoster: (url: string) => void;
  onApplyMovieBackdrop: (url: string, tripleSlotIndex?: number) => void;
  onAddMovieCredits: (label: string, text: string) => void;
  reviews: LetterboxdReview[];
  onApplyReview: (review: LetterboxdReview) => void;
  // Layers
  layers: EditorLayerItem[];
  selectedFrameId: string | null;
  onSelectLayer: (id: string) => void;
  onRenameLayer: (id: string, name: string) => void;
  onToggleVisible: (id: string) => void;
  onToggleLock: (id: string) => void;
  onMoveLayerUp: (id: string) => void;
  onMoveLayerDown: (id: string) => void;
  onReorderLayers: (fromId: string, toId: string) => void;
  onDeleteLayer: (id: string) => void;
  hideRail?: boolean;
}

const RAIL_ITEMS: Array<{ id: SidebarTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'background', label: 'Backdrop', icon: ImageIcon },
  { id: 'elements', label: 'Elements', icon: PlusSquare },
  { id: 'tmdb', label: 'TMDB', icon: Film },
  { id: 'reviews', label: 'Reviews', icon: BookOpen },
  { id: 'layers', label: 'Layers', icon: Layers },
];

export function LeftSidebar(props: LeftSidebarProps) {
  const {
    activeTab,
    onTabChange,
    onAlignStack,
    elementVisibility,
    onToggleStoryElement,
    onAddElement,
    background,
    onBackgroundChange,
    onUploadBackground,
    onApplyBackdropUrl,
    onUploadPoster,
    onApplyPosterUrl,
    pasteTarget,
    onPasteTargetChange,
    activeTripleSlot,
    onActiveTripleSlotChange,
    currentPosterUrl,
    tmdbStatus,
    loadedMovie,
    onSelectTmdbMovie,
    onApplyMoviePoster,
    onApplyMovieBackdrop,
    onAddMovieCredits,
    reviews,
    onApplyReview,
  } = props;

  const bgUploadRef = useRef<HTMLInputElement>(null);
  const tripleSlotUploadRef = useRef<HTMLInputElement>(null);
  const posterUploadRef = useRef<HTMLInputElement>(null);
  const [uploadTargetSlot, setUploadTargetSlot] = useState<0 | 1 | 2>(0);
  const [backdropUrlInput, setBackdropUrlInput] = useState('');
  const [posterUrlInput, setPosterUrlInput] = useState('');
  const [applyingBgUrl, setApplyingBgUrl] = useState(false);
  const [applyingPosterUrl, setApplyingPosterUrl] = useState(false);
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbResults, setTmdbResults] = useState<TmdbMovieSummary[]>([]);
  const [tmdbSearching, setTmdbSearching] = useState(false);
  const [tmdbError, setTmdbError] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState('');
  const [posterLangFilter, setPosterLangFilter] = useState<'all' | 'textless' | 'en' | 'intl'>('all');
  const [posterLimit, setPosterLimit] = useState(24);
  const [backdropLimit, setBackdropLimit] = useState(16);

  const handleTmdbSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tmdbQuery.trim()) return;
    setTmdbSearching(true);
    setTmdbError(null);
    try {
      const data = await api.searchTmdb(tmdbQuery.trim());
      setTmdbResults(data.results);
    } catch (err) {
      setTmdbError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setTmdbSearching(false);
    }
  };

  const handleSwitchToTriple = () => {
    const existing = background.tripleImages || [null, null, null];
    const movieStills = (loadedMovie?.backdrops || []).map((b) => b.fullUrl).filter(Boolean) as string[];
    const filled: [string | null, string | null, string | null] = [
      existing[0] || background.imageUrl || movieStills[0] || null,
      existing[1] || movieStills[1] || movieStills[0] || null,
      existing[2] || movieStills[2] || movieStills[1] || null,
    ];
    onBackgroundChange(
      {
        ...background,
        type: 'triple',
        tripleImages: filled,
        triplePanX: background.triplePanX || [50, 50, 50],
        tripleGap: background.tripleGap ?? 6,
        imageBlur: 0,
        overlayOpacity: background.overlayOpacity > 0.3 ? 0.12 : background.overlayOpacity,
      },
      true
    );
  };

  const handleAutoFillTriple = () => {
    const movieStills = (loadedMovie?.backdrops || []).map((b) => b.fullUrl).filter(Boolean) as string[];
    if (movieStills.length === 0) return;
    // Pick 3 distinct stills (shuffled if > 3 so user can re-roll combinations!)
    const pool = [...movieStills];
    if (pool.length > 3) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }
    onBackgroundChange(
      {
        ...background,
        type: 'triple',
        tripleImages: [pool[0] || null, pool[1] || pool[0] || null, pool[2] || pool[0] || null],
        triplePanX: [50, 50, 50],
      },
      true
    );
  };

  const handlePickBackdrop = (url: string) => {
    if (background.type === 'triple') {
      onApplyMovieBackdrop(url, activeTripleSlot);
      // Advance smoothly to next slot so picking 3 stills takes 3 effortless clicks!
      onActiveTripleSlotChange(((activeTripleSlot + 1) % 3) as 0 | 1 | 2);
    } else {
      onApplyMovieBackdrop(url);
    }
  };

  const handleSubmitBackdropUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = backdropUrlInput.trim();
    if (!val) return;
    setApplyingBgUrl(true);
    try {
      await onApplyBackdropUrl(val, background.type === 'triple' ? activeTripleSlot : undefined);
      setBackdropUrlInput('');
      if (background.type === 'triple') {
        onActiveTripleSlotChange(((activeTripleSlot + 1) % 3) as 0 | 1 | 2);
      }
    } finally {
      setApplyingBgUrl(false);
    }
  };

  const handleSubmitPosterUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = posterUrlInput.trim();
    if (!val) return;
    setApplyingPosterUrl(true);
    try {
      await onApplyPosterUrl(val);
      setPosterUrlInput('');
    } finally {
      setApplyingPosterUrl(false);
    }
  };

  const handleClipboardButton = async (target: 'backdrop' | 'poster') => {
    onPasteTargetChange(target);
    try {
      if (navigator.clipboard && 'read' in navigator.clipboard) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const ext = imgType.split('/')[1] || 'png';
            const file = new File([blob], `pasted.${ext}`, { type: imgType });
            if (target === 'poster') {
              onUploadPoster(file);
            } else {
              onUploadBackground(file, background.type === 'triple' ? activeTripleSlot : undefined);
            }
            return;
          }
        }
      }
      if (navigator.clipboard && 'readText' in navigator.clipboard) {
        const text = (await navigator.clipboard.readText()).trim();
        if (text && /^https?:\/\//i.test(text)) {
          if (target === 'poster') {
            await onApplyPosterUrl(text);
          } else {
            await onApplyBackdropUrl(text, background.type === 'triple' ? activeTripleSlot : undefined);
          }
          return;
        }
      }
    } catch {
      // Browser may require direct Ctrl+V shortcut
    }
    alert(`Press Ctrl+V anywhere in the editor to paste an image or URL into ${target === 'poster' ? 'Movie Poster' : 'Movie Backdrop'}.`);
  };

  const tripleImages = background.tripleImages || [null, null, null];
  const triplePanX = background.triplePanX || [50, 50, 50];

  const filteredPosters = (loadedMovie?.posters || []).filter((p) => {
    if (posterLangFilter === 'textless') return !p.lang;
    if (posterLangFilter === 'en') return p.lang === 'en';
    if (posterLangFilter === 'intl') return Boolean(p.lang && p.lang !== 'en');
    return true;
  });

  const filteredReviews = reviewFilter.trim()
    ? reviews.filter(
        (r) =>
          r.title.toLowerCase().includes(reviewFilter.toLowerCase()) ||
          r.reviewText.toLowerCase().includes(reviewFilter.toLowerCase())
      )
    : reviews;

  return (
    <div className={`flex h-full bg-[#0d131f] ${props.hideRail ? 'w-full' : 'border-r border-slate-800/90'}`}>
      {/* Vertical Icon Rail (Desktop only) */}
      {!props.hideRail && (
        <div className="w-16 shrink-0 border-r border-slate-800/80 bg-[#0a0f18] flex flex-col items-center py-2.5 gap-1">
          {RAIL_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`w-13 py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition-all ${
                  active
                    ? 'bg-[#00e054]/15 text-[#00e054] border border-[#00e054]/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Drawer Content */}
      <div className={`${props.hideRail ? 'w-full' : 'w-72'} overflow-y-auto p-4 space-y-5`}>
        {/* TAB 1: BACKDROP & POSTER (Single / 3-Frame Collage + TMDB + Custom Uploads) */}
        {activeTab === 'background' && (
          <div className="space-y-5 text-xs">
            {/* Backdrop Layout Mode Switcher: Single vs Instagram 3-Frame Collage */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Backdrop Layout
              </div>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-[#0b0f17] p-1">
                <button
                  type="button"
                  onClick={() =>
                    onBackgroundChange(
                      {
                        ...background,
                        type: background.imageUrl ? 'image' : 'gradient',
                      },
                      true
                    )
                  }
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-semibold transition-all ${
                    background.type !== 'triple'
                      ? 'bg-[#00e054] text-[#051209]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Single Still
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToTriple}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-semibold transition-all ${
                    background.type === 'triple'
                      ? 'bg-[#00e054] text-[#051209]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Rows3 className="w-3.5 h-3.5" />
                  3-Frame Grid
                </button>
              </div>
            </div>

            {/* TRIPLE 3-PANEL SLOT PICKER */}
            {background.type === 'triple' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00e054]">
                    3 Backdrop Frames
                  </span>
                  {loadedMovie && loadedMovie.backdrops.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAutoFillTriple}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] font-medium text-slate-200 hover:border-[#00e054]/60 hover:text-white"
                      title="Fill all 3 frames from TMDB backdrops"
                    >
                      <Shuffle className="w-3 h-3 text-[#00e054]" />
                      Shuffle 3
                    </button>
                  )}
                </div>

                <input
                  ref={tripleSlotUploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadBackground(file, uploadTargetSlot);
                    e.target.value = '';
                  }}
                />

                <div className="space-y-2">
                  {(['Top Frame', 'Middle Frame', 'Bottom Frame'] as const).map((label, idx) => {
                    const slotIdx = idx as 0 | 1 | 2;
                    const active = activeTripleSlot === slotIdx;
                    const imgUrl = tripleImages[slotIdx];
                    return (
                      <div
                        key={label}
                        onClick={() => {
                          onActiveTripleSlotChange(slotIdx);
                          onPasteTargetChange('backdrop');
                        }}
                        className={`cursor-pointer flex items-center gap-2.5 rounded-xl border p-2 transition-all ${
                          active
                            ? 'border-[#00e054] bg-[#00e054]/10'
                            : 'border-slate-800 bg-[#0b0f17] hover:border-slate-700'
                        }`}
                      >
                        <div className="h-11 w-16 rounded-md overflow-hidden bg-slate-900 border border-white/10 shrink-0 flex items-center justify-center">
                          {imgUrl ? (
                            <img src={imgUrl} alt={label} className="h-full w-full object-cover" />
                          ) : (
                            <span className="font-mono text-[10px] text-slate-500">#{idx + 1}</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold text-white">{label}</span>
                            {active && (
                              <span className="rounded bg-[#00e054]/20 px-1.5 py-0.5 font-mono text-[9px] text-[#00e054]">
                                ACTIVE
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {imgUrl ? 'Click TMDB still or upload to swap' : 'Select a TMDB still or upload'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => {
                              setUploadTargetSlot(slotIdx);
                              onActiveTripleSlotChange(slotIdx);
                              tripleSlotUploadRef.current?.click();
                            }}
                            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:border-[#00e054] hover:text-[#00e054]"
                            title={`Upload image for ${label}`}
                          >
                            <Upload className="w-3.5 h-3.5" />
                          </button>
                          {imgUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                const next: [string | null, string | null, string | null] = [
                                  ...tripleImages,
                                ] as [string | null, string | null, string | null];
                                next[slotIdx] = null;
                                onBackgroundChange({ ...background, tripleImages: next }, true);
                              }}
                              className="rounded-lg border border-slate-800 p-1.5 text-slate-500 hover:text-rose-400"
                              title="Clear frame"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Select a frame above, click a TMDB still, upload, or paste a link / <kbd className="font-mono text-slate-200">Ctrl+V</kbd> image.
                </p>

                <form onSubmit={handleSubmitBackdropUrl} className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={backdropUrlInput}
                      onFocus={() => onPasteTargetChange('backdrop')}
                      onPaste={(e) => {
                        const imgFile = Array.from(e.clipboardData.files).find((f) =>
                          f.type.startsWith('image/')
                        );
                        if (imgFile) {
                          e.preventDefault();
                          onUploadBackground(imgFile, activeTripleSlot);
                        }
                      }}
                      onChange={(e) => setBackdropUrlInput(e.target.value)}
                      placeholder={`Paste Frame ${activeTripleSlot + 1} URL...`}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] pl-8 pr-2 py-1.5 text-[11px] text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={applyingBgUrl || !backdropUrlInput.trim()}
                    className="rounded-lg bg-[#00e054] px-2.5 py-1.5 text-[11px] font-semibold text-[#051209] disabled:opacity-40"
                  >
                    {applyingBgUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Set'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClipboardButton('backdrop')}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-slate-200 hover:border-[#00e054] hover:text-[#00e054]"
                    title="Paste copied image or URL from clipboard"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            ) : (
              /* SINGLE BACKDROP UPLOAD + URL / PASTE */
              <div className="space-y-2">
                <input
                  ref={bgUploadRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onUploadBackground(file);
                    e.target.value = '';
                  }}
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onPasteTargetChange('backdrop');
                      bgUploadRef.current?.click();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#00e054]/45 bg-[#00e054]/8 py-2.5 text-xs font-semibold text-[#7df5a8] hover:bg-[#00e054]/15 hover:border-[#00e054] transition-all"
                  >
                    <Upload className="w-4 h-4 text-[#00e054]" />
                    Upload Backdrop
                  </button>
                  <button
                    type="button"
                    onClick={() => handleClipboardButton('backdrop')}
                    className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2.5 text-[11px] font-medium transition-all ${
                      pasteTarget === 'backdrop'
                        ? 'border-[#00e054] bg-[#00e054]/15 text-[#00e054]'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-[#00e054]'
                    }`}
                    title="Paste copied image or URL into Backdrop (Ctrl+V)"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    Paste
                  </button>
                </div>

                <form onSubmit={handleSubmitBackdropUrl} className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={backdropUrlInput}
                      onFocus={() => onPasteTargetChange('backdrop')}
                      onPaste={(e) => {
                        const imgFile = Array.from(e.clipboardData.files).find((f) =>
                          f.type.startsWith('image/')
                        );
                        if (imgFile) {
                          e.preventDefault();
                          onUploadBackground(imgFile);
                        }
                      }}
                      onChange={(e) => setBackdropUrlInput(e.target.value)}
                      placeholder="Paste backdrop image URL..."
                      className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] pl-8 pr-2 py-1.5 text-[11px] text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={applyingBgUrl || !backdropUrlInput.trim()}
                    className="rounded-lg bg-[#00e054] px-2.5 py-1.5 text-[11px] font-semibold text-[#051209] disabled:opacity-40"
                  >
                    {applyingBgUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Set'}
                  </button>
                </form>

                {currentPosterUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onBackgroundChange(
                        {
                          ...background,
                          type: 'image',
                          imageUrl: currentPosterUrl,
                          imageBlur: 18,
                          overlayOpacity: 0.42,
                          vignette: true,
                        },
                        true
                      )
                    }
                    className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] text-slate-300 hover:border-slate-700 hover:text-white transition-colors"
                  >
                    Use Current Poster as Blurred Backdrop
                  </button>
                )}
              </div>
            )}

            {/* Movie Poster Swap / Upload / URL / Paste */}
            <div className="space-y-2 pt-3 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Movie Poster
                </span>
                <span className="text-[10px] text-slate-500 font-mono">
                  Ctrl+V → {pasteTarget === 'poster' ? 'Poster' : 'Backdrop'}
                </span>
              </div>
              <input
                ref={posterUploadRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadPoster(file);
                  e.target.value = '';
                }}
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onPasteTargetChange('poster');
                    posterUploadRef.current?.click();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#40bcf4]/45 bg-[#40bcf4]/8 py-2.5 text-xs font-semibold text-[#9be0fc] hover:bg-[#40bcf4]/15 hover:border-[#40bcf4] transition-all"
                >
                  <ImageIcon className="w-4 h-4 text-[#40bcf4]" />
                  Upload Poster
                </button>
                <button
                  type="button"
                  onClick={() => handleClipboardButton('poster')}
                  className={`inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-2.5 text-[11px] font-medium transition-all ${
                    pasteTarget === 'poster'
                      ? 'border-[#40bcf4] bg-[#40bcf4]/15 text-[#40bcf4]'
                      : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-[#40bcf4]'
                  }`}
                  title="Paste copied image or URL into Movie Poster (Ctrl+V)"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Paste
                </button>
              </div>

              <form onSubmit={handleSubmitPosterUrl} className="flex gap-1.5">
                <div className="relative flex-1">
                  <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={posterUrlInput}
                    onFocus={() => onPasteTargetChange('poster')}
                    onPaste={(e) => {
                      const imgFile = Array.from(e.clipboardData.files).find((f) =>
                        f.type.startsWith('image/')
                      );
                      if (imgFile) {
                        e.preventDefault();
                        onUploadPoster(imgFile);
                      }
                    }}
                    onChange={(e) => setPosterUrlInput(e.target.value)}
                    placeholder="Paste poster image URL..."
                    className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] pl-8 pr-2 py-1.5 text-[11px] text-white placeholder-slate-500 focus:border-[#40bcf4] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={applyingPosterUrl || !posterUrlInput.trim()}
                  className="rounded-lg bg-[#40bcf4] px-2.5 py-1.5 text-[11px] font-semibold text-[#04111a] disabled:opacity-40"
                >
                  {applyingPosterUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Set'}
                </button>
              </form>

              {loadedMovie && loadedMovie.posters.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">
                      TMDB Posters ({filteredPosters.length})
                    </span>
                    <div className="flex items-center gap-1">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'textless', label: 'Clean' },
                          { id: 'en', label: 'EN' },
                          { id: 'intl', label: 'Intl' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setPosterLangFilter(f.id);
                            setPosterLimit(24);
                          }}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                            posterLangFilter === f.id
                              ? 'bg-[#40bcf4]/20 text-[#40bcf4]'
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 max-h-64 overflow-y-auto pr-1">
                    {filteredPosters.slice(0, posterLimit).map((p) => (
                      <button
                        key={p.filePath}
                        type="button"
                        onClick={() => p.fullUrl && onApplyMoviePoster(p.fullUrl)}
                        className={`aspect-[2/3] rounded-md overflow-hidden border-2 bg-slate-900 transition-all ${
                          currentPosterUrl === p.fullUrl
                            ? 'border-[#40bcf4]'
                            : 'border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        {p.thumbUrl && (
                          <img
                            src={p.thumbUrl}
                            alt="Poster option"
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                  {filteredPosters.length > posterLimit && (
                    <button
                      type="button"
                      onClick={() => setPosterLimit((n) => n + 36)}
                      className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] font-medium text-[#40bcf4] hover:border-[#40bcf4]/50"
                    >
                      Load more posters ({filteredPosters.length - posterLimit} remaining)
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* TMDB Film Backdrops (Inline Search + Loaded Movie Stills) */}
            <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  From TMDB
                </span>
                {tmdbStatus && !tmdbStatus.configured && (
                  <Link to="/settings" className="text-[11px] text-amber-400 hover:underline">
                    Connect Key →
                  </Link>
                )}
              </div>

              {tmdbStatus?.configured ? (
                <>
                  <form onSubmit={handleTmdbSearch} className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={tmdbQuery}
                        onChange={(e) => setTmdbQuery(e.target.value)}
                        placeholder="Search movie for backdrops..."
                        className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] pl-8 pr-2.5 py-2 text-xs text-white focus:border-[#00e054] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={tmdbSearching || !tmdbQuery.trim()}
                      className="rounded-lg bg-[#00e054] px-3 py-2 font-semibold text-[#051209] disabled:opacity-40"
                    >
                      {tmdbSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Go'}
                    </button>
                  </form>

                  {tmdbResults.length > 0 && (
                    <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                      {tmdbResults.slice(0, 6).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onSelectTmdbMovie(m.id)}
                          className="w-full flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0b0f17] p-1.5 hover:border-[#00e054]/50 text-left"
                        >
                          {m.backdropUrl || m.posterUrl ? (
                            <img
                              src={m.backdropUrl || m.posterUrl || ''}
                              alt={m.title}
                              className="h-8 w-12 rounded object-cover shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-12 rounded bg-slate-800 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-white truncate">{m.title}</div>
                            <div className="text-[10px] text-slate-400">{m.releaseYear}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {loadedMovie && loadedMovie.backdrops.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] text-slate-400 truncate">
                        {loadedMovie.title} Stills ({loadedMovie.backdrops.length})
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                        {loadedMovie.backdrops.slice(0, backdropLimit).map((b) => (
                          <button
                            key={b.filePath}
                            type="button"
                            onClick={() => b.fullUrl && handlePickBackdrop(b.fullUrl)}
                            className={`aspect-video rounded-lg overflow-hidden border-2 bg-slate-900 transition-all ${
                              (background.type === 'image' && background.imageUrl === b.fullUrl) ||
                              (background.type === 'triple' && tripleImages.includes(b.fullUrl))
                                ? 'border-[#00e054]'
                                : 'border-slate-800 hover:border-slate-600'
                            }`}
                          >
                            {b.thumbUrl && (
                              <img
                                src={b.thumbUrl}
                                alt="Backdrop"
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            )}
                          </button>
                        ))}
                      </div>
                      {loadedMovie.backdrops.length > backdropLimit && (
                        <button
                          type="button"
                          onClick={() => setBackdropLimit((n) => n + 24)}
                          className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] font-medium text-[#00e054] hover:border-[#00e054]/50"
                        >
                          Load more backdrops ({loadedMovie.backdrops.length - backdropLimit} remaining)
                        </button>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3 text-[11px] text-slate-400 leading-relaxed">
                  Add your TMDB key in <Link to="/settings" className="text-[#40bcf4] hover:underline">Settings</Link> to automatically browse & pick official movie stills, or upload any backdrop image above.
                </div>
              )}
            </div>

            {/* Backdrop Framing & Lighting Controls */}
            {((background.type === 'image' && background.imageUrl) || background.type === 'triple') && (
              <div className="space-y-3 pt-3 border-t border-slate-800/80">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Backdrop Framing & Tone
                </div>

                {background.type === 'triple' ? (
                  <>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Frame {activeTripleSlot + 1} Pan Left / Right</span>
                        <span className="font-mono">{Math.round(triplePanX[activeTripleSlot] ?? 50)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={triplePanX[activeTripleSlot] ?? 50}
                        onChange={(e) => {
                          const nextPan: [number, number, number] = [...triplePanX] as [number, number, number];
                          nextPan[activeTripleSlot] = Number(e.target.value);
                          onBackgroundChange({ ...background, triplePanX: nextPan }, false);
                        }}
                        onMouseUp={() => onBackgroundChange(background, true)}
                        className="w-full"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                        <span>Divider Gap</span>
                        <span className="font-mono">{background.tripleGap ?? 6}px</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="24"
                        value={background.tripleGap ?? 6}
                        onChange={(e) =>
                          onBackgroundChange({ ...background, tripleGap: Number(e.target.value) }, false)
                        }
                        onMouseUp={() => onBackgroundChange(background, true)}
                        className="w-full"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                      <span>Pan Left / Right</span>
                      <span className="font-mono">{Math.round(background.imagePositionX ?? 50)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={background.imagePositionX ?? 50}
                      onChange={(e) =>
                        onBackgroundChange({ ...background, imagePositionX: Number(e.target.value) }, false)
                      }
                      onMouseUp={() => onBackgroundChange(background, true)}
                      className="w-full"
                    />
                  </div>
                )}

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Dark Dim Overlay</span>
                    <span className="font-mono">{Math.round(background.overlayOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="85"
                    value={Math.round(background.overlayOpacity * 100)}
                    onChange={(e) =>
                      onBackgroundChange(
                        { ...background, overlayOpacity: Number(e.target.value) / 100 },
                        false
                      )
                    }
                    onMouseUp={() => onBackgroundChange(background, true)}
                    className="w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                    <span>Soft Blur</span>
                    <span className="font-mono">{background.imageBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="28"
                    value={background.imageBlur}
                    onChange={(e) =>
                      onBackgroundChange({ ...background, imageBlur: Number(e.target.value) }, false)
                    }
                    onMouseUp={() => onBackgroundChange(background, true)}
                    className="w-full"
                  />
                </div>

                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={background.vignette}
                    onChange={(e) =>
                      onBackgroundChange({ ...background, vignette: e.target.checked }, true)
                    }
                    className="accent-[#00e054]"
                  />
                  Subtle Edge Vignette
                </label>
              </div>
            )}

            {/* Quick Poster Stack Side Alignment */}
            <div className="space-y-2 pt-3 border-t border-slate-800/80">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Card Position on Backdrop
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'left' as const, label: 'Left', icon: AlignLeft },
                  { id: 'center' as const, label: 'Center', icon: AlignCenter },
                  { id: 'right' as const, label: 'Right', icon: AlignRight },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onAlignStack(id)}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-800 bg-[#0b0f17] py-2 text-[11px] font-medium text-slate-300 hover:border-[#00e054]/50 hover:text-white transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#00e054]" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Fallback Dark Gradients / Solid */}
            <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Or Dark Gradient
                </span>
                <input
                  type="color"
                  title="Pick solid background color"
                  value={background.solidColor}
                  onChange={(e) =>
                    onBackgroundChange(
                      { ...background, type: 'solid', solidColor: e.target.value },
                      true
                    )
                  }
                  className="h-5 w-6 rounded cursor-pointer bg-transparent border-0"
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {GRADIENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onBackgroundChange(
                        {
                          ...background,
                          type: 'gradient',
                          gradientId: preset.id,
                          colorStart: preset.colorStart,
                          colorMid: preset.colorMid,
                          colorEnd: preset.colorEnd,
                          angle: preset.angle,
                        },
                        true
                      )
                    }
                    title={preset.name}
                    className={`h-8 rounded-lg border-2 transition-all ${
                      background.type === 'gradient' && background.gradientId === preset.id
                        ? 'border-[#00e054]'
                        : 'border-slate-800 hover:border-slate-600'
                    }`}
                    style={{
                      background: `linear-gradient(${preset.angle}deg, ${preset.colorStart}, ${preset.colorEnd})`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ELEMENTS (ON/OFF Visibility Toggles + Extras) */}
        {activeTab === 'elements' && (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Story Elements
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Toggle elements ON or OFF on your Story card
                </p>
              </div>

              <div className="space-y-1.5">
                {[
                  { key: 'showPoster' as const, label: 'Movie Poster', icon: ImageIcon },
                  { key: 'showAvatar' as const, label: 'Profile Picture', icon: User },
                  { key: 'showUsername' as const, label: 'Username (@handle)', icon: AtSign },
                  { key: 'showTitle' as const, label: 'Movie Title', icon: Heading },
                  { key: 'showYear' as const, label: 'Release Year', icon: Calendar },
                  { key: 'showStars' as const, label: 'Star Rating', icon: Star },
                  { key: 'showBranding' as const, label: 'ON Letterboxd', icon: Sparkles },
                  { key: 'showReview' as const, label: 'Review Text', icon: Quote },
                ].map(({ key, label, icon: Icon }) => {
                  const isOn = elementVisibility[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      role="switch"
                      aria-checked={isOn}
                      onClick={() => onToggleStoryElement(key)}
                      className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                        isOn
                          ? 'border-[#00e054]/35 bg-[#00e054]/8 text-white'
                          : 'border-slate-800 bg-[#0b0f17]/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isOn ? 'text-[#00e054]' : 'text-slate-500'
                          }`}
                        />
                        <span className="text-xs font-medium truncate">{label}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-[10px] font-semibold uppercase ${
                            isOn ? 'text-[#00e054]' : 'text-slate-500'
                          }`}
                        >
                          {isOn ? 'ON' : 'OFF'}
                        </span>
                        <span
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                            isOn ? 'bg-[#00e054]' : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                              isOn ? 'translate-x-[18px]' : 'translate-x-[3px]'
                            }`}
                          />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-slate-800/80">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Add Extra Elements
              </h3>
              <button
                type="button"
                onClick={() => onAddElement('custom-text')}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-[#101622] px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-[#00e054]/50 hover:text-white transition-all"
              >
                <Type className="w-3.5 h-3.5 text-[#00e054]" />
                Add Custom Text
              </button>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'divider' as const, label: 'Accent Line', icon: Minus },
                  { id: 'quote-mark' as const, label: 'Quote Glyph', icon: Quote },
                  { id: 'glass-card' as const, label: 'Glass Card', icon: Square },
                  { id: 'film-strip' as const, label: 'Film Sprocket', icon: Clapperboard },
                  { id: 'corner-frame' as const, label: 'Cinema Frame', icon: Square },
                  { id: 'pill-badge' as const, label: 'Status Badge', icon: Sparkles },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onAddElement(id)}
                    className="flex items-center gap-2 rounded-xl border border-slate-800 bg-[#101622] px-3 py-2 text-left text-xs font-medium text-slate-300 hover:border-[#40bcf4]/50 hover:text-white transition-all"
                  >
                    <Icon className="w-3.5 h-3.5 text-[#40bcf4] shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TMDB SEARCH */}
        {activeTab === 'tmdb' && (
          <div className="space-y-4 text-xs">
            {tmdbStatus && !tmdbStatus.configured ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  TMDB Not Connected
                </div>
                <p className="text-[11px] text-amber-200/80 leading-relaxed">
                  Connect your TMDB API key in Settings to search movies and fetch posters, backdrops, directors, and cast.
                </p>
                <Link
                  to="/settings"
                  className="inline-block rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-semibold text-slate-950"
                >
                  Open Settings
                </Link>
              </div>
            ) : (
              <>
                <form onSubmit={handleTmdbSearch} className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tmdbQuery}
                      onChange={(e) => setTmdbQuery(e.target.value)}
                      placeholder="Search TMDB films..."
                      className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] pl-8 pr-2.5 py-2 text-xs text-white focus:border-[#00e054] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={tmdbSearching || !tmdbQuery.trim()}
                    className="rounded-lg bg-[#00e054] px-3 py-2 font-semibold text-[#051209] disabled:opacity-40"
                  >
                    {tmdbSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Go'}
                  </button>
                </form>

                {tmdbError && <p className="text-rose-400 text-[11px]">{tmdbError}</p>}

                {tmdbResults.length > 0 && (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {tmdbResults.slice(0, 8).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectTmdbMovie(m.id)}
                        className="w-full flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#0b0f17] p-1.5 hover:border-[#00e054]/50 text-left transition-colors"
                      >
                        {m.posterUrl ? (
                          <img
                            src={m.posterUrl}
                            alt={m.title}
                            className="h-12 w-8 rounded object-cover shrink-0"
                          />
                        ) : (
                          <div className="h-12 w-8 rounded bg-slate-800 flex items-center justify-center shrink-0">
                            <Film className="w-3.5 h-3.5 text-slate-600" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">{m.title}</div>
                          <div className="text-[11px] text-slate-400">{m.releaseYear || 'TBA'}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {loadedMovie && (
                  <div className="space-y-3 pt-3 border-t border-slate-800/80">
                    <div>
                      <div className="text-sm font-bold text-white">{loadedMovie.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {loadedMovie.releaseYear}
                        {loadedMovie.directors.length > 0
                          ? ` • Dir. ${loadedMovie.directors.map((d) => d.name).join(', ')}`
                          : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {loadedMovie.directors.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onAddMovieCredits(
                              'Director Credit',
                              `DIRECTED BY ${loadedMovie.directors.map((d) => d.name).join(', ').toUpperCase()}`
                            )
                          }
                          className="rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#00e054]"
                        >
                          + Director
                        </button>
                      )}
                      {loadedMovie.cast.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onAddMovieCredits(
                              'Cast List',
                              `STARRING ${loadedMovie.cast
                                .slice(0, 3)
                                .map((c) => c.name.toUpperCase())
                                .join(' • ')}`
                            )
                          }
                          className="rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#00e054]"
                        >
                          + Top Cast
                        </button>
                      )}
                      {loadedMovie.productionCompanies.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onAddMovieCredits(
                              'Studio Credit',
                              loadedMovie.productionCompanies
                                .slice(0, 2)
                                .map((p) => p.name.toUpperCase())
                                .join('  •  ')
                            )
                          }
                          className="rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-200 hover:border-[#00e054]"
                        >
                          + Studio
                        </button>
                      )}
                    </div>

                    {loadedMovie.backdrops.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-slate-400">
                          Set Story Backdrop ({loadedMovie.backdrops.length})
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                          {loadedMovie.backdrops.slice(0, backdropLimit).map((b) => (
                            <button
                              key={b.filePath}
                              type="button"
                              onClick={() => b.fullUrl && handlePickBackdrop(b.fullUrl)}
                              className="aspect-video rounded-lg overflow-hidden border border-slate-800 hover:border-[#00e054] bg-slate-900"
                            >
                              {b.thumbUrl && (
                                <img src={b.thumbUrl} alt="Backdrop" loading="lazy" className="h-full w-full object-cover" />
                              )}
                            </button>
                          ))}
                        </div>
                        {loadedMovie.backdrops.length > backdropLimit && (
                          <button
                            type="button"
                            onClick={() => setBackdropLimit((n) => n + 24)}
                            className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] text-[#00e054]"
                          >
                            Load more ({loadedMovie.backdrops.length - backdropLimit} left)
                          </button>
                        )}
                      </div>
                    )}

                    {loadedMovie.posters.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] text-slate-400">
                          Apply Poster ({loadedMovie.posters.length})
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 max-h-64 overflow-y-auto pr-1">
                          {loadedMovie.posters.slice(0, posterLimit).map((p) => (
                            <button
                              key={p.filePath}
                              type="button"
                              onClick={() => p.fullUrl && onApplyMoviePoster(p.fullUrl)}
                              className="aspect-[2/3] rounded-lg overflow-hidden border border-slate-800 hover:border-[#00e054] bg-slate-900"
                            >
                              {p.thumbUrl && (
                                <img src={p.thumbUrl} alt="Poster" loading="lazy" className="h-full w-full object-cover" />
                              )}
                            </button>
                          ))}
                        </div>
                        {loadedMovie.posters.length > posterLimit && (
                          <button
                            type="button"
                            onClick={() => setPosterLimit((n) => n + 36)}
                            className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] py-1.5 text-[11px] text-[#40bcf4]"
                          >
                            Load more ({loadedMovie.posters.length - posterLimit} left)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 4: LETTERBOXD REVIEWS */}
        {activeTab === 'reviews' && (
          <div className="space-y-3 text-xs">
            <input
              type="text"
              value={reviewFilter}
              onChange={(e) => setReviewFilter(e.target.value)}
              placeholder="Filter imported reviews..."
              className="w-full rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-2 text-xs text-white focus:border-[#00e054] focus:outline-none"
            />

            {filteredReviews.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center space-y-2 text-slate-400">
                <p>No imported Letterboxd reviews found.</p>
                <Link to="/dashboard" className="inline-block text-[#00e054] hover:underline">
                  Fetch Account on Dashboard →
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredReviews.slice(0, 30).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onApplyReview(r)}
                    className="w-full text-left rounded-xl border border-slate-800 bg-[#0b0f17]/80 p-2.5 hover:border-[#00e054]/50 transition-all flex items-start gap-2.5"
                  >
                    {r.posterUrl && (
                      <img
                        src={r.posterUrl}
                        alt={r.title}
                        className="h-14 w-9 rounded object-cover shrink-0 bg-slate-900"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-white truncate">{r.title}</span>
                        {r.year && <span className="font-mono text-[10px] text-slate-500">{r.year}</span>}
                      </div>
                      <StarDisplay rating={r.rating} size="sm" />
                      {r.reviewText && (
                        <p className="text-[11px] text-slate-400 line-clamp-2">{r.reviewText}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: LAYERS */}
        {activeTab === 'layers' && (
          <LayersPanel
            layers={props.layers}
            selectedFrameId={props.selectedFrameId}
            onSelect={props.onSelectLayer}
            onRename={props.onRenameLayer}
            onToggleVisible={props.onToggleVisible}
            onToggleLock={props.onToggleLock}
            onMoveUp={props.onMoveLayerUp}
            onMoveDown={props.onMoveLayerDown}
            onReorder={props.onReorderLayers}
            onDelete={props.onDeleteLayer}
          />
        )}
      </div>
    </div>
  );
}
