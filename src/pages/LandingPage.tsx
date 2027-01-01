import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Download,
  Film,
  Layers,
  Sparkles,
  Upload,
  Check,
  Sliders,
  Image as ImageIcon,
} from 'lucide-react';
import { Navbar, FrameLogo } from '../components/Navbar';
import { StarDisplay } from '../components/StarDisplay';
import { useUser } from '../context/UserContext';

export function LandingPage() {
  const { settings, openConnectModal } = useUser();
  const connected = Boolean(settings?.letterboxdConnected);
  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100 flex flex-col">
      <Navbar />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/70">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-44 left-1/4 h-[520px] w-[520px] rounded-full bg-[#00e054]/10 blur-[140px]" />
          <div className="absolute top-24 -right-24 h-[460px] w-[460px] rounded-full bg-[#40bcf4]/10 blur-[140px]" />
          <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-[#0b0f17] to-transparent" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-7 animate-fade-up">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-[#00e054]/30 bg-[#00e054]/10 px-4 py-1.5 text-xs font-medium text-[#7df5a8]">
                <span className="flex -space-x-1">
                  <span className="h-2 w-2 rounded-full bg-[#ff8000]" />
                  <span className="h-2 w-2 rounded-full bg-[#00e054]" />
                  <span className="h-2 w-2 rounded-full bg-[#40bcf4]" />
                </span>
                Minimalist Film Backdrop Story Studio for Letterboxd
              </div>

              <h1 className="font-['Playfair_Display'] text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.08]">
                Clean movie backdrops.{' '}
                <span className="bg-gradient-to-r from-[#00e054] via-[#5ef296] to-[#40bcf4] bg-clip-text text-transparent">
                  Effortless
                </span>{' '}
                Letterboxd Stories.
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-slate-300 leading-relaxed">
                Pull your Letterboxd reviews by username or ZIP export, pick a full-bleed movie
                backdrop from TMDB or upload your own still, position every element freely on a
                1080 × 1920 canvas, and export a sharp PNG Story.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                {connected ? (
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-2.5 rounded-xl bg-[#00e054] px-7 py-3.5 text-sm sm:text-base font-semibold text-[#051209] shadow-xl shadow-[#00e054]/20 hover:bg-[#22f270] hover:-translate-y-0.5 transition-all"
                  >
                    Continue as @{settings?.username}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={openConnectModal}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-[#00e054] px-7 py-3.5 text-sm sm:text-base font-semibold text-[#051209] shadow-xl shadow-[#00e054]/20 hover:bg-[#22f270] hover:-translate-y-0.5 transition-all"
                  >
                    Continue with Letterboxd
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <Link
                  to="/editor"
                  className="inline-flex items-center gap-2.5 rounded-xl border border-slate-700 bg-[#121926]/80 px-6 py-3.5 text-sm sm:text-base font-medium text-white hover:border-slate-500 hover:bg-slate-800/80 transition-all"
                >
                  <Sparkles className="w-4 h-4 text-[#00e054]" />
                  Open Story Editor
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg border-t border-slate-800/80">
                <div>
                  <div className="font-mono text-lg sm:text-xl font-bold text-white">1080×1920</div>
                  <div className="text-xs text-slate-400">Pixel-exact PNG export</div>
                </div>
                <div>
                  <div className="font-mono text-lg sm:text-xl font-bold text-[#00e054]">@Username</div>
                  <div className="text-xs text-slate-400">Public RSS + ZIP/CSV</div>
                </div>
                <div>
                  <div className="font-mono text-lg sm:text-xl font-bold text-[#40bcf4]">TMDB Stills</div>
                  <div className="text-xs text-slate-400">Backdrops or upload</div>
                </div>
              </div>
            </div>

            {/* Right Minimalist Floating-Card Story Preview */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="relative">
                <div className="pointer-events-none absolute -inset-6 rounded-[44px] bg-[#00e054]/15 blur-3xl" />

                <div className="relative w-[290px] sm:w-[320px] aspect-[9/16] rounded-[30px] border border-white/15 bg-gradient-to-br from-[#231f1b] via-[#17181d] to-[#0a0c11] shadow-2xl overflow-hidden flex items-center justify-center p-6">
                  {/* Subtle atmospheric backdrop lighting */}
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(255,190,140,0.16),transparent_60%)]" />
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_80%,rgba(0,224,84,0.1),transparent_55%)]" />

                  {/* Centered clean floating Story card */}
                  <div className="relative z-10 flex flex-col items-center text-center w-full max-w-[220px]">
                    {/* Overlapping circular profile avatar */}
                    <div className="relative z-20 -mb-4 h-10 w-10 rounded-full bg-gradient-to-br from-[#00e054] to-teal-600 border-2 border-[#161920] shadow-lg flex items-center justify-center text-xs font-bold text-[#051209]">
                      M
                    </div>

                    {/* Poster Card */}
                    <div className="w-[132px] h-[198px] rounded-lg bg-gradient-to-b from-[#1e2636] via-[#121722] to-[#090c12] border border-white/15 shadow-[0_18px_40px_rgba(0,0,0,0.75)] flex flex-col items-center justify-between p-3 text-center">
                      <span className="text-[8px] font-mono tracking-[0.2em] text-slate-400 uppercase mt-2">
                        A FILM STILL
                      </span>
                      <span className="font-['Playfair_Display'] text-sm font-bold text-white leading-tight">
                        Aftersun
                      </span>
                      <span className="text-[8px] font-mono text-slate-400">2022</span>
                    </div>

                    {/* Title */}
                    <div className="mt-3 text-sm font-bold text-white drop-shadow">Aftersun</div>

                    {/* 5 Full Green Stars */}
                    <div className="mt-1.5 flex justify-center">
                      <StarDisplay rating={5} size="sm" color="#00e054" />
                    </div>

                    {/* Minimal ON / Letterboxd Mark */}
                    <div className="mt-2.5 flex flex-col items-center gap-1">
                      <div className="flex items-center gap-2 w-28">
                        <span className="h-px flex-1 bg-white/30" />
                        <span className="text-[8px] font-semibold tracking-[0.18em] text-white/75">
                          ON
                        </span>
                        <span className="h-px flex-1 bg-white/30" />
                      </div>
                      <div className="inline-flex items-center gap-1.5">
                        <span className="flex -space-x-0.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#ff8000]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-[#00e054]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-[#40bcf4]" />
                        </span>
                        <span className="text-xs font-bold tracking-tight text-white">
                          Letterboxd
                        </span>
                      </div>
                    </div>

                    {/* Centered Review */}
                    <p className="mt-3.5 text-[11px] leading-relaxed text-slate-200/90 text-center drop-shadow px-1">
                      “Sun-bleached MiniDV warmth hiding an undertow of memory and love written
                      backward through time.”
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Pillars */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="font-mono text-xs uppercase tracking-[0.22em] text-[#00e054] mb-2">
            Simple by Design, Pro Underneath
          </p>
          <h2 className="font-['Playfair_Display'] text-3xl sm:text-4xl font-bold text-white">
            Your movie backdrop, your layout, zero clutter.
          </h2>
          <p className="mt-3 text-slate-400 text-sm sm:text-base">
            Start with a crisp full-bleed film backdrop and floating poster card—then drag, resize,
            rotate, add review text, or customize every layer freely.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: Upload,
              color: 'text-[#00e054] bg-[#00e054]/10 border-[#00e054]/25',
              title: 'Username & ZIP Import',
              desc: 'Fetch recent public reviews and posters directly by Letterboxd @username, or upload your full ZIP/CSV export.',
            },
            {
              icon: Film,
              color: 'text-[#40bcf4] bg-[#40bcf4]/10 border-[#40bcf4]/25',
              title: 'TMDB or Custom Backdrops',
              desc: 'Pick full-resolution film backdrops from TMDB or upload any image yourself, with horizontal pan, blur, and dim controls.',
            },
            {
              icon: Layers,
              color: 'text-[#ff8000] bg-[#ff8000]/10 border-[#ff8000]/25',
              title: 'Full Layer Canvas',
              desc: 'Every element—poster, avatar, title, stars, branding, and review text—is independently movable, resizable, and undoable.',
            },
            {
              icon: Download,
              color: 'text-violet-400 bg-violet-500/10 border-violet-500/25',
              title: 'Exact 1080×1920 PNG',
              desc: 'Export publication-ready Instagram Story PNGs with crisp artwork, clean typography, and exact framing.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-800/80 bg-[#101622]/90 p-6 hover:border-slate-700 transition-all"
              >
                <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${feat.color} mb-4`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-semibold text-white mb-2">{feat.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Capabilities Strip + CTA */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-20 w-full">
        <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-[#121b2c] via-[#0e1523] to-[#0a1314] p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-4 max-w-xl">
            <h2 className="font-['Playfair_Display'] text-3xl sm:text-4xl font-bold text-white">
              Ready to frame your next watch?
            </h2>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs sm:text-sm text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#00e054]" /> TMDB & custom film backdrops
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-[#00e054]" /> Full layers & undo history
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-[#00e054]" /> 1080 × 1920 PNG export
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-[#00e054] px-6 py-3.5 text-sm font-semibold text-[#06110a] hover:bg-[#19f069] shadow-lg shadow-[#00e054]/20 transition-all"
            >
              Open Dashboard
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/settings"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/60 px-6 py-3.5 text-sm font-medium text-slate-200 hover:bg-slate-800 transition-all"
            >
              Connect TMDB Key
            </Link>
          </div>
        </div>
      </section>

      <footer className="mt-auto border-t border-slate-800/80 bg-[#080b11] py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <FrameLogo />
          <p className="text-xs text-slate-500 text-center sm:text-right">
            FRAME is an independent creative studio for Letterboxd film logs. Film metadata & artwork powered by TMDB.
          </p>
        </div>
      </footer>
    </div>
  );
}
