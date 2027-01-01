import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Canvas, FabricObject, Group, Rect, Shadow, Textbox } from 'fabric';
import {
  Loader2,
  X,
  Image as ImageIcon,
  SlidersHorizontal,
  PlusSquare,
  Film,
  BookOpen,
  Layers,
  Minus,
  Plus,
} from 'lucide-react';
import { api } from '../lib/api';
import { ensureFontLoaded, preloadAllStudioFonts } from '../lib/fonts';
import {
  applyCanvasBackground,
  applyStudioControlStyle,
  attachSnapGuides,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  createAvatarElement,
  createDecorativeElement,
  createLetterboxdBranding,
  createPosterElement,
  createStarRatingGroup,
  createStoryCardGroup,
  CUSTOM_SERIALIZE_PROPS,
  DEFAULT_BACKGROUND,
  genFrameId,
  setObjectLocked,
  tagFrameObject,
  type FrameFabricObject,
  type GuideLine,
} from '../lib/fabricHelpers';
import { buildSimpleStoryCanvas, DEFAULT_SEED_DATA } from '../lib/templates';
import { EditorToolbar } from '../components/editor/EditorToolbar';
import {
  LeftSidebar,
  type SidebarTab,
  type StoryElementVisibility,
  type StoryToggleKey,
} from '../components/editor/LeftSidebar';
import { InspectorPanel, type SelectedObjectProps } from '../components/editor/InspectorPanel';
import { ExportModal } from '../components/editor/ExportModal';
import { useToast } from '../components/Toast';
import type {
  EditorLayerItem,
  LetterboxdReview,
  StoryBackgroundConfig,
  StoryCardMeta,
  StorySeedData,
  TmdbMovieDetail,
  TmdbStatus,
  UserSettings,
} from '../types';

interface HistorySnapshot {
  canvasJson: Record<string, unknown>;
  background: StoryBackgroundConfig;
}

function isTextObject(obj: FabricObject): obj is Textbox {
  return obj.type === 'textbox' || obj.type === 'i-text' || obj.type === 'text';
}

function extractSelectedProps(obj: FabricObject | null): SelectedObjectProps | null {
  if (!obj) return null;
  const f = obj as FrameFabricObject;
  const isText = isTextObject(obj);
  const isStars = f.frameRole === 'stars';
  const isStoryCard = f.frameRole === 'story-card';
  const isShape = obj.type === 'rect' && !isStars;

  const base: SelectedObjectProps = {
    frameId: f.frameId || '',
    frameName: f.frameName || obj.type || 'Layer',
    frameRole: f.frameRole || 'decoration',
    objectType: obj.type || 'object',
    left: obj.left ?? 0,
    top: obj.top ?? 0,
    width: obj.getScaledWidth(),
    height: obj.getScaledHeight(),
    scalePct: Math.round(((obj.scaleX ?? 1) + (obj.scaleY ?? 1)) * 50),
    angle: obj.angle ?? 0,
    opacity: obj.opacity ?? 1,
    visible: obj.visible !== false,
    locked: Boolean(f.locked),
    isText,
    isShape,
    isStars,
    isStoryCard,
    storyCard: isStoryCard ? f.frameMeta?.storyCard : undefined,
  };

  if (isText) {
    base.text = obj.text || '';
    base.fontFamily = obj.fontFamily || 'DM Sans';
    base.fontSize = obj.fontSize || 32;
    base.fontWeight = String(obj.fontWeight || '400');
    base.fontStyle = obj.fontStyle || 'normal';
    base.underline = Boolean(obj.underline);
    base.textAlign = obj.textAlign || 'left';
    base.lineHeight = obj.lineHeight || 1.25;
    base.charSpacing = obj.charSpacing || 0;
    base.fill = typeof obj.fill === 'string' ? obj.fill : '#ffffff';
    base.textBackgroundColor = obj.textBackgroundColor || '';
    base.hasShadow = Boolean(obj.shadow);
  }

  if (isShape) {
    const r = obj as Rect;
    base.fill = typeof r.fill === 'string' ? r.fill : '#0f1726';
    base.stroke = typeof r.stroke === 'string' ? r.stroke : '#ffffff';
    base.strokeWidth = r.strokeWidth ?? 0;
    base.rx = r.rx ?? 0;
  }

  if (isStars && f.frameMeta) {
    base.starRating = f.frameMeta.rating ?? 4.5;
    base.starColor = f.frameMeta.starColor ?? '#00e054';
    base.showEmptyStars = f.frameMeta.showEmpty !== false;
    base.starSize = f.frameMeta.starSize ?? 48;
    base.starGap = f.frameMeta.starGap ?? 10;
  }

  return base;
}

export function EditorPage() {
  const { designId: routeDesignId } = useParams<{ designId?: string }>();
  const [searchParams] = useSearchParams();
  const handoffId = searchParams.get('handoff');
  const initialLayout = searchParams.get('layout');
  const location = useLocation();
  const navigate = useNavigate();
  const { notify } = useToast();

  const canvasElRef = useRef<HTMLCanvasElement>(null);
  const fabricRef = useRef<Canvas | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pinchStateRef = useRef<{
    active: boolean;
    initialDist: number;
    initialScale: number;
  }>({ active: false, initialDist: 0, initialScale: 1 });

  // History management
  const historyRef = useRef<{
    stack: HistorySnapshot[];
    index: number;
    restoring: boolean;
  }>({ stack: [], index: -1, restoring: false });

  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  // Editor state
  const [designId, setDesignId] = useState<string | null>(routeDesignId || null);
  const [designTitle, setDesignTitle] = useState('Untitled Story');
  const [seedData, setSeedData] = useState<StorySeedData>(DEFAULT_SEED_DATA);
  const [background, setBackground] = useState<StoryBackgroundConfig>(DEFAULT_BACKGROUND);
  const backgroundRef = useRef<StoryBackgroundConfig>(DEFAULT_BACKGROUND);

  const [layers, setLayers] = useState<EditorLayerItem[]>([]);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [selectedProps, setSelectedProps] = useState<SelectedObjectProps | null>(null);
  const [elementVisibility, setElementVisibility] = useState<StoryElementVisibility>({
    showPoster: true,
    showAvatar: true,
    showUsername: false,
    showTitle: true,
    showYear: false,
    showStars: true,
    showBranding: true,
    showReview: false,
  });

  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('background');
  const [pasteTarget, setPasteTarget] = useState<'backdrop' | 'poster'>('backdrop');
  const pasteTargetRef = useRef<'backdrop' | 'poster'>('backdrop');
  const [activeTripleSlot, setActiveTripleSlot] = useState<0 | 1 | 2>(0);
  const activeTripleSlotRef = useRef<0 | 1 | 2>(0);
  const [zoom, setZoom] = useState(0.36);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const snapEnabledRef = useRef(true);
  const [safeZoneVisible, setSafeZoneVisible] = useState(false);
  const [showHandles, setShowHandles] = useState(true);
  const showHandlesRef = useRef(true);
  const [activeGuides, setActiveGuides] = useState<GuideLine[]>([]);

  const [initializing, setInitializing] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Mobile bottom sheet ('backdrop' | 'edit' | 'elements' | 'tmdb' | 'reviews' | 'layers' | null)
  const [mobileSheet, setMobileSheet] = useState<SidebarTab | 'edit' | null>(null);

  // External data
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [tmdbStatus, setTmdbStatus] = useState<TmdbStatus | null>(null);
  const [loadedMovie, setLoadedMovie] = useState<TmdbMovieDetail | null>(null);
  const [reviews, setReviews] = useState<LetterboxdReview[]>([]);

  useEffect(() => {
    snapEnabledRef.current = snapEnabled;
  }, [snapEnabled]);

  useEffect(() => {
    backgroundRef.current = background;
  }, [background]);

  useEffect(() => {
    pasteTargetRef.current = pasteTarget;
  }, [pasteTarget]);

  useEffect(() => {
    activeTripleSlotRef.current = activeTripleSlot;
  }, [activeTripleSlot]);

  useEffect(() => {
    showHandlesRef.current = showHandles;
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.getObjects().forEach((obj) => {
      const f = obj as FrameFabricObject;
      applyStudioControlStyle(obj, showHandles);
      if (f.locked) setObjectLocked(obj, true);
    });
    canvas.requestRenderAll();
  }, [showHandles]);

  const syncLayersAndSelection = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    const objs = canvas.getObjects();
    const list: EditorLayerItem[] = objs.map((obj, idx) => {
      const f = obj as FrameFabricObject;
      if (!f.frameId) {
        f.frameId = genFrameId('layer');
        f.frameName = f.frameName || obj.type || `Layer ${idx + 1}`;
        f.frameRole = f.frameRole || 'decoration';
      }
      return {
        frameId: f.frameId,
        name: f.frameName || `Layer ${idx + 1}`,
        role: f.frameRole || 'decoration',
        type: obj.type || 'object',
        visible: obj.visible !== false,
        locked: Boolean(f.locked),
        opacity: obj.opacity ?? 1,
        zIndex: idx,
      };
    });
    setLayers(list);

    const active = canvas.getActiveObject() || null;
    const card = objs.find((o) => (o as FrameFabricObject).frameRole === 'story-card') as
      | FrameFabricObject
      | undefined;
    // Always fall back to inspecting the Story Card cleanly even when no selection box is shown on canvas
    const inspectTarget = active || card || null;
    const inspectFrame = inspectTarget as FrameFabricObject | null;
    setSelectedFrameId(inspectFrame?.frameId || null);
    setSelectedProps(extractSelectedProps(inspectTarget));

    // Sync ON/OFF element toggles from unified Story Card (or standalone layers if ungrouped)
    if (card?.frameMeta?.storyCard) {
      const sc = card.frameMeta.storyCard;
      setElementVisibility({
        showPoster: sc.showPoster !== false,
        showAvatar: Boolean(sc.showAvatar),
        showUsername: Boolean(sc.showUsername),
        showTitle: Boolean(sc.showTitle),
        showYear: Boolean(sc.showYear),
        showStars: Boolean(sc.showStars),
        showBranding: Boolean(sc.showBranding),
        showReview: Boolean(sc.showReview),
      });
    } else {
      const hasVisibleRole = (role: string) =>
        objs.some((o) => (o as FrameFabricObject).frameRole === role && o.visible !== false);
      setElementVisibility({
        showPoster: hasVisibleRole('poster'),
        showAvatar: hasVisibleRole('avatar'),
        showUsername: hasVisibleRole('username'),
        showTitle: hasVisibleRole('title'),
        showYear: hasVisibleRole('year'),
        showStars: hasVisibleRole('stars'),
        showBranding: hasVisibleRole('branding'),
        showReview: hasVisibleRole('review'),
      });
    }
  }, []);

  const pushHistory = useCallback((bgOverride?: StoryBackgroundConfig) => {
    const canvas = fabricRef.current;
    if (!canvas || historyRef.current.restoring) return;

    const snapshot: HistorySnapshot = {
      canvasJson: canvas.toObject(CUSTOM_SERIALIZE_PROPS) as unknown as Record<string, unknown>,
      background: structuredClone(bgOverride || backgroundRef.current),
    };

    const h = historyRef.current;
    const nextStack = h.stack.slice(0, h.index + 1);
    nextStack.push(snapshot);
    if (nextStack.length > 50) {
      nextStack.shift();
    }
    h.stack = nextStack;
    h.index = nextStack.length - 1;

    setHistoryMeta({
      canUndo: h.index > 0,
      canRedo: h.index < h.stack.length - 1,
    });
    setDirty(true);
  }, []);

  const restoreHistorySnapshot = useCallback(
    async (snapshot: HistorySnapshot) => {
      const canvas = fabricRef.current;
      if (!canvas) return;
      historyRef.current.restoring = true;
      try {
        await canvas.loadFromJSON(snapshot.canvasJson);
        canvas.getObjects().forEach((obj) => {
          const f = obj as FrameFabricObject;
          applyStudioControlStyle(obj, showHandlesRef.current);
          if (f.locked) {
            setObjectLocked(obj, true);
          }
        });
        setBackground(snapshot.background);
        backgroundRef.current = snapshot.background;
        await applyCanvasBackground(canvas, snapshot.background);
        canvas.discardActiveObject();
        canvas.renderAll();
        syncLayersAndSelection();
      } finally {
        historyRef.current.restoring = false;
      }
    },
    [syncLayersAndSelection]
  );

  const handleUndo = useCallback(async () => {
    const h = historyRef.current;
    if (h.index <= 0) return;
    h.index -= 1;
    setHistoryMeta({ canUndo: h.index > 0, canRedo: h.index < h.stack.length - 1 });
    await restoreHistorySnapshot(h.stack[h.index]);
    setDirty(true);
  }, [restoreHistorySnapshot]);

  const handleRedo = useCallback(async () => {
    const h = historyRef.current;
    if (h.index >= h.stack.length - 1) return;
    h.index += 1;
    setHistoryMeta({ canUndo: h.index > 0, canRedo: h.index < h.stack.length - 1 });
    await restoreHistorySnapshot(h.stack[h.index]);
    setDirty(true);
  }, [restoreHistorySnapshot]);

  // Fit canvas zoom smoothly to available viewport stage (compact padding on mobile!)
  const computeFitZoom = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const pad = window.innerWidth < 1024 ? 20 : 48;
    const availW = Math.max(200, el.clientWidth - pad);
    const availH = Math.max(260, el.clientHeight - pad);
    const next = Math.min(availW / CANVAS_WIDTH, availH / CANVAS_HEIGHT, 0.85);
    setZoom(Math.max(0.16, Number(next.toFixed(3))));
  }, []);

  useEffect(() => {
    computeFitZoom();
    window.addEventListener('resize', computeFitZoom);
    return () => window.removeEventListener('resize', computeFitZoom);
  }, [computeFitZoom]);

  // Apply CSS display dimensions to Fabric canvas whenever zoom changes (keeps 1080x1920 logical space intact!)
  useEffect(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.setDimensions(
      {
        width: `${Math.round(CANVAS_WIDTH * zoom)}px`,
        height: `${Math.round(CANVAS_HEIGHT * zoom)}px`,
      },
      { cssOnly: true }
    );
  }, [zoom]);

  // Initialize Fabric canvas & load initial design / review / movie / template
  useEffect(() => {
    if (!canvasElRef.current) return;
    let disposed = false;

    const canvas = new Canvas(canvasElRef.current, {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      preserveObjectStacking: true,
      selection: false,
      backgroundColor: '#0b1220',
    });
    fabricRef.current = canvas;

    // Initial CSS sizing
    canvas.setDimensions(
      {
        width: `${Math.round(CANVAS_WIDTH * zoom)}px`,
        height: `${Math.round(CANVAS_HEIGHT * zoom)}px`,
      },
      { cssOnly: true }
    );

    const detachGuides = attachSnapGuides(
      canvas,
      () => snapEnabledRef.current,
      (guides) => setActiveGuides(guides)
    );

    const onSelectChange = () => syncLayersAndSelection();
    const onLiveTransform = () => {
      const active = canvas.getActiveObject() || null;
      setSelectedProps(extractSelectedProps(active));
    };
    const onModified = () => {
      syncLayersAndSelection();
      pushHistory();
    };
    const onTextExited = () => {
      syncLayersAndSelection();
      pushHistory();
    };

    canvas.on('selection:created', onSelectChange);
    canvas.on('selection:updated', onSelectChange);
    canvas.on('selection:cleared', onSelectChange);
    canvas.on('object:moving', onLiveTransform);
    canvas.on('object:scaling', onLiveTransform);
    canvas.on('object:rotating', onLiveTransform);
    canvas.on('object:modified', onModified);
    canvas.on('text:editing:exited', onTextExited);

    async function bootstrap() {
      setInitializing(true);
      await preloadAllStudioFonts();

      // Load settings, reviews & TMDB status in parallel
      const [settingsRes, reviewsRes] = await Promise.allSettled([
        api.getSettings(),
        api.getReviews({ sort: 'date_desc' }),
      ]);

      if (disposed) return;

      let loadedSettings: UserSettings | null = null;
      let tmdbConfigured = false;

      if (settingsRes.status === 'fulfilled') {
        loadedSettings = settingsRes.value.settings;
        setSettings(loadedSettings);
        setTmdbStatus(settingsRes.value.tmdb);
        tmdbConfigured = settingsRes.value.tmdb.configured;
        setSnapEnabled(loadedSettings.snapToGuides);
        setSafeZoneVisible(loadedSettings.showSafeZones);
      }

      if (reviewsRes.status === 'fulfilled') {
        setReviews(reviewsRes.value.reviews);
      }

      // Case 1: Load existing saved design by ID
      if (routeDesignId) {
        try {
          const { design } = await api.getDesign(routeDesignId);
          if (disposed) return;
          setDesignId(design.id);
          setDesignTitle(design.title);

          const bg: StoryBackgroundConfig = {
            ...DEFAULT_BACKGROUND,
            ...(design.backgroundConfig || {}),
          };
          setBackground(bg);
          backgroundRef.current = bg;

          historyRef.current.restoring = true;
          await canvas.loadFromJSON(design.canvasJson);
          canvas.getObjects().forEach((obj) => {
            const f = obj as FrameFabricObject;
            applyStudioControlStyle(obj, showHandlesRef.current);
            if (f.locked) setObjectLocked(obj, true);
          });
          await applyCanvasBackground(canvas, bg);
          canvas.renderAll();
          historyRef.current.restoring = false;

          syncLayersAndSelection();
          historyRef.current.stack = [];
          historyRef.current.index = -1;
          pushHistory(bg);
          setDirty(false);

          if (design.tmdbMovieId && tmdbConfigured) {
            api.getTmdbMovie(design.tmdbMovieId).then((m) => !disposed && setLoadedMovie(m)).catch(() => {});
          }
          setInitializing(false);
          return;
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Could not load saved design.', 'error');
        }
      }

      // Case 2: New design seeded from Review, TMDB Movie, or clean default
      const navState = (location.state || {}) as {
        fromReview?: LetterboxdReview;
        fromMovie?: TmdbMovieDetail;
        customRating?: number;
        customReviewText?: string;
      };

      const nextSeed: StorySeedData = {
        ...DEFAULT_SEED_DATA,
        username: loadedSettings?.username || DEFAULT_SEED_DATA.username,
        avatarUrl: loadedSettings?.avatarUrl || null,
        starColor: loadedSettings?.defaultStarColor || '#00e054',
        showBranding: loadedSettings?.defaultShowBranding !== false,
      };

      let initialTripleBackdrops: [string | null, string | null, string | null] | null = null;
      if (handoffId) {
        try {
          const { handoff } = await api.getExtensionHandoff(handoffId);
          if (!disposed) {
            nextSeed.username = handoff.username || nextSeed.username;
            nextSeed.avatarUrl = handoff.avatarUrl || nextSeed.avatarUrl;
            nextSeed.movieTitle = handoff.movieTitle || nextSeed.movieTitle;
            nextSeed.movieYear = handoff.movieYear || '';
            nextSeed.rating = handoff.rating ?? 5;
            nextSeed.reviewText = handoff.reviewText || '';
            // Preserve the EXACT custom poster & backdrop from the user's Letterboxd page!
            nextSeed.posterUrl = handoff.posterUrl || null;
            nextSeed.backdropUrl = handoff.backdropUrl || null;
            nextSeed.tmdbMovieId = handoff.tmdbMovieId || null;
            setDesignTitle(`${handoff.movieTitle} Story`);

            // Also load TMDB alternate backdrops/posters & director while keeping their exact Letterboxd poster/backdrop first
            if (tmdbConfigured) {
              try {
                let matchId = handoff.tmdbMovieId || null;
                if (!matchId && handoff.movieTitle) {
                  const search = await api.searchTmdb(
                    handoff.movieTitle,
                    handoff.movieYear || undefined
                  );
                  matchId = search.results[0]?.id || null;
                }
                if (matchId && !disposed) {
                  const detail = await api.getTmdbMovie(matchId);
                  if (!disposed) {
                    setLoadedMovie(detail);
                    nextSeed.tmdbMovieId = detail.id;
                    if (!nextSeed.posterUrl) nextSeed.posterUrl = detail.posterUrl;
                    if (!nextSeed.backdropUrl) nextSeed.backdropUrl = detail.backdropUrl;
                    if (detail.directors.length > 0) {
                      nextSeed.director = detail.directors.map((d) => d.name).join(', ');
                    }
                  }
                }
              } catch {
                // Keep exact Letterboxd assets cleanly
              }
            }
          }
        } catch {
          notify('Could not load Letterboxd extension handoff.', 'error');
        }
      } else if (navState.fromReview) {
        const r = navState.fromReview;
        const preferredReviewPoster = r.customPosterUrl || r.posterUrl || r.tmdbPosterUrl || null;
        nextSeed.movieTitle = r.title;
        nextSeed.movieYear = r.year ? String(r.year) : '';
        nextSeed.rating = r.rating ?? 4;
        nextSeed.reviewText = r.reviewText || '';
        nextSeed.watchedDate = r.watchedDate || r.loggedDate || '';
        nextSeed.director = '';
        nextSeed.reviewId = r.id;
        nextSeed.posterUrl = preferredReviewPoster;
        nextSeed.tmdbMovieId = r.tmdbMovieId || null;
        setDesignTitle(`${r.title} Story`);

        // Automatically enrich with TMDB backdrops & metadata, while ALWAYS preserving Letterboxd/custom poster first!
        if (tmdbConfigured) {
          try {
            let matchId = r.tmdbMovieId || null;
            if (!matchId) {
              const search = await api.searchTmdb(r.title, r.year ? String(r.year) : undefined);
              matchId = search.results[0]?.id || null;
            }
            if (matchId && !disposed) {
              const detail = await api.getTmdbMovie(matchId);
              if (!disposed) {
                setLoadedMovie(detail);
                nextSeed.posterUrl = preferredReviewPoster || detail.posterUrl;
                nextSeed.backdropUrl = detail.backdropUrl;
                nextSeed.tmdbMovieId = detail.id;
                if (detail.directors.length > 0) {
                  nextSeed.director = detail.directors.map((d) => d.name).join(', ');
                }
                if (initialLayout === 'triple') {
                  const urls = detail.backdrops.map((b) => b.fullUrl).filter(Boolean) as string[];
                  initialTripleBackdrops = [
                    urls[0] || detail.backdropUrl || null,
                    urls[1] || urls[0] || null,
                    urls[2] || urls[1] || urls[0] || null,
                  ];
                }
              }
            }
          } catch {
            // Proceed cleanly with Letterboxd poster if TMDB lookup fails
          }
        }
      } else if (navState.fromMovie) {
        const m = navState.fromMovie;
        setLoadedMovie(m);
        nextSeed.movieTitle = m.title;
        nextSeed.movieYear = m.releaseYear || '';
        nextSeed.director = m.directors.map((d) => d.name).join(', ');
        nextSeed.posterUrl = m.posterUrl;
        nextSeed.backdropUrl = m.backdropUrl;
        nextSeed.tmdbMovieId = m.id;
        nextSeed.rating = navState.customRating ?? 4.5;
        nextSeed.reviewText = navState.customReviewText ?? '';
        if (initialLayout === 'triple') {
          const urls = m.backdrops.map((b) => b.fullUrl).filter(Boolean) as string[];
          initialTripleBackdrops = [
            urls[0] || m.backdropUrl || null,
            urls[1] || urls[0] || null,
            urls[2] || urls[1] || urls[0] || null,
          ];
        }
        setDesignTitle(`${m.title} Story`);
      } else {
        // When TMDB is connected and user opens a blank editor, automatically load a real trending film's
        // backdrop & poster as a crisp default showcase
        if (tmdbConfigured) {
          try {
            const trending = await api.getTmdbTrending();
            const pick = trending.results.find((m) => m.backdropUrl && m.posterUrl) || trending.results[0];
            if (pick && !disposed) {
              const detail = await api.getTmdbMovie(pick.id);
              if (!disposed) {
                setLoadedMovie(detail);
                nextSeed.movieTitle = detail.title;
                nextSeed.movieYear = detail.releaseYear || '';
                nextSeed.director = detail.directors.map((d) => d.name).join(', ');
                nextSeed.posterUrl = detail.posterUrl;
                nextSeed.backdropUrl = detail.backdropUrl;
                nextSeed.tmdbMovieId = detail.id;
                if (initialLayout === 'triple') {
                  const urls = detail.backdrops.map((b) => b.fullUrl).filter(Boolean) as string[];
                  initialTripleBackdrops = [
                    urls[0] || detail.backdropUrl || null,
                    urls[1] || urls[0] || null,
                    urls[2] || urls[1] || urls[0] || null,
                  ];
                }
              }
            }
          } catch {
            // Fall back cleanly to default seed
          }
        }
        setDesignTitle(`${nextSeed.movieTitle} Story`);
      }

      if (disposed) return;
      setSeedData(nextSeed);

      historyRef.current.restoring = true;
      let appliedBg = await buildSimpleStoryCanvas(canvas, nextSeed, 'center');
      if (initialLayout === 'triple') {
        appliedBg = {
          ...appliedBg,
          type: 'triple',
          tripleImages: initialTripleBackdrops || [
            nextSeed.backdropUrl || null,
            null,
            null,
          ],
          triplePanX: [50, 50, 50],
          tripleGap: 6,
          imageBlur: 0,
          overlayOpacity: 0.14,
        };
        await applyCanvasBackground(canvas, appliedBg);
      }
      historyRef.current.restoring = false;

      setBackground(appliedBg);
      backgroundRef.current = appliedBg;
      syncLayersAndSelection();

      historyRef.current.stack = [];
      historyRef.current.index = -1;
      pushHistory(appliedBg);
      setDirty(false);
      setInitializing(false);
    }

    bootstrap();

    return () => {
      disposed = true;
      detachGuides();
      canvas.dispose();
      fabricRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeDesignId]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;

      const canvas = fabricRef.current;
      if (!canvas) return;
      const active = canvas.getActiveObject();
      if (active && isTextObject(active) && active.isEditing) return;

      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && active) {
        const f = active as FrameFabricObject;
        if (!f.locked) {
          e.preventDefault();
          canvas.remove(active);
          canvas.discardActiveObject();
          canvas.renderAll();
          syncLayersAndSelection();
          pushHistory();
        }
        return;
      }

      if (active && !(active as FrameFabricObject).locked) {
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          active.set('left', (active.left || 0) - step);
          active.setCoords();
          canvas.renderAll();
          syncLayersAndSelection();
          pushHistory();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          active.set('left', (active.left || 0) + step);
          active.setCoords();
          canvas.renderAll();
          syncLayersAndSelection();
          pushHistory();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          active.set('top', (active.top || 0) - step);
          active.setCoords();
          canvas.renderAll();
          syncLayersAndSelection();
          pushHistory();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          active.set('top', (active.top || 0) + step);
          active.setCoords();
          canvas.renderAll();
          syncLayersAndSelection();
          pushHistory();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, syncLayersAndSelection, pushHistory]);

  // Helper to locate an object by frameId
  const findObjectByFrameId = (frameId: string): FrameFabricObject | undefined => {
    const canvas = fabricRef.current;
    if (!canvas) return undefined;
    return canvas.getObjects().find((o) => (o as FrameFabricObject).frameId === frameId) as
      | FrameFabricObject
      | undefined;
  };

  // Extract current live text/star values before switching template so user edits aren't lost
  const collectLiveSeed = (): StorySeedData => {
    const canvas = fabricRef.current;
    const live = { ...seedData };
    if (!canvas) return live;
    for (const obj of canvas.getObjects()) {
      const f = obj as FrameFabricObject;
      if (f.frameRole === 'story-card' && f.frameMeta?.storyCard) {
        const sc = f.frameMeta.storyCard;
        live.movieTitle = sc.movieTitle;
        live.reviewText = sc.reviewText;
        live.rating = sc.rating;
        live.posterUrl = sc.posterUrl;
        live.avatarUrl = sc.avatarUrl;
        live.starColor = sc.starColor;
        live.showBranding = sc.showBranding;
        return live;
      }
      if (f.frameRole === 'title' && isTextObject(obj) && obj.text) live.movieTitle = obj.text;
      if (f.frameRole === 'review' && isTextObject(obj) && obj.text) {
        live.reviewText = obj.text.replace(/^[“"]|[”"]$/g, '');
      }
      if (f.frameRole === 'username' && isTextObject(obj) && obj.text) {
        live.username = obj.text.replace(/^@+/, '');
      }
      if (f.frameRole === 'stars' && f.frameMeta?.rating !== undefined) {
        live.rating = f.frameMeta.rating;
      }
    }
    return live;
  };

  const handleAlignStack = (anchor: 'left' | 'center' | 'right') => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const targetX = anchor === 'left' ? 320 : anchor === 'right' ? 760 : CANVAS_WIDTH / 2;
    const stackRoles = new Set([
      'story-card',
      'poster',
      'avatar',
      'title',
      'stars',
      'branding',
      'review',
      'year',
      'username',
    ]);
    for (const obj of canvas.getObjects()) {
      const f = obj as FrameFabricObject;
      if (f.frameRole && stackRoles.has(f.frameRole) && !f.locked) {
        const center = obj.getCenterPoint();
        obj.set('left', (obj.left || 0) + (targetX - center.x));
        obj.setCoords();
      }
    }
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  // Zero-drift Story Card updater: preserves exact position, scale, rotation, opacity & z-index
  const updateStoryCard = async (
    patch: Partial<StoryCardMeta>,
    commitHistory = true
  ): Promise<boolean> => {
    const canvas = fabricRef.current;
    if (!canvas) return false;
    const active = canvas.getActiveObject() as FrameFabricObject | undefined;
    const card =
      active && active.frameRole === 'story-card'
        ? active
        : (canvas.getObjects().find((o) => (o as FrameFabricObject).frameRole === 'story-card') as
            | FrameFabricObject
            | undefined);

    if (!card || !card.frameMeta?.storyCard) return false;

    if (patch.fontFamily) {
      await ensureFontLoaded(patch.fontFamily);
    }

    const prevCenter = card.getCenterPoint();
    const prevScaleX = card.scaleX ?? 1;
    const prevScaleY = card.scaleY ?? 1;
    const prevAngle = card.angle ?? 0;
    const prevOpacity = card.opacity ?? 1;
    const prevHeight = card.height ?? 0;
    const zIndex = canvas.getObjects().indexOf(card);
    const wasSelected = canvas.getActiveObject() === card;

    const nextMeta: StoryCardMeta = {
      ...card.frameMeta.storyCard,
      ...patch,
    };

    const rebuilt = await createStoryCardGroup(nextMeta, {
      left: prevCenter.x,
      top: prevCenter.y,
      existingId: card.frameId,
      name: card.frameName || 'Story Card',
    });

    // Keep poster rock-solid in place if total height changed (e.g. typing a longer review)
    const newHeight = rebuilt.height ?? prevHeight;
    const deltaY = Math.abs(prevAngle) < 0.5 ? ((newHeight - prevHeight) / 2) * prevScaleY : 0;

    rebuilt.set({
      left: prevCenter.x,
      top: prevCenter.y + deltaY,
      scaleX: prevScaleX,
      scaleY: prevScaleY,
      angle: prevAngle,
      opacity: prevOpacity,
    });
    applyStudioControlStyle(rebuilt, showHandlesRef.current);
    rebuilt.setCoords();

    canvas.remove(card);
    canvas.add(rebuilt);
    if (zIndex >= 0) {
      canvas.moveObjectTo(rebuilt, zIndex);
    }
    if (wasSelected && showHandlesRef.current) {
      canvas.setActiveObject(rebuilt);
    } else {
      canvas.discardActiveObject();
    }
    canvas.renderAll();
    syncLayersAndSelection();
    if (commitHistory) {
      pushHistory();
    }
    return true;
  };

  const handleUngroupStoryCard = () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject() as FrameFabricObject | undefined;
    if (!active || active.frameRole !== 'story-card' || active.type !== 'group') return;

    const group = active as unknown as Group;
    const items = group.removeAll();
    canvas.remove(group);

    items.forEach((child, idx) => {
      const f = child as FrameFabricObject;
      if (!f.frameId) {
        f.frameId = genFrameId('item');
        f.frameName = f.frameName || `Card Item ${idx + 1}`;
        f.frameRole = f.frameRole || (isTextObject(child) ? 'custom-text' : 'decoration');
      }
      applyStudioControlStyle(child);
      canvas.add(child);
    });

    canvas.discardActiveObject();
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
    notify('Story Card ungrouped into separate layers.', 'info');
  };

  const handleBackgroundChange = async (next: StoryBackgroundConfig, commitHistory = true) => {
    const canvas = fabricRef.current;
    setBackground(next);
    backgroundRef.current = next;
    if (!canvas) return;
    await applyCanvasBackground(canvas, next);
    if (commitHistory) {
      pushHistory(next);
    }
  };

  const handleUploadBackground = async (file: File, tripleSlotIndex?: number) => {
    try {
      const uploaded = await api.uploadImage(file);
      if (typeof tripleSlotIndex === 'number') {
        const currentSlots = backgroundRef.current.tripleImages || [null, null, null];
        const nextSlots: [string | null, string | null, string | null] = [...currentSlots] as [
          string | null,
          string | null,
          string | null,
        ];
        nextSlots[tripleSlotIndex] = uploaded.url;
        const next: StoryBackgroundConfig = {
          ...backgroundRef.current,
          type: 'triple',
          tripleImages: nextSlots,
          triplePanX: backgroundRef.current.triplePanX || [50, 50, 50],
          tripleGap: backgroundRef.current.tripleGap ?? 6,
        };
        await handleBackgroundChange(next);
        notify(`Frame ${tripleSlotIndex + 1} updated.`, 'success');
        return;
      }

      const next: StoryBackgroundConfig = {
        ...backgroundRef.current,
        type: 'image',
        imageUrl: uploaded.url,
        imageBlur: 0,
        overlayOpacity: 0.14,
        vignette: true,
      };
      await handleBackgroundChange(next);
      notify('Custom background applied.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Background upload failed.', 'error');
    }
  };

  const handleUploadPoster = async (file: File) => {
    try {
      const uploaded = await api.uploadImage(file);
      setSeedData((s) => ({ ...s, posterUrl: uploaded.url }));
      await replaceRoleImage('poster', uploaded.url);
      notify('Movie poster updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Poster upload failed.', 'error');
    }
  };

  const handleApplyBackdropUrl = async (rawUrl: string, tripleSlotIndex?: number) => {
    try {
      const uploaded = await api.uploadImageFromUrl(rawUrl);
      if (typeof tripleSlotIndex === 'number') {
        const currentSlots = backgroundRef.current.tripleImages || [null, null, null];
        const nextSlots: [string | null, string | null, string | null] = [...currentSlots] as [
          string | null,
          string | null,
          string | null,
        ];
        nextSlots[tripleSlotIndex] = uploaded.url;
        await handleBackgroundChange({
          ...backgroundRef.current,
          type: 'triple',
          tripleImages: nextSlots,
          triplePanX: backgroundRef.current.triplePanX || [50, 50, 50],
          tripleGap: backgroundRef.current.tripleGap ?? 6,
        });
        notify(`Frame ${tripleSlotIndex + 1} updated from URL.`, 'success');
      } else {
        await handleBackgroundChange({
          ...backgroundRef.current,
          type: 'image',
          imageUrl: uploaded.url,
          imageBlur: 0,
          overlayOpacity: 0.14,
          vignette: true,
        });
        notify('Backdrop applied from URL.', 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load backdrop URL.', 'error');
    }
  };

  const handleApplyPosterUrl = async (rawUrl: string) => {
    try {
      const uploaded = await api.uploadImageFromUrl(rawUrl);
      setSeedData((s) => ({ ...s, posterUrl: uploaded.url }));
      await replaceRoleImage('poster', uploaded.url);
      notify('Movie poster updated from URL.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load poster URL.', 'error');
    }
  };

  // Global Ctrl+V clipboard paste support (images or direct https:// image URLs)
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inInput) return;

      const canvas = fabricRef.current;
      const active = canvas?.getActiveObject();
      if (active && isTextObject(active) && active.isEditing) return;

      const dt = e.clipboardData;
      if (!dt) return;

      const wantsPoster =
        pasteTargetRef.current === 'poster' ||
        (active && (active as FrameFabricObject).frameRole === 'poster');

      const imgFile = Array.from(dt.files).find((f) => f.type.startsWith('image/'));
      if (imgFile) {
        e.preventDefault();
        if (wantsPoster) {
          await handleUploadPoster(imgFile);
        } else if (backgroundRef.current.type === 'triple') {
          const slot = activeTripleSlotRef.current;
          await handleUploadBackground(imgFile, slot);
          setActiveTripleSlot(((slot + 1) % 3) as 0 | 1 | 2);
        } else {
          await handleUploadBackground(imgFile);
        }
        return;
      }

      const pastedText = dt.getData('text/plain').trim();
      if (pastedText && /^https?:\/\/\S+$/i.test(pastedText)) {
        e.preventDefault();
        if (wantsPoster) {
          await handleApplyPosterUrl(pastedText);
        } else if (backgroundRef.current.type === 'triple') {
          const slot = activeTripleSlotRef.current;
          await handleApplyBackdropUrl(pastedText, slot);
          setActiveTripleSlot(((slot + 1) % 3) as 0 | 1 | 2);
        } else {
          await handleApplyBackdropUrl(pastedText);
        }
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Toggle any Story element ON/OFF (updates unified Story Card in place, or toggles standalone layer if ungrouped)
  const handleToggleStoryElement = async (key: StoryToggleKey) => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    const nextVal = !elementVisibility[key];
    const updatedCard = await updateStoryCard({ [key]: nextVal }, true);
    if (updatedCard) return;

    const roleMap: Record<StoryToggleKey, 'poster' | 'avatar' | 'username' | 'title' | 'year' | 'stars' | 'branding' | 'review'> = {
      showPoster: 'poster',
      showAvatar: 'avatar',
      showUsername: 'username',
      showTitle: 'title',
      showYear: 'year',
      showStars: 'stars',
      showBranding: 'branding',
      showReview: 'review',
    };
    const role = roleMap[key];
    const existing = canvas.getObjects().find((o) => (o as FrameFabricObject).frameRole === role);
    if (existing) {
      existing.set('visible', nextVal);
      if (!nextVal && canvas.getActiveObject() === existing) {
        canvas.discardActiveObject();
      }
      canvas.renderAll();
      syncLayersAndSelection();
      pushHistory();
      return;
    }

    if (nextVal) {
      let obj: FabricObject;
      if (role === 'poster') {
        obj = await createPosterElement({
          posterUrl: seedData.posterUrl,
          movieTitle: seedData.movieTitle,
          movieYear: seedData.movieYear,
          left: CANVAS_WIDTH / 2,
          top: 660,
          width: 360,
          height: 540,
        });
      } else if (role === 'avatar') {
        obj = await createAvatarElement({
          avatarUrl: seedData.avatarUrl || settings?.avatarUrl || null,
          username: seedData.username,
          left: CANVAS_WIDTH / 2,
          top: 390,
          size: 82,
        });
      } else if (role === 'username') {
        obj = tagFrameObject(
          new Textbox(`@${seedData.username.replace(/^@+/, '')}`, {
            left: CANVAS_WIDTH / 2,
            top: 340,
            width: 420,
            fontFamily: 'Space Grotesk',
            fontSize: 28,
            fontWeight: '600',
            fill: '#e2e8f0',
            textAlign: 'center',
            originX: 'center',
            originY: 'center',
          }),
          'username',
          'Username'
        );
      } else if (role === 'title') {
        obj = tagFrameObject(
          new Textbox(seedData.movieTitle || 'Movie Title', {
            left: CANVAS_WIDTH / 2,
            top: 980,
            width: 560,
            fontFamily: 'DM Sans',
            fontSize: 38,
            fontWeight: '700',
            fill: '#ffffff',
            textAlign: 'center',
            originX: 'center',
            originY: 'center',
          }),
          'title',
          'Movie Title'
        );
      } else if (role === 'year') {
        obj = tagFrameObject(
          new Textbox(seedData.movieYear || '2024', {
            left: CANVAS_WIDTH / 2,
            top: 1030,
            width: 240,
            fontFamily: 'JetBrains Mono',
            fontSize: 22,
            charSpacing: 140,
            fill: '#cbd5e1',
            textAlign: 'center',
            originX: 'center',
            originY: 'center',
          }),
          'year',
          'Release Year'
        );
      } else if (role === 'stars') {
        obj = createStarRatingGroup({
          rating: seedData.rating || 5,
          starColor: seedData.starColor || '#00e054',
          showEmpty: false,
          left: CANVAS_WIDTH / 2,
          top: 1070,
        });
      } else if (role === 'branding') {
        obj = createLetterboxdBranding({ left: CANVAS_WIDTH / 2, top: 1140, style: 'classic' });
      } else {
        obj = tagFrameObject(
          new Textbox(seedData.reviewText || 'Write your review...', {
            left: CANVAS_WIDTH / 2,
            top: 1280,
            width: 580,
            fontFamily: 'DM Sans',
            fontSize: 28,
            fill: '#f8fafc',
            textAlign: 'center',
            lineHeight: 1.45,
            originX: 'center',
            originY: 'center',
          }),
          'review',
          'Review Text'
        );
      }
      canvas.add(obj);
      canvas.setActiveObject(obj);
      canvas.renderAll();
      syncLayersAndSelection();
      pushHistory();
    }
  };

  const handleAddElement = async (
    kind:
      | 'custom-text'
      | 'divider'
      | 'quote-mark'
      | 'glass-card'
      | 'film-strip'
      | 'corner-frame'
      | 'pill-badge'
  ) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    let obj: FabricObject;

    if (kind === 'custom-text') {
      obj = tagFrameObject(
        new Textbox('Custom cinematic text', {
          left: CANVAS_WIDTH / 2,
          top: CANVAS_HEIGHT / 2,
          width: 640,
          fontFamily: 'DM Sans',
          fontSize: 40,
          fill: '#ffffff',
          textAlign: 'center',
          originX: 'center',
          originY: 'center',
        }),
        'custom-text',
        'Custom Text'
      );
    } else {
      obj = createDecorativeElement(kind, seedData.starColor || '#00e054');
    }

    canvas.add(obj);
    canvas.setActiveObject(obj);
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  const getPrimaryTargetObject = (): FabricObject | null => {
    const canvas = fabricRef.current;
    if (!canvas) return null;
    const active = canvas.getActiveObject();
    if (active) return active;
    if (selectedFrameId) {
      const byId = findObjectByFrameId(selectedFrameId);
      if (byId) return byId;
    }
    return (
      canvas.getObjects().find((o) => (o as FrameFabricObject).frameRole === 'story-card') || null
    );
  };

  // Update selected object properties from Inspector
  const handleUpdateProp = async (patch: Record<string, unknown>, commitHistory = true) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = getPrimaryTargetObject();
    if (!obj) return;
    const f = obj as FrameFabricObject;

    if (typeof patch.frameName === 'string') {
      f.frameName = patch.frameName;
    }

    if (typeof patch.fontFamily === 'string') {
      await ensureFontLoaded(patch.fontFamily);
      obj.set('fontFamily', patch.fontFamily);
    }

    if (typeof patch.uniformScale === 'number') {
      obj.set({ scaleX: patch.uniformScale, scaleY: patch.uniformScale });
    }

    if (typeof patch.targetWidth === 'number') {
      if (isTextObject(obj)) {
        obj.set({ width: patch.targetWidth, scaleX: 1 });
      } else {
        const baseW = obj.width || 100;
        obj.set('scaleX', patch.targetWidth / baseW);
      }
    }

    if (typeof patch.targetHeight === 'number') {
      const baseH = obj.height || 100;
      obj.set('scaleY', patch.targetHeight / baseH);
    }

    if (typeof patch.toggleShadow === 'boolean') {
      obj.set(
        'shadow',
        patch.toggleShadow
          ? new Shadow({ color: 'rgba(0,0,0,0.65)', blur: 20, offsetX: 0, offsetY: 8 })
          : null
      );
    }

    const directKeys = [
      'left',
      'top',
      'angle',
      'opacity',
      'text',
      'fontSize',
      'fontWeight',
      'fontStyle',
      'underline',
      'textAlign',
      'lineHeight',
      'charSpacing',
      'fill',
      'stroke',
      'strokeWidth',
      'rx',
      'ry',
    ];

    for (const k of directKeys) {
      if (patch[k] !== undefined) {
        obj.set(k as keyof FabricObject, patch[k]);
      }
    }

    obj.setCoords();
    canvas.renderAll();
    syncLayersAndSelection();
    if (commitHistory) {
      pushHistory();
    }
  };

  // Update Star Rating Group by rebuilding with preserved transform & z-index
  const handleUpdateStars = (patch: {
    rating?: number;
    starColor?: string;
    showEmpty?: boolean;
    starSize?: number;
    starGap?: number;
  }) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const obj = canvas.getActiveObject() as FrameFabricObject | undefined;
    if (!obj || obj.frameRole !== 'stars') return;

    const meta = obj.frameMeta || {};
    const zIndex = canvas.getObjects().indexOf(obj);

    const rebuilt = createStarRatingGroup({
      rating: patch.rating ?? meta.rating ?? 4.5,
      starColor: patch.starColor ?? meta.starColor ?? '#00e054',
      showEmpty: patch.showEmpty ?? meta.showEmpty ?? true,
      starSize: patch.starSize ?? meta.starSize ?? 48,
      starGap: patch.starGap ?? meta.starGap ?? 10,
      left: obj.left,
      top: obj.top,
      originX: (obj.originX as 'left' | 'center' | 'right') || 'center',
      originY: (obj.originY as 'top' | 'center' | 'bottom') || 'center',
      existingId: obj.frameId,
      name: obj.frameName,
    });

    rebuilt.set({
      angle: obj.angle,
      scaleX: obj.scaleX,
      scaleY: obj.scaleY,
      opacity: obj.opacity,
    });

    canvas.remove(obj);
    canvas.add(rebuilt);
    if (zIndex >= 0) {
      canvas.moveObjectTo(rebuilt, zIndex);
    }
    canvas.setActiveObject(rebuilt);
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  // Replace poster or avatar image without EVER shifting position or size
  const replaceRoleImage = async (role: 'poster' | 'avatar', imageUrl: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;

    // If a unified Story Card exists on canvas, update it in-place with zero drift!
    const updatedCard = await updateStoryCard(
      role === 'poster' ? { posterUrl: imageUrl } : { avatarUrl: imageUrl, showAvatar: true },
      true
    );
    if (updatedCard) return;

    const active = canvas.getActiveObject() as FrameFabricObject | undefined;
    const target =
      active && active.frameRole === role
        ? active
        : (canvas.getObjects().find((o) => (o as FrameFabricObject).frameRole === role) as
            | FrameFabricObject
            | undefined);

    if (!target) {
      if (role === 'poster') {
        const poster = await createPosterElement({
          posterUrl: imageUrl,
          movieTitle: seedData.movieTitle,
          movieYear: seedData.movieYear,
          left: CANVAS_WIDTH / 2,
          top: CANVAS_HEIGHT / 2,
          width: 360,
          height: 540,
        });
        canvas.add(poster);
        canvas.setActiveObject(poster);
        canvas.renderAll();
        syncLayersAndSelection();
        pushHistory();
      }
      return;
    }

    const zIndex = canvas.getObjects().indexOf(target);
    const center = target.getCenterPoint();
    const w = target.getScaledWidth();
    const h = target.getScaledHeight();

    const replacement =
      role === 'poster'
        ? await createPosterElement({
            posterUrl: imageUrl,
            movieTitle: seedData.movieTitle,
            movieYear: seedData.movieYear,
            left: center.x,
            top: center.y,
            width: w,
            height: h,
            cornerRadius: target.frameMeta?.cornerRadius ?? 14,
            existingId: target.frameId,
          })
        : await createAvatarElement({
            avatarUrl: imageUrl,
            username: seedData.username,
            left: center.x,
            top: center.y,
            size: Math.max(w, h),
            existingId: target.frameId,
          });

    replacement.set({ angle: target.angle, opacity: target.opacity });
    replacement.setCoords();
    canvas.remove(target);
    canvas.add(replacement);
    if (zIndex >= 0) canvas.moveObjectTo(replacement, zIndex);
    canvas.setActiveObject(replacement);
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  const handleReplaceSelectedImageFile = async (
    file: File,
    roleOverride?: 'poster' | 'avatar'
  ) => {
    const canvas = fabricRef.current;
    const active = canvas?.getActiveObject() as FrameFabricObject | undefined;
    const role =
      roleOverride ||
      (active?.frameRole === 'poster' || active?.frameRole === 'avatar' ? active.frameRole : null);
    if (!role) return;
    try {
      const uploaded = await api.uploadImage(file);
      await replaceRoleImage(role, uploaded.url);
      if (role === 'poster') {
        setSeedData((s) => ({ ...s, posterUrl: uploaded.url }));
      } else {
        setSeedData((s) => ({ ...s, avatarUrl: uploaded.url }));
      }
      notify('Image updated on canvas.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    }
  };

  // Alignment helpers
  const handleAlign = (direction: 'left' | 'centerH' | 'right' | 'top' | 'centerV' | 'bottom') => {
    const canvas = fabricRef.current;
    const obj = getPrimaryTargetObject();
    if (!canvas || !obj) return;

    const bounds = obj.getBoundingRect();
    const margin = 72;

    switch (direction) {
      case 'left':
        obj.set('left', (obj.left || 0) + (margin - bounds.left));
        break;
      case 'centerH':
        obj.set('left', (obj.left || 0) + (CANVAS_WIDTH / 2 - (bounds.left + bounds.width / 2)));
        break;
      case 'right':
        obj.set('left', (obj.left || 0) + (CANVAS_WIDTH - margin - (bounds.left + bounds.width)));
        break;
      case 'top':
        obj.set('top', (obj.top || 0) + (160 - bounds.top));
        break;
      case 'centerV':
        obj.set('top', (obj.top || 0) + (CANVAS_HEIGHT / 2 - (bounds.top + bounds.height / 2)));
        break;
      case 'bottom':
        obj.set('top', (obj.top || 0) + (CANVAS_HEIGHT - 160 - (bounds.top + bounds.height)));
        break;
    }

    obj.setCoords();
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  const handleFlip = (axis: 'x' | 'y') => {
    const canvas = fabricRef.current;
    const obj = getPrimaryTargetObject();
    if (!canvas || !obj) return;
    if (axis === 'x') obj.set('flipX', !obj.flipX);
    else obj.set('flipY', !obj.flipY);
    canvas.renderAll();
    pushHistory();
  };

  const handleDuplicateSelected = async () => {
    const canvas = fabricRef.current;
    const obj = getPrimaryTargetObject() as FrameFabricObject | null;
    if (!canvas || !obj) return;
    const cloned = (await obj.clone(CUSTOM_SERIALIZE_PROPS)) as FrameFabricObject;
    cloned.set({
      left: (obj.left || 0) + 28,
      top: (obj.top || 0) + 28,
    });
    cloned.frameId = genFrameId(obj.frameRole || 'layer');
    cloned.frameName = `${obj.frameName || 'Layer'} Copy`;
    cloned.locked = false;
    setObjectLocked(cloned, false);
    applyStudioControlStyle(cloned);
    canvas.add(cloned);
    canvas.setActiveObject(cloned);
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  // Layer actions
  const handleSelectLayer = (frameId: string) => {
    const canvas = fabricRef.current;
    const obj = findObjectByFrameId(frameId);
    if (!canvas || !obj) return;
    if (!obj.locked) {
      canvas.setActiveObject(obj);
      canvas.renderAll();
    }
    setSelectedFrameId(frameId);
    setSelectedProps(extractSelectedProps(obj));
  };

  const handleRenameLayer = (frameId: string, newName: string) => {
    const obj = findObjectByFrameId(frameId);
    if (!obj) return;
    obj.frameName = newName;
    syncLayersAndSelection();
    pushHistory();
  };

  const handleToggleVisible = (frameId: string) => {
    const canvas = fabricRef.current;
    const obj = findObjectByFrameId(frameId);
    if (!canvas || !obj) return;
    obj.set('visible', !obj.visible);
    if (!obj.visible && canvas.getActiveObject() === obj) {
      canvas.discardActiveObject();
    }
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  const handleToggleLock = (frameId: string) => {
    const canvas = fabricRef.current;
    const obj = findObjectByFrameId(frameId);
    if (!canvas || !obj) return;
    const nextLocked = !obj.locked;
    setObjectLocked(obj, nextLocked);
    if (nextLocked && canvas.getActiveObject() === obj) {
      canvas.discardActiveObject();
    }
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  const handleMoveLayerUp = (frameId: string) => {
    const canvas = fabricRef.current;
    const obj = findObjectByFrameId(frameId);
    if (!canvas || !obj) return;
    canvas.bringObjectForward(obj);
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  const handleMoveLayerDown = (frameId: string) => {
    const canvas = fabricRef.current;
    const obj = findObjectByFrameId(frameId);
    if (!canvas || !obj) return;
    canvas.sendObjectBackwards(obj);
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  const handleReorderLayers = (fromFrameId: string, toFrameId: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const fromObj = findObjectByFrameId(fromFrameId);
    const toObj = findObjectByFrameId(toFrameId);
    if (!fromObj || !toObj) return;
    const targetIdx = canvas.getObjects().indexOf(toObj);
    if (targetIdx >= 0) {
      canvas.moveObjectTo(fromObj, targetIdx);
      canvas.renderAll();
      syncLayersAndSelection();
      pushHistory();
    }
  };

  const handleDeleteLayer = (frameId: string) => {
    const canvas = fabricRef.current;
    const obj = findObjectByFrameId(frameId);
    if (!canvas || !obj) return;
    canvas.remove(obj);
    if (canvas.getActiveObject() === obj) {
      canvas.discardActiveObject();
    }
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  // TMDB in-editor actions
  const handleSelectTmdbMovie = async (movieId: number) => {
    try {
      const detail = await api.getTmdbMovie(movieId);
      setLoadedMovie(detail);
      const director = detail.directors.map((d) => d.name).join(', ');
      setSeedData((prev) => ({
        ...prev,
        movieTitle: detail.title,
        movieYear: detail.releaseYear,
        director,
        posterUrl: detail.posterUrl,
        backdropUrl: detail.backdropUrl,
        tmdbMovieId: detail.id,
      }));
      setDesignTitle(`${detail.title} Story`);

      // Update title, year, backdrop & poster on current canvas seamlessly
      const canvas = fabricRef.current;
      if (canvas) {
        for (const obj of canvas.getObjects()) {
          const f = obj as FrameFabricObject;
          if (f.frameRole === 'title' && isTextObject(obj)) {
            obj.set('text', detail.title);
          } else if (f.frameRole === 'year' && isTextObject(obj)) {
            obj.set('text', director ? `${detail.releaseYear}  •  DIR. ${director.toUpperCase()}` : detail.releaseYear);
          } else if (f.frameRole === 'director' && isTextObject(obj) && director) {
            obj.set('text', `A film by ${director}`);
          }
        }
        canvas.renderAll();

        if (backgroundRef.current.type === 'triple') {
          const stills = detail.backdrops.map((b) => b.fullUrl).filter(Boolean) as string[];
          if (stills.length > 0 && !backgroundRef.current.tripleImages?.some(Boolean)) {
            const nextBg: StoryBackgroundConfig = {
              ...backgroundRef.current,
              type: 'triple',
              tripleImages: [
                stills[0] || null,
                stills[1] || stills[0] || null,
                stills[2] || stills[1] || stills[0] || null,
              ],
            };
            setBackground(nextBg);
            backgroundRef.current = nextBg;
            await applyCanvasBackground(canvas, nextBg);
          }
        } else if (detail.backdropUrl) {
          const nextBg: StoryBackgroundConfig = {
            ...backgroundRef.current,
            type: 'image',
            imageUrl: detail.backdropUrl,
            imageBlur: 0,
            overlayOpacity: 0.14,
            vignette: true,
          };
          setBackground(nextBg);
          backgroundRef.current = nextBg;
          await applyCanvasBackground(canvas, nextBg);
        }

        const updatedCard = await updateStoryCard(
          {
            movieTitle: detail.title,
            movieYear: detail.releaseYear,
            posterUrl: detail.posterUrl,
          },
          true
        );

        if (!updatedCard) {
          if (detail.posterUrl) {
            await replaceRoleImage('poster', detail.posterUrl);
          } else {
            syncLayersAndSelection();
            pushHistory(backgroundRef.current);
          }
        }
      }
      notify(`Loaded "${detail.title}" from TMDB.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load TMDB movie.', 'error');
    }
  };

  const handleApplyMoviePoster = async (url: string) => {
    setSeedData((s) => ({ ...s, posterUrl: url }));
    await replaceRoleImage('poster', url);
    notify('Movie poster updated.', 'success');
  };

  const handleApplyMovieBackdrop = async (url: string, tripleSlotIndex?: number) => {
    if (typeof tripleSlotIndex === 'number') {
      const currentSlots = backgroundRef.current.tripleImages || [null, null, null];
      const nextSlots: [string | null, string | null, string | null] = [...currentSlots] as [
        string | null,
        string | null,
        string | null,
      ];
      nextSlots[tripleSlotIndex] = url;
      await handleBackgroundChange({
        ...backgroundRef.current,
        type: 'triple',
        tripleImages: nextSlots,
        triplePanX: backgroundRef.current.triplePanX || [50, 50, 50],
        tripleGap: backgroundRef.current.tripleGap ?? 6,
      });
      notify(`Placed backdrop in Frame ${tripleSlotIndex + 1}.`, 'success');
      return;
    }

    setSeedData((s) => ({ ...s, backdropUrl: url }));
    await handleBackgroundChange({
      ...backgroundRef.current,
      type: 'image',
      imageUrl: url,
      imageBlur: 0,
      overlayOpacity: 0.14,
    });
    notify('Movie backdrop applied.', 'success');
  };

  const handleAddMovieCredits = (label: string, text: string) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const tb = tagFrameObject(
      new Textbox(text, {
        left: CANVAS_WIDTH / 2,
        top: 1620,
        width: 820,
        fontFamily: 'JetBrains Mono',
        fontSize: 22,
        charSpacing: 110,
        fill: '#cbd5e1',
        textAlign: 'center',
        originX: 'center',
        originY: 'center',
      }),
      'director',
      label
    );
    canvas.add(tb);
    canvas.setActiveObject(tb);
    canvas.renderAll();
    syncLayersAndSelection();
    pushHistory();
  };

  // Switch review inside editor
  const handleApplyReview = async (review: LetterboxdReview) => {
    const preferredPoster = review.customPosterUrl || review.posterUrl || review.tmdbPosterUrl || null;
    const nextSeed: StorySeedData = {
      ...seedData,
      movieTitle: review.title,
      movieYear: review.year ? String(review.year) : '',
      rating: review.rating ?? 4,
      reviewText: review.reviewText || '',
      watchedDate: review.watchedDate || review.loggedDate || '',
      reviewId: review.id,
      posterUrl: preferredPoster,
      tmdbMovieId: review.tmdbMovieId || null,
      backdropUrl: null,
      director: '',
    };

    if (tmdbStatus?.configured) {
      try {
        let matchId = review.tmdbMovieId || null;
        if (!matchId) {
          const search = await api.searchTmdb(review.title, review.year ? String(review.year) : undefined);
          matchId = search.results[0]?.id || null;
        }
        if (matchId) {
          const detail = await api.getTmdbMovie(matchId);
          setLoadedMovie(detail);
          nextSeed.posterUrl = preferredPoster || detail.posterUrl;
          nextSeed.backdropUrl = detail.backdropUrl;
          nextSeed.tmdbMovieId = detail.id;
          nextSeed.director = detail.directors.map((d) => d.name).join(', ');
        }
      } catch {
        // continue with Letterboxd poster if available
      }
    }

    setSeedData(nextSeed);
    setDesignTitle(`${review.title} Story`);
    const canvas = fabricRef.current;
    if (!canvas) return;

    historyRef.current.restoring = true;
    const bg = await buildSimpleStoryCanvas(canvas, nextSeed, 'center');
    historyRef.current.restoring = false;

    setBackground(bg);
    backgroundRef.current = bg;
    syncLayersAndSelection();
    pushHistory(bg);
    notify(`Applied review for "${review.title}".`, 'success');
  };

  // Save design to Express backend
  const handleSaveDesign = async () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const prevActive = canvas.getActiveObject();
      canvas.discardActiveObject();
      canvas.renderAll();

      const thumbnailDataUrl = canvas.toDataURL({
        format: 'jpeg',
        quality: 0.72,
        multiplier: 0.25, // 270x480 crisp thumbnail
      });

      if (prevActive) {
        canvas.setActiveObject(prevActive);
        canvas.renderAll();
      }

      const canvasJson = canvas.toObject(CUSTOM_SERIALIZE_PROPS) as unknown as Record<
        string,
        unknown
      >;
      const liveSeed = collectLiveSeed();

      const payload = {
        title: designTitle.trim() || 'Untitled Story',
        templateId: backgroundRef.current.type === 'triple' ? 'triple-collage' : 'simple-backdrop',
        movieTitle: liveSeed.movieTitle,
        movieYear: liveSeed.movieYear,
        rating: liveSeed.rating,
        reviewId: liveSeed.reviewId || null,
        tmdbMovieId: liveSeed.tmdbMovieId || loadedMovie?.id || null,
        thumbnailDataUrl,
        canvasJson,
        backgroundConfig: backgroundRef.current,
      };

      if (designId) {
        await api.updateDesign(designId, payload);
      } else {
        const res = await api.createDesign(payload);
        setDesignId(res.design.id);
        navigate(`/editor/${res.design.id}`, { replace: true });
      }

      setDirty(false);
      notify('Story saved to your Dashboard.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save design.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Exact 1080x1920 PNG Export
  const generateExactPng = useCallback(async (): Promise<string> => {
    const canvas = fabricRef.current;
    if (!canvas) throw new Error('Canvas not ready');

    const prevActive = canvas.getActiveObject();
    canvas.discardActiveObject();
    canvas.renderAll();

    // Ensure all fonts are ready before rasterizing PNG
    if ('fonts' in document) {
      await document.fonts.ready;
    }

    const dataUrl = canvas.toDataURL({
      format: 'png',
      quality: 1,
      multiplier: 1, // Logical canvas resolution is exact 1080 x 1920
    });

    if (prevActive) {
      canvas.setActiveObject(prevActive);
      canvas.renderAll();
    }

    return dataUrl;
  }, []);

  const exportSlug = (designTitle || seedData.movieTitle || 'frame-story')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const sidebarProps = {
    activeTab: sidebarTab,
    onTabChange: setSidebarTab,
    onAlignStack: handleAlignStack,
    elementVisibility,
    onToggleStoryElement: handleToggleStoryElement,
    onAddElement: handleAddElement,
    background,
    onBackgroundChange: handleBackgroundChange,
    onUploadBackground: handleUploadBackground,
    onApplyBackdropUrl: handleApplyBackdropUrl,
    onUploadPoster: handleUploadPoster,
    onApplyPosterUrl: handleApplyPosterUrl,
    pasteTarget,
    onPasteTargetChange: setPasteTarget,
    activeTripleSlot,
    onActiveTripleSlotChange: setActiveTripleSlot,
    currentPosterUrl: seedData.posterUrl,
    tmdbStatus,
    loadedMovie,
    onSelectTmdbMovie: handleSelectTmdbMovie,
    onApplyMoviePoster: handleApplyMoviePoster,
    onApplyMovieBackdrop: handleApplyMovieBackdrop,
    onAddMovieCredits: handleAddMovieCredits,
    reviews,
    onApplyReview: handleApplyReview,
    layers,
    selectedFrameId,
    onSelectLayer: handleSelectLayer,
    onRenameLayer: handleRenameLayer,
    onToggleVisible: handleToggleVisible,
    onToggleLock: handleToggleLock,
    onMoveLayerUp: handleMoveLayerUp,
    onMoveLayerDown: handleMoveLayerDown,
    onReorderLayers: handleReorderLayers,
    onDeleteLayer: handleDeleteLayer,
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden bg-[#090d14] text-slate-100 flex flex-col select-none">
      {/* Top Studio Toolbar */}
      <EditorToolbar
        title={designTitle}
        onTitleChange={(val) => {
          setDesignTitle(val);
          setDirty(true);
        }}
        canUndo={historyMeta.canUndo}
        canRedo={historyMeta.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        zoom={zoom}
        onZoomChange={setZoom}
        onZoomFit={computeFitZoom}
        snapEnabled={snapEnabled}
        onToggleSnap={() => setSnapEnabled((v) => !v)}
        safeZoneVisible={safeZoneVisible}
        onToggleSafeZone={() => setSafeZoneVisible((v) => !v)}
        showHandles={showHandles}
        onToggleHandles={() => setShowHandles((v) => !v)}
        saving={saving}
        dirty={dirty}
        onSave={handleSaveDesign}
        onOpenExport={() => setExportOpen(true)}
      />

      {/* Main 3-Pane Workspace */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar (Desktop) */}
        <aside className="hidden lg:flex shrink-0 h-full">
          <LeftSidebar {...sidebarProps} />
        </aside>

        {/* Center 1080x1920 Canvas Stage */}
        <main
          ref={stageRef}
          className="flex-1 studio-workspace-bg relative flex items-center justify-center overflow-hidden p-2.5 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget && fabricRef.current) {
              fabricRef.current.discardActiveObject();
              fabricRef.current.renderAll();
              syncLayersAndSelection();
            }
          }}
        >
          {initializing && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090d14]/85 backdrop-blur-sm gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#00e054]" />
              <span className="text-sm text-slate-300">Preparing 1080 × 1920 Story Canvas...</span>
            </div>
          )}

          <div
            className="relative shadow-[0_25px_80px_rgba(0,0,0,0.75)] ring-1 ring-white/15 rounded-sm overflow-hidden shrink-0 touch-none"
            style={{
              width: Math.round(CANVAS_WIDTH * zoom),
              height: Math.round(CANVAS_HEIGHT * zoom),
            }}
            onTouchStart={(e) => {
              if (e.touches.length === 2) {
                const targetObj = getPrimaryTargetObject();
                if (!targetObj || (targetObj as FrameFabricObject).locked) return;
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                pinchStateRef.current = {
                  active: true,
                  initialDist: Math.hypot(dx, dy) || 1,
                  initialScale: targetObj.scaleX ?? 1,
                };
              }
            }}
            onTouchMove={(e) => {
              if (e.touches.length === 2 && pinchStateRef.current.active) {
                e.preventDefault();
                const canvas = fabricRef.current;
                const targetObj = getPrimaryTargetObject();
                if (!canvas || !targetObj) return;
                const dx = e.touches[0].clientX - e.touches[1].clientX;
                const dy = e.touches[0].clientY - e.touches[1].clientY;
                const dist = Math.hypot(dx, dy);
                const ratio = dist / pinchStateRef.current.initialDist;
                const nextScale = Math.max(
                  0.35,
                  Math.min(1.8, pinchStateRef.current.initialScale * ratio)
                );
                targetObj.set({ scaleX: nextScale, scaleY: nextScale });
                targetObj.setCoords();
                canvas.requestRenderAll();
                setSelectedProps(extractSelectedProps(targetObj));
              }
            }}
            onTouchEnd={(e) => {
              if (pinchStateRef.current.active && e.touches.length < 2) {
                pinchStateRef.current.active = false;
                syncLayersAndSelection();
                pushHistory();
              }
            }}
          >
            <canvas ref={canvasElRef} />

            {/* Alignment Guides & Safe Zone SVG Overlay */}
            <svg
              viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {safeZoneVisible && (
                <g>
                  <rect
                    x="0"
                    y="0"
                    width={CANVAS_WIDTH}
                    height="210"
                    fill="rgba(64, 188, 244, 0.14)"
                  />
                  <line
                    x1="0"
                    y1="210"
                    x2={CANVAS_WIDTH}
                    y2="210"
                    stroke="#40bcf4"
                    strokeWidth="2"
                    strokeDasharray="12 10"
                  />
                  <rect
                    x="0"
                    y={CANVAS_HEIGHT - 240}
                    width={CANVAS_WIDTH}
                    height="240"
                    fill="rgba(64, 188, 244, 0.14)"
                  />
                  <line
                    x1="0"
                    y1={CANVAS_HEIGHT - 240}
                    x2={CANVAS_WIDTH}
                    y2={CANVAS_HEIGHT - 240}
                    stroke="#40bcf4"
                    strokeWidth="2"
                    strokeDasharray="12 10"
                  />
                  <rect
                    x="72"
                    y="210"
                    width={CANVAS_WIDTH - 144}
                    height={CANVAS_HEIGHT - 450}
                    fill="none"
                    stroke="rgba(64, 188, 244, 0.45)"
                    strokeWidth="2"
                    strokeDasharray="8 8"
                  />
                </g>
              )}

              {activeGuides.map((g, idx) =>
                g.orientation === 'vertical' ? (
                  <line
                    key={`v-${idx}`}
                    x1={g.position}
                    y1="0"
                    x2={g.position}
                    y2={CANVAS_HEIGHT}
                    stroke="#00e054"
                    strokeWidth="2.5"
                    strokeDasharray="10 8"
                  />
                ) : (
                  <line
                    key={`h-${idx}`}
                    x1="0"
                    y1={g.position}
                    x2={CANVAS_WIDTH}
                    y2={g.position}
                    stroke="#00e054"
                    strokeWidth="2.5"
                    strokeDasharray="10 8"
                  />
                )
              )}
            </svg>
          </div>
        </main>

        {/* Right Inspector Panel (Desktop) */}
        <aside className="hidden lg:block w-80 shrink-0 h-full border-l border-slate-800/90 bg-[#0d131f]">
          <InspectorPanel
            selected={selectedProps}
            onUpdateProp={handleUpdateProp}
            onUpdateStars={handleUpdateStars}
            onUpdateStoryCard={updateStoryCard}
            onUngroupStoryCard={handleUngroupStoryCard}
            onAlign={handleAlign}
            onFlip={handleFlip}
            onBringToFront={() => {
              const c = fabricRef.current;
              const obj = getPrimaryTargetObject();
              if (c && obj) {
                c.bringObjectToFront(obj);
                c.renderAll();
                syncLayersAndSelection();
                pushHistory();
              }
            }}
            onSendToBack={() => {
              const c = fabricRef.current;
              const obj = getPrimaryTargetObject();
              if (c && obj) {
                c.sendObjectToBack(obj);
                c.renderAll();
                syncLayersAndSelection();
                pushHistory();
              }
            }}
            onDuplicate={handleDuplicateSelected}
            onDelete={() => selectedFrameId && handleDeleteLayer(selectedFrameId)}
            onToggleLock={() => selectedFrameId && handleToggleLock(selectedFrameId)}
            onToggleVisible={() => selectedFrameId && handleToggleVisible(selectedFrameId)}
            onReplaceImage={handleReplaceSelectedImageFile}
          />
        </aside>

        {/* Mobile Floating Quick-Resize Pill (Card Size + Review Font Size with 1-tap +/-) */}
        {!mobileSheet && selectedProps && (
          <div className="lg:hidden absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full border border-slate-700/90 bg-[#0d131f]/92 backdrop-blur-xl px-3 py-1.5 shadow-2xl max-w-[95vw]">
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-medium text-slate-400 mr-0.5">Card</span>
              <button
                type="button"
                onClick={() =>
                  handleUpdateProp(
                    { uniformScale: Math.max(0.35, (selectedProps.scalePct - 8) / 100) },
                    true
                  )
                }
                className="h-7 w-7 rounded-full bg-slate-800 flex items-center justify-center text-white active:scale-90"
                aria-label="Shrink card"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] text-slate-200 w-9 text-center">
                {Math.round(selectedProps.scalePct)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  handleUpdateProp(
                    { uniformScale: Math.min(1.65, (selectedProps.scalePct + 8) / 100) },
                    true
                  )
                }
                className="h-7 w-7 rounded-full bg-slate-800 flex items-center justify-center text-white active:scale-90"
                aria-label="Grow card"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedProps.isStoryCard && selectedProps.storyCard?.showReview && (
              <>
                <span className="h-4 w-px bg-slate-700" />
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-medium text-[#00e054] mr-0.5">Review</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateStoryCard(
                        {
                          reviewFontSize: Math.max(
                            16,
                            (selectedProps.storyCard?.reviewFontSize || 28) - 3
                          ),
                        },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-full bg-[#00e054]/20 border border-[#00e054]/40 flex items-center justify-center text-[#00e054] active:scale-90"
                    aria-label="Shrink review text"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[11px] text-white w-8 text-center">
                    {selectedProps.storyCard.reviewFontSize}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateStoryCard(
                        {
                          reviewFontSize: Math.min(
                            60,
                            (selectedProps.storyCard?.reviewFontSize || 28) + 3
                          ),
                        },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-full bg-[#00e054]/20 border border-[#00e054]/40 flex items-center justify-center text-[#00e054] active:scale-90"
                    aria-label="Grow review text"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}

            {selectedProps.isText && !selectedProps.isStoryCard && (
              <>
                <span className="h-4 w-px bg-slate-700" />
                <div className="flex items-center gap-1">
                  <span className="text-[10px] font-medium text-[#00e054] mr-0.5">Text</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateProp(
                        { fontSize: Math.max(14, Math.round((selectedProps.fontSize || 32) - 3)) },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-full bg-[#00e054]/20 border border-[#00e054]/40 flex items-center justify-center text-[#00e054] active:scale-90"
                    aria-label="Shrink text"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[11px] text-white w-8 text-center">
                    {Math.round(selectedProps.fontSize || 32)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateProp(
                        { fontSize: Math.min(160, Math.round((selectedProps.fontSize || 32) + 3)) },
                        true
                      )
                    }
                    className="h-7 w-7 rounded-full bg-[#00e054]/20 border border-[#00e054]/40 flex items-center justify-center text-[#00e054] active:scale-90"
                    aria-label="Grow text"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Mobile Half-Height Bottom Sheet (keeps top of Story Canvas visible!) */}
        {mobileSheet && (
          <div className="lg:hidden fixed inset-x-0 bottom-16 top-13 z-40 flex flex-col justify-end pointer-events-none">
            <div
              className="flex-1 pointer-events-auto bg-black/25"
              onClick={() => setMobileSheet(null)}
            />
            <div className="pointer-events-auto h-[54dvh] max-h-[520px] w-full rounded-t-2xl border-t border-slate-700/90 bg-[#0d131f] shadow-[0_-16px_48px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/90 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="h-1 w-8 rounded-full bg-slate-700" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    {mobileSheet === 'edit' ? 'Edit Story Card' : mobileSheet}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheet(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  aria-label="Close panel"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-hidden">
                {mobileSheet === 'edit' ? (
                  <InspectorPanel
                    selected={selectedProps}
                    onUpdateProp={handleUpdateProp}
                    onUpdateStars={handleUpdateStars}
                    onUpdateStoryCard={updateStoryCard}
                    onUngroupStoryCard={handleUngroupStoryCard}
                    onAlign={handleAlign}
                    onFlip={handleFlip}
                    onBringToFront={() => {
                      const c = fabricRef.current;
                      const obj = getPrimaryTargetObject();
                      if (c && obj) {
                        c.bringObjectToFront(obj);
                        c.renderAll();
                        syncLayersAndSelection();
                        pushHistory();
                      }
                    }}
                    onSendToBack={() => {
                      const c = fabricRef.current;
                      const obj = getPrimaryTargetObject();
                      if (c && obj) {
                        c.sendObjectToBack(obj);
                        c.renderAll();
                        syncLayersAndSelection();
                        pushHistory();
                      }
                    }}
                    onDuplicate={handleDuplicateSelected}
                    onDelete={() => selectedFrameId && handleDeleteLayer(selectedFrameId)}
                    onToggleLock={() => selectedFrameId && handleToggleLock(selectedFrameId)}
                    onToggleVisible={() => selectedFrameId && handleToggleVisible(selectedFrameId)}
                    onReplaceImage={handleReplaceSelectedImageFile}
                  />
                ) : (
                  <LeftSidebar {...sidebarProps} activeTab={mobileSheet} hideRail />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Native Mobile Bottom Studio Bar (< lg) */}
      <nav className="lg:hidden h-16 shrink-0 border-t border-slate-800/90 bg-[#0b101a] px-1 grid grid-cols-6 items-center z-50">
        {(
          [
            { id: 'background', label: 'Backdrop', icon: ImageIcon },
            { id: 'edit', label: 'Edit', icon: SlidersHorizontal },
            { id: 'elements', label: 'Elements', icon: PlusSquare },
            { id: 'tmdb', label: 'TMDB', icon: Film },
            { id: 'reviews', label: 'Reviews', icon: BookOpen },
            { id: 'layers', label: 'Layers', icon: Layers },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = mobileSheet === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id !== 'edit') setSidebarTab(id);
                setMobileSheet((prev) => (prev === id ? null : id));
              }}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors ${
                active ? 'text-[#00e054] bg-[#00e054]/10' : 'text-slate-400 active:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* High-Res PNG Export Modal */}
      <ExportModal
        open={exportOpen}
        defaultFilename={`frame-${exportSlug || 'story'}`}
        generatePngDataUrl={generateExactPng}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
