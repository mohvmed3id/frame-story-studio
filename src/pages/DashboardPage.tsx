import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Upload,
  Sparkles,
  Search,
  Film,
  Trash2,
  Copy,
  Plus,
  RefreshCw,
  Calendar,
  Repeat,
  FolderOpen,
  SlidersHorizontal,
  AlertCircle,
  Loader2,
  Download,
  ExternalLink,
  X,
  AtSign,
  Rows3,
  Image as ImageIcon,
  ArrowRight,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { StarDisplay } from '../components/StarDisplay';
import { LetterboxdImportModal } from '../components/LetterboxdImportModal';
import { TmdbMovieModal, type TmdbStoryLaunchOptions } from '../components/TmdbMovieModal';
import { useToast } from '../components/Toast';
import { useUser } from '../context/UserContext';
import { api } from '../lib/api';
import { downloadSampleCsv } from '../lib/sampleLetterboxd';
import type {
  LetterboxdReview,
  StoryDesignSummary,
  TmdbMovieDetail,
  TmdbMovieSummary,
  TmdbStatus,
} from '../types';

type DashboardTab = 'reviews' | 'designs' | 'tmdb';

export function DashboardPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const { settings: userSettings, refreshUser } = useUser();

  const [tab, setTab] = useState<DashboardTab>('reviews');
  const [importOpen, setImportOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);

  // Reviews state
  const [reviews, setReviews] = useState<LetterboxdReview[]>([]);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [writtenCount, setWrittenCount] = useState(0);
  const [lastImportAt, setLastImportAt] = useState<string | null>(null);
  const [reviewsLoading, setReviewsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [lbUsernameInput, setLbUsernameInput] = useState('');
  const [lbFetching, setLbFetching] = useState(false);
  const [filterHasReview, setFilterHasReview] = useState('');
  const [filterMinRating, setFilterMinRating] = useState<number | ''>('');
  const [sortBy, setSortBy] = useState('date_desc');
  const [visibleReviewsCount, setVisibleReviewsCount] = useState(24);
  const [previewReview, setPreviewReview] = useState<LetterboxdReview | null>(null);
  const [chosenLayout, setChosenLayout] = useState<'single' | 'triple'>('single');
  const [replacePosterUrlInput, setReplacePosterUrlInput] = useState('');
  const [replacingPoster, setReplacingPoster] = useState(false);
  const replacePosterFileRef = React.useRef<HTMLInputElement>(null);
  const enrichedIdsRef = React.useRef<Set<string>>(new Set());

  // Designs state
  const [designs, setDesigns] = useState<StoryDesignSummary[]>([]);
  const [designsLoading, setDesignsLoading] = useState(true);

  // TMDB state
  const [tmdbStatus, setTmdbStatus] = useState<TmdbStatus | null>(null);
  const [tmdbQuery, setTmdbQuery] = useState('');
  const [tmdbYear, setTmdbYear] = useState('');
  const [tmdbResults, setTmdbResults] = useState<TmdbMovieSummary[]>([]);
  const [tmdbTrending, setTmdbTrending] = useState<TmdbMovieSummary[]>([]);
  const [tmdbSearching, setTmdbSearching] = useState(false);
  const [tmdbError, setTmdbError] = useState<string | null>(null);
  const [selectedTmdbId, setSelectedTmdbId] = useState<number | null>(null);

  // Manual review form
  const [manualTitle, setManualTitle] = useState('');
  const [manualYear, setManualYear] = useState('');
  const [manualRating, setManualRating] = useState('4.5');
  const [manualText, setManualText] = useState('');
  const [manualSaving, setManualSaving] = useState(false);

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const data = await api.getReviews({
        search: searchQuery,
        hasReview: filterHasReview,
        minRating: filterMinRating,
        sort: sortBy,
      });
      setReviews(data.reviews);
      setReviewsTotal(data.totalCount);
      setWrittenCount(data.withReviewCount);
      setLastImportAt(data.lastImportAt);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load reviews.', 'error');
    } finally {
      setReviewsLoading(false);
    }
  }, [searchQuery, filterHasReview, filterMinRating, sortBy, notify]);

  const loadDesigns = useCallback(async () => {
    setDesignsLoading(true);
    try {
      const data = await api.getDesigns();
      setDesigns(data.designs);
    } catch {
      // ignore
    } finally {
      setDesignsLoading(false);
    }
  }, []);

  const loadTmdbMeta = useCallback(async () => {
    try {
      const status = await api.getTmdbStatus();
      setTmdbStatus(status);
      if (status.configured) {
        const trending = await api.getTmdbTrending();
        setTmdbTrending(trending.results);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadDesigns();
    loadTmdbMeta();
  }, [loadDesigns, loadTmdbMeta]);

  useEffect(() => {
    setVisibleReviewsCount(24);
    const timer = setTimeout(() => {
      loadReviews();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadReviews, userSettings?.username, userSettings?.lastLetterboxdImportAt]);

  // Automatically fetch & cache TMDB posters for visible review cards missing a posterUrl
  useEffect(() => {
    if (!tmdbStatus?.configured || reviews.length === 0) return;
    const visibleSlice = reviews.slice(0, visibleReviewsCount);
    const missingIds = visibleSlice
      .filter((r) => !r.posterUrl && !enrichedIdsRef.current.has(r.id))
      .map((r) => r.id)
      .slice(0, 12);

    if (missingIds.length === 0) return;
    missingIds.forEach((id) => enrichedIdsRef.current.add(id));

    let cancelled = false;
    api
      .enrichReviewPosters(missingIds)
      .then(({ updated }) => {
        if (cancelled || Object.keys(updated).length === 0) return;
        setReviews((prev) =>
          prev.map((r) => {
            const patch = updated[r.id];
            if (!patch) return r;
            return {
              ...r,
              posterUrl: patch.posterUrl || r.posterUrl,
              customPosterUrl: patch.customPosterUrl || r.customPosterUrl,
              tmdbPosterUrl: patch.tmdbPosterUrl || r.tmdbPosterUrl,
              posterSource: patch.posterSource || r.posterSource,
              tmdbMovieId: patch.tmdbMovieId || r.tmdbMovieId,
            };
          })
        );
      })
      .catch(() => {
        // ignore transient errors
      });

    return () => {
      cancelled = true;
    };
  }, [reviews, visibleReviewsCount, tmdbStatus?.configured]);

  const handleFetchLetterboxdUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lbUsernameInput.trim()) return;
    setLbFetching(true);
    try {
      const res = await api.fetchLetterboxdUser(lbUsernameInput.trim(), 'replace');
      notify(
        `Signed in as ${res.displayName} (@${res.username}) — loaded ${res.stats.totalEntries} films.`,
        'success'
      );
      await refreshUser();
      loadReviews();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to fetch Letterboxd account.', 'error');
    } finally {
      setLbFetching(false);
    }
  };

  const handleTmdbSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tmdbQuery.trim()) return;
    setTmdbSearching(true);
    setTmdbError(null);
    try {
      const data = await api.searchTmdb(tmdbQuery.trim(), tmdbYear.trim() || undefined);
      setTmdbResults(data.results);
    } catch (err) {
      setTmdbError(err instanceof Error ? err.message : 'TMDB search failed.');
    } finally {
      setTmdbSearching(false);
    }
  };

  const cleanDisplayText = (raw: string) =>
    raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?blockquote[^>]*>/gi, '')
      .replace(/<[^>]+>/g, '')
      .trim();

  const handleOpenReviewPreview = (review: LetterboxdReview) => {
    setChosenLayout('single');
    setReplacePosterUrlInput('');
    setPreviewReview(review);
  };

  const handleReplaceReviewPosterFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !previewReview) return;
    setReplacingPoster(true);
    try {
      const uploaded = await api.uploadImage(file);
      const { review: updated } = await api.setReviewPoster(previewReview.id, uploaded.url);
      setPreviewReview(updated);
      setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      notify('Custom poster saved for this review.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to replace poster.', 'error');
    } finally {
      setReplacingPoster(false);
      e.target.value = '';
    }
  };

  const handleReplaceReviewPosterUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = replacePosterUrlInput.trim();
    if (!url || !previewReview) return;
    setReplacingPoster(true);
    try {
      const uploaded = await api.uploadImageFromUrl(url);
      const { review: updated } = await api.setReviewPoster(previewReview.id, uploaded.url);
      setPreviewReview(updated);
      setReviews((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setReplacePosterUrlInput('');
      notify('Custom poster applied from URL.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load poster URL.', 'error');
    } finally {
      setReplacingPoster(false);
    }
  };

  const handleLaunchEditorFromPreview = () => {
    if (!previewReview) return;
    const targetReview = previewReview;
    const layoutParam = chosenLayout === 'triple' ? '?layout=triple' : '';
    setPreviewReview(null);
    navigate(`/editor${layoutParam}`, {
      state: {
        fromReview: {
          ...targetReview,
          reviewText: cleanDisplayText(targetReview.reviewText),
        },
      },
    });
  };

  const handleCreateStoryFromTmdb = (
    movie: TmdbMovieDetail,
    options: TmdbStoryLaunchOptions
  ) => {
    setSelectedTmdbId(null);
    const layoutParam = options.layout === 'triple' ? '?layout=triple' : '';
    navigate(`/editor${layoutParam}`, {
      state: {
        fromMovie: {
          ...movie,
          posterUrl: options.posterUrl || movie.posterUrl,
          backdropUrl: options.backdropUrl || movie.backdropUrl,
        },
        customRating: options.rating,
        customReviewText: options.reviewText,
      },
    });
  };

  const handleDeleteReview = async (id: string) => {
    try {
      await api.deleteReview(id);
      notify('Review removed.', 'info');
      loadReviews();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete review.', 'error');
    }
  };

  const handleDuplicateDesign = async (id: string) => {
    try {
      await api.duplicateDesign(id);
      notify('Story design duplicated.', 'success');
      loadDesigns();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to duplicate.', 'error');
    }
  };

  const handleDeleteDesign = async (id: string) => {
    try {
      await api.deleteDesign(id);
      notify('Design deleted.', 'info');
      loadDesigns();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete design.', 'error');
    }
  };

  const handleSaveManualReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    setManualSaving(true);
    try {
      await api.createManualReview({
        title: manualTitle.trim(),
        year: manualYear ? Number(manualYear) : null,
        rating: manualRating ? Number(manualRating) : null,
        reviewText: manualText.trim(),
      });
      notify(`Added "${manualTitle.trim()}" to your library.`, 'success');
      setManualTitle('');
      setManualYear('');
      setManualText('');
      setManualModalOpen(false);
      loadReviews();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save review.', 'error');
    } finally {
      setManualSaving(false);
    }
  };

  const displayedTmdbMovies = tmdbQuery.trim() ? tmdbResults : tmdbTrending;

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-8 flex-1">
        {/* Header & Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="flex items-center gap-4">
            {userSettings?.letterboxdConnected && (
              <ProfileAvatar
                src={userSettings.avatarUrl}
                name={userSettings.displayName || userSettings.username}
                sizeClass="h-14 w-14"
                textSizeClass="text-xl"
                className="border-2 border-[#00e054]/50 shadow-lg"
              />
            )}
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#00e054]">
                {userSettings?.letterboxdConnected
                  ? `Signed in as @${userSettings.username}`
                  : 'Creative Workspace'}
              </p>
              <h1 className="font-['Playfair_Display'] text-3xl sm:text-4xl font-bold text-white mt-0.5">
                {userSettings?.letterboxdConnected
                  ? `${userSettings.displayName}'s Studio`
                  : 'Studio Dashboard'}
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                {userSettings?.letterboxdConnected
                  ? 'Pick any review from your Letterboxd diary to design a 1080 × 1920 Story.'
                  : 'Connect your Letterboxd username, explore TMDB films, or continue editing saved Stories.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#121926] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-white hover:border-[#00e054]/50 hover:bg-slate-800/80 transition-all"
            >
              <Upload className="w-4 h-4 text-[#00e054] shrink-0" />
              <span className="truncate">Import</span>
            </button>
            <button
              type="button"
              onClick={() => setManualModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#121926] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-200 hover:bg-slate-800/80 transition-all"
            >
              <Plus className="w-4 h-4 text-[#40bcf4] shrink-0" />
              <span className="truncate">Add Review</span>
            </button>
            <Link
              to="/editor?layout=triple"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#00e054]/40 bg-[#00e054]/10 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#7df5a8] hover:bg-[#00e054]/20 transition-all"
            >
              <Rows3 className="w-4 h-4 text-[#00e054] shrink-0" />
              <span className="truncate">3-Frame Story</span>
            </Link>
            <Link
              to="/editor"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#06110a] shadow-lg shadow-[#00e054]/20 hover:bg-[#19f069] transition-all"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span className="truncate">Create Story</span>
            </Link>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-800/80 bg-[#101622] p-4">
            <div className="text-xs text-slate-400">Imported Films</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-white font-mono">{reviewsTotal}</span>
              <span className="text-[11px] text-slate-500">
                {lastImportAt ? `Updated ${new Date(lastImportAt).toLocaleDateString()}` : 'No import yet'}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-[#101622] p-4">
            <div className="text-xs text-slate-400">Written Reviews</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-[#00e054] font-mono">{writtenCount}</span>
              <span className="text-[11px] text-slate-500">Ready for Stories</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-[#101622] p-4">
            <div className="text-xs text-slate-400">Saved Story Designs</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-[#40bcf4] font-mono">{designs.length}</span>
              <button
                type="button"
                onClick={() => setTab('designs')}
                className="text-[11px] text-[#40bcf4] hover:underline"
              >
                View all
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-[#101622] p-4">
            <div className="text-xs text-slate-400">TMDB Metadata API</div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                  tmdbStatus?.configured ? 'text-[#00e054]' : 'text-amber-400'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    tmdbStatus?.configured ? 'bg-[#00e054]' : 'bg-amber-400'
                  }`}
                />
                {tmdbStatus?.configured ? 'Connected' : 'Not Configured'}
              </span>
              <Link to="/settings" className="text-[11px] text-slate-400 hover:text-white underline">
                Configure
              </Link>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 border-b border-slate-800 overflow-x-auto">
          {[
            { id: 'reviews' as const, label: `Letterboxd Reviews (${reviewsTotal})` },
            { id: 'designs' as const, label: `Recent Designs (${designs.length})` },
            { id: 'tmdb' as const, label: 'TMDB Movie Search' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`whitespace-nowrap px-4 py-3 text-sm font-medium border-b-2 transition-all ${
                tab === item.id
                  ? 'border-[#00e054] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: LETTERBOXD REVIEWS */}
        {tab === 'reviews' && (
          <section className="space-y-5">
            {/* Quick Letterboxd Account Lookup Bar */}
            <form
              onSubmit={handleFetchLetterboxdUsername}
              className="rounded-2xl border border-slate-800/90 bg-gradient-to-r from-[#101826] via-[#101622] to-[#0d1917] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="flex -space-x-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#ff8000]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#00e054]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#40bcf4]" />
                </span>
                <div>
                  <div className="text-xs font-semibold text-white">Fetch Letterboxd Account</div>
                  <div className="text-[11px] text-slate-400">Pull recent public reviews & posters</div>
                </div>
              </div>
              <div className="relative flex-1">
                <AtSign className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lbUsernameInput}
                  onChange={(e) => setLbUsernameInput(e.target.value)}
                  placeholder="Enter your Letterboxd username or profile URL..."
                  className="w-full rounded-xl border border-slate-700/80 bg-[#0b0f17] pl-9 pr-4 py-2 text-sm text-white placeholder-slate-500 focus:border-[#00e054] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={lbFetching || !lbUsernameInput.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-4 py-2 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] disabled:opacity-40 shrink-0 transition-all"
              >
                {lbFetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                {lbFetching ? 'Fetching...' : 'Fetch Account'}
              </button>
            </form>

            {/* Filters Toolbar */}
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search film titles, review text, year, or tags..."
                  className="w-full rounded-xl border border-slate-800 bg-[#101622] pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00e054]/60 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#101622] px-3 py-2 text-xs text-slate-300">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  <select
                    value={filterHasReview}
                    onChange={(e) => setFilterHasReview(e.target.value)}
                    className="bg-transparent text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#101622]">All Entries</option>
                    <option value="true" className="bg-[#101622]">With Written Review</option>
                    <option value="false" className="bg-[#101622]">Logs Only</option>
                  </select>
                </div>

                <select
                  value={filterMinRating}
                  onChange={(e) =>
                    setFilterMinRating(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="rounded-xl border border-slate-800 bg-[#101622] px-3 py-2.5 text-xs text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="" className="bg-[#101622]">Any Rating</option>
                  <option value="3" className="bg-[#101622]">3.0★ & up</option>
                  <option value="4" className="bg-[#101622]">4.0★ & up</option>
                  <option value="4.5" className="bg-[#101622]">4.5★ & up</option>
                  <option value="5" className="bg-[#101622]">5.0★ only</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="rounded-xl border border-slate-800 bg-[#101622] px-3 py-2.5 text-xs text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="date_desc" className="bg-[#101622]">Newest Watched</option>
                  <option value="date_asc" className="bg-[#101622]">Oldest Watched</option>
                  <option value="rating_desc" className="bg-[#101622]">Highest Rated</option>
                  <option value="rating_asc" className="bg-[#101622]">Lowest Rated</option>
                  <option value="title_asc" className="bg-[#101622]">Title A–Z</option>
                </select>
              </div>
            </div>

            {reviewsLoading ? (
              <div className="flex items-center justify-center py-20 gap-2.5 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-[#00e054]" />
                <span className="text-sm">Loading imported reviews...</span>
              </div>
            ) : reviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-[#101622]/60 p-12 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#00e054]/10 text-[#00e054]">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-lg font-semibold text-white">
                    {reviewsTotal > 0 ? 'No matching reviews' : 'No Letterboxd reviews imported yet'}
                  </h3>
                  <p className="text-sm text-slate-400">
                    {reviewsTotal > 0
                      ? 'Try clearing your search or rating filters.'
                      : 'Upload your Letterboxd export ZIP or reviews.csv / diary.csv files, or try a sample CSV to test the workflow right away.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#00e054] px-5 py-2.5 text-sm font-semibold text-[#06110a] hover:bg-[#19f069]"
                  >
                    <Upload className="w-4 h-4" />
                    Import Letterboxd ZIP / CSV
                  </button>
                  <button
                    type="button"
                    onClick={downloadSampleCsv}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="w-4 h-4 text-[#40bcf4]" />
                    Download Sample CSV
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {reviews.slice(0, visibleReviewsCount).map((rev) => (
                    <article
                      key={rev.id}
                      onClick={() => handleOpenReviewPreview(rev)}
                      className="cursor-pointer group flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-[#101622] p-5 hover:border-[#00e054]/45 transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start gap-3.5">
                          {rev.customPosterUrl || rev.posterUrl || rev.tmdbPosterUrl ? (
                            <div className="relative shrink-0">
                              <img
                                src={rev.customPosterUrl || rev.posterUrl || rev.tmdbPosterUrl || ''}
                                alt={rev.title}
                                loading="lazy"
                                className="h-24 w-16 rounded-lg object-cover border border-white/10 shadow-md bg-[#090d14]"
                              />
                              {(rev.posterSource === 'letterboxd-custom' || rev.posterSource === 'manual') && (
                                <span
                                  className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-[#00e054] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-[#051209] shadow"
                                  title="Custom Poster"
                                >
                                  Custom
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="h-24 w-16 rounded-lg border border-slate-800 bg-[#090d14] flex items-center justify-center text-slate-700 shrink-0">
                              <Film className="w-5 h-5" />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <h3 className="font-['Playfair_Display'] text-lg font-bold text-white leading-snug line-clamp-2 group-hover:text-[#00e054] transition-colors">
                                  {rev.title}
                                </h3>
                                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                                  {rev.year && <span className="font-mono text-slate-300">{rev.year}</span>}
                                  {rev.watchedDate && (
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="w-3 h-3" /> {rev.watchedDate}
                                    </span>
                                  )}
                                  {rev.rewatch && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#40bcf4]/15 px-2 py-0.5 text-[10px] font-medium text-[#40bcf4]">
                                      <Repeat className="w-2.5 h-2.5" /> Rewatch
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteReview(rev.id);
                                }}
                                className="rounded-lg p-1.5 text-slate-600 opacity-0 group-hover:opacity-100 hover:bg-rose-500/10 hover:text-rose-400 transition-all shrink-0"
                                title="Delete entry"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="mt-2">
                              <StarDisplay rating={rev.rating} showNumeric />
                            </div>
                          </div>
                        </div>

                        {rev.reviewText ? (
                          <p className="text-sm text-slate-300 leading-relaxed line-clamp-4">
                            “{cleanDisplayText(rev.reviewText)}”
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500 italic">
                            Logged without written review — you can still write custom text inside the Story Editor.
                          </p>
                        )}

                        {rev.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {rev.tags.slice(0, 4).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md bg-slate-800/90 px-2 py-0.5 text-[10px] font-mono text-slate-400"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        {rev.letterboxdUri ? (
                          <a
                            href={rev.letterboxdUri}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300"
                          >
                            Letterboxd <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span className="text-[11px] font-mono uppercase text-slate-500">
                            {rev.source}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenReviewPreview(rev);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#00e054]/15 border border-[#00e054]/35 px-3.5 py-1.5 text-xs font-semibold text-[#00e054] hover:bg-[#00e054] hover:text-[#06110a] transition-all"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Create Story
                        </button>
                      </div>
                    </article>
                  ))}
                </div>

                {reviews.length > visibleReviewsCount && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setVisibleReviewsCount((n) => n + 24)}
                      className="rounded-xl border border-slate-700 bg-[#101622] px-6 py-2.5 text-sm font-medium text-slate-200 hover:border-[#00e054]/50 hover:text-white transition-all"
                    >
                      Load more films ({reviews.length - visibleReviewsCount} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: RECENT DESIGNS */}
        {tab === 'designs' && (
          <section>
            {designsLoading ? (
              <div className="flex items-center justify-center py-20 gap-2.5 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin text-[#00e054]" />
                <span className="text-sm">Loading saved designs...</span>
              </div>
            ) : designs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-[#101622]/60 p-12 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#40bcf4]/10 text-[#40bcf4]">
                  <FolderOpen className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-lg font-semibold text-white">No saved Stories yet</h3>
                  <p className="text-sm text-slate-400">
                    Open the Story Editor and save a design to build your personal Story collection.
                  </p>
                </div>
                <Link
                  to="/editor"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#00e054] px-5 py-2.5 text-sm font-semibold text-[#06110a] hover:bg-[#19f069]"
                >
                  <Sparkles className="w-4 h-4" />
                  Create Your First Story
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
                {designs.map((d) => (
                  <div
                    key={d.id}
                    className="group rounded-2xl border border-slate-800/90 bg-[#101622] overflow-hidden hover:border-[#00e054]/50 transition-all flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/editor/${d.id}`)}
                      className="relative aspect-[9/16] w-full bg-[#090d14] overflow-hidden text-left"
                    >
                      {d.thumbnailDataUrl ? (
                        <img
                          src={d.thumbnailDataUrl}
                          alt={d.title}
                          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <div className="h-full w-full flex flex-col items-center justify-center text-slate-600 gap-2">
                          <Film className="w-8 h-8" />
                          <span className="text-xs">1080 × 1920</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                        <span className="rounded-lg bg-[#00e054] px-3 py-1.5 text-xs font-semibold text-[#06110a]">
                          Open in Editor
                        </span>
                      </div>
                    </button>
                    <div className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{d.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {d.movieTitle || 'Custom Story'} •{' '}
                          {new Date(d.updatedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDuplicateDesign(d.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                          title="Duplicate design"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDesign(d.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                          title="Delete design"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: TMDB SEARCH */}
        {tab === 'tmdb' && (
          <section className="space-y-6">
            {tmdbStatus && !tmdbStatus.configured ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-semibold text-amber-100">
                      TMDB API key not configured yet
                    </h3>
                    <p className="text-xs text-amber-200/80 mt-1 max-w-xl leading-relaxed">
                      Add your free TMDB Read Access Token or API Key in <code className="font-mono">.env</code> or connect it securely on the Settings page to search movies and fetch posters, backdrops, directors, and cast.
                    </p>
                  </div>
                </div>
                <Link
                  to="/settings"
                  className="shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                >
                  Configure TMDB in Settings
                </Link>
              </div>
            ) : (
              <>
                <form onSubmit={handleTmdbSearch} className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tmdbQuery}
                      onChange={(e) => setTmdbQuery(e.target.value)}
                      placeholder="Search TMDB movies (e.g., Interstellar, Parasite, Aftersun)..."
                      className="w-full rounded-xl border border-slate-800 bg-[#101622] pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00e054]/60 focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    value={tmdbYear}
                    onChange={(e) => setTmdbYear(e.target.value)}
                    placeholder="Year (opt.)"
                    className="w-full sm:w-28 rounded-xl border border-slate-800 bg-[#101622] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#00e054]/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={tmdbSearching || !tmdbQuery.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#00e054] px-5 py-2.5 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] disabled:opacity-40"
                  >
                    {tmdbSearching ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    Search
                  </button>
                </form>

                {tmdbError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
                    {tmdbError}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {tmdbQuery.trim()
                        ? `Search Results (${tmdbResults.length})`
                        : 'Trending on TMDB This Week'}
                    </h2>
                    {tmdbQuery.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setTmdbQuery('');
                          setTmdbResults([]);
                        }}
                        className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Show Trending
                      </button>
                    )}
                  </div>

                  {displayedTmdbMovies.length === 0 && !tmdbSearching ? (
                    <div className="rounded-2xl border border-slate-800 bg-[#101622]/60 p-10 text-center text-sm text-slate-400">
                      {tmdbQuery.trim()
                        ? 'No films matched your search.'
                        : 'Search for any movie above to view posters, backdrops, cast, and details.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                      {displayedTmdbMovies.map((movie) => (
                        <button
                          key={movie.id}
                          type="button"
                          onClick={() => setSelectedTmdbId(movie.id)}
                          className="group text-left rounded-xl border border-slate-800/80 bg-[#101622] overflow-hidden hover:border-[#00e054]/50 hover:-translate-y-1 transition-all"
                        >
                          <div className="aspect-[2/3] w-full bg-[#090d14] overflow-hidden">
                            {movie.posterUrl ? (
                              <img
                                src={movie.posterUrl}
                                alt={movie.title}
                                className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center text-slate-600">
                                <Film className="w-7 h-7" />
                              </div>
                            )}
                          </div>
                          <div className="p-2.5">
                            <div className="text-xs font-semibold text-white truncate group-hover:text-[#00e054]">
                              {movie.title}
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-0.5">
                              <span>{movie.releaseYear || 'TBA'}</span>
                              {movie.voteAverage !== null && (
                                <span className="text-amber-400 font-mono">★ {movie.voteAverage}</span>
                              )}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        )}

      </main>

      {/* Import Letterboxd Modal */}
      <LetterboxdImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          refreshUser();
          loadReviews();
        }}
      />

      {/* TMDB Details Modal */}
      <TmdbMovieModal
        movieId={selectedTmdbId}
        onClose={() => setSelectedTmdbId(null)}
        onCreateStory={handleCreateStoryFromTmdb}
      />

      {/* Review Preview & Layout Picker Modal (prevents accidental 1-click jump into canvas) */}
      {previewReview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewReview(null);
          }}
        >
          <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-2xl border border-slate-800 bg-[#101622] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4 shrink-0">
              <h2 className="text-base font-semibold text-white">Create Story from Review</h2>
              <button
                type="button"
                onClick={() => setPreviewReview(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5 flex-1">
              <div className="flex items-start gap-4">
                {previewReview.customPosterUrl || previewReview.posterUrl || previewReview.tmdbPosterUrl ? (
                  <img
                    src={
                      previewReview.customPosterUrl ||
                      previewReview.posterUrl ||
                      previewReview.tmdbPosterUrl ||
                      ''
                    }
                    alt={previewReview.title}
                    className="h-32 w-22 rounded-xl object-cover border border-white/15 shadow-lg shrink-0"
                  />
                ) : (
                  <div className="h-32 w-22 rounded-xl border border-slate-800 bg-[#090d14] flex items-center justify-center text-slate-600 shrink-0">
                    <Film className="w-7 h-7" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <h3 className="font-['Playfair_Display'] text-xl font-bold text-white leading-tight">
                    {previewReview.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {previewReview.year && <span className="font-mono">{previewReview.year}</span>}
                    {previewReview.watchedDate && <span>• Watched {previewReview.watchedDate}</span>}
                    {previewReview.posterSource && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        {previewReview.posterSource}
                      </span>
                    )}
                  </div>
                  <div className="pt-1">
                    <StarDisplay rating={previewReview.rating} showNumeric />
                  </div>

                  {/* Quick Replace Poster (Upload or URL override) */}
                  <div className="pt-2 space-y-1.5">
                    <input
                      ref={replacePosterFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleReplaceReviewPosterFile}
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={replacingPoster}
                        onClick={() => replacePosterFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-[#40bcf4] hover:text-white"
                      >
                        {replacingPoster ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Upload className="w-3 h-3 text-[#40bcf4]" />
                        )}
                        Replace Poster
                      </button>
                    </div>
                    <form onSubmit={handleReplaceReviewPosterUrl} className="flex gap-1.5">
                      <input
                        type="text"
                        value={replacePosterUrlInput}
                        onChange={(e) => setReplacePosterUrlInput(e.target.value)}
                        placeholder="Or paste custom poster URL..."
                        className="flex-1 min-w-0 rounded-lg border border-slate-800 bg-[#0b0f17] px-2.5 py-1 text-[11px] text-white placeholder-slate-500 focus:border-[#40bcf4] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={replacingPoster || !replacePosterUrlInput.trim()}
                        className="rounded-lg bg-[#40bcf4] px-2.5 py-1 text-[11px] font-semibold text-[#04111a] disabled:opacity-40"
                      >
                        Set
                      </button>
                    </form>
                  </div>
                </div>
              </div>

              {previewReview.reviewText && (
                <div className="rounded-xl border border-slate-800 bg-[#0b0f17] p-3.5 text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                  “{cleanDisplayText(previewReview.reviewText)}”
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Choose Story Layout
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setChosenLayout('single')}
                    className={`flex flex-col items-center gap-2 rounded-xl border p-3.5 text-center transition-all ${
                      chosenLayout === 'single'
                        ? 'border-[#00e054] bg-[#00e054]/10 text-white'
                        : 'border-slate-800 bg-[#0b0f17] text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <ImageIcon className="w-5 h-5 text-[#00e054]" />
                    <div>
                      <div className="text-xs font-semibold text-white">Single Backdrop</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">Full-bleed film still</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChosenLayout('triple')}
                    className={`flex flex-col items-center gap-2 rounded-xl border p-3.5 text-center transition-all ${
                      chosenLayout === 'triple'
                        ? 'border-[#00e054] bg-[#00e054]/10 text-white'
                        : 'border-slate-800 bg-[#0b0f17] text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Rows3 className="w-5 h-5 text-[#00e054]" />
                    <div>
                      <div className="text-xs font-semibold text-white">3-Frame Grid</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">3 stacked movie stills</div>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 bg-[#0c111b] px-5 py-4 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewReview(null)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLaunchEditorFromPreview}
                className="inline-flex items-center gap-2 rounded-lg bg-[#00e054] px-5 py-2 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] shadow-lg shadow-[#00e054]/20"
              >
                Open in Editor
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Review Entry Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#101622] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <h2 className="text-lg font-semibold text-white">Add Film Review</h2>
              <button
                type="button"
                onClick={() => setManualModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveManualReview} className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Movie Title *
                  </label>
                  <input
                    required
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="e.g., Interstellar"
                    className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 py-2.5 text-sm text-white focus:border-[#00e054] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">Year</label>
                  <input
                    type="number"
                    min="1888"
                    max="2035"
                    value={manualYear}
                    onChange={(e) => setManualYear(e.target.value)}
                    placeholder="2014"
                    className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 py-2.5 text-sm text-white focus:border-[#00e054] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Star Rating ({manualRating} ★)
                </label>
                <input
                  type="range"
                  min="0.5"
                  max="5"
                  step="0.5"
                  value={manualRating}
                  onChange={(e) => setManualRating(e.target.value)}
                  className="w-full"
                />
                <div className="mt-1">
                  <StarDisplay rating={Number(manualRating)} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Review Text
                </label>
                <textarea
                  rows={4}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="Write your thoughts about the film..."
                  className="w-full rounded-xl border border-slate-700 bg-[#0b0f17] px-3.5 py-2.5 text-sm text-white focus:border-[#00e054] focus:outline-none resize-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={manualSaving || !manualTitle.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#00e054] px-5 py-2 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] disabled:opacity-40"
                >
                  {manualSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  Save Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
