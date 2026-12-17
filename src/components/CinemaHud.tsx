import { ChevronDown, ChevronUp, Pause, Play, RotateCcw, Volume2, VolumeX, Wind } from 'lucide-react';
import { CHAPTERS, CameraMode, ChapterInfo } from '../scene/narrative';

interface CinemaHudProps {
  started: boolean;
  isPlaying: boolean;
  progress: number;
  activeChapter: ChapterInfo;
  cameraMode: CameraMode;
  rainIntensity: number;
  windStrength: number;
  lanternGlow: number;
  audioEnabled: boolean;
  hudCollapsed: boolean;
  onStartExperience: () => void;
  onTogglePlay: () => void;
  onSeekProgress: (next: number) => void;
  onSelectChapter: (chapter: ChapterInfo) => void;
  onSelectCamera: (mode: CameraMode) => void;
  onChangeRain: (val: number) => void;
  onChangeWind: (val: number) => void;
  onChangeLanternGlow: (val: number) => void;
  onStirSwing: () => void;
  onToggleAudio: () => void;
  onToggleHudCollapsed: () => void;
  onResetWalk: () => void;
}

const CAMERA_OPTIONS: { id: CameraMode; label: string }[] = [
  { id: 'director', label: 'Director' },
  { id: 'follow', label: 'Follow' },
  { id: 'street', label: 'Boulevard' },
  { id: 'swing', label: 'The Swing' },
  { id: 'orbit', label: 'Free Orbit' },
];

export function CinemaHud({
  started,
  isPlaying,
  progress,
  activeChapter,
  cameraMode,
  rainIntensity,
  windStrength,
  lanternGlow,
  audioEnabled,
  hudCollapsed,
  onStartExperience,
  onTogglePlay,
  onSeekProgress,
  onSelectChapter,
  onSelectCamera,
  onChangeRain,
  onChangeWind,
  onChangeLanternGlow,
  onStirSwing,
  onToggleAudio,
  onToggleHudCollapsed,
  onResetWalk,
}: CinemaHudProps) {
  // Subtle widescreen matte bars (restrained 24px top/bottom cinematic letterbox)
  const matteBarClass =
    'pointer-events-none fixed left-0 right-0 z-10 bg-[#07090d] transition-opacity duration-700';

  if (!started) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
        <div className={`${matteBarClass} top-0 h-7`} />
        <div className={`${matteBarClass} bottom-0 h-7`} />

        {/* Subtle dusk scrim over live 3D opening frame */}
        <div
          className="pointer-events-auto flex h-full w-full flex-col items-center justify-center px-6 text-center"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(11, 14, 19, 0.36) 0%, rgba(7, 9, 13, 0.82) 100%)',
          }}
        >
          <p className="text-xs tracking-[0.28em] text-[#b9a992] uppercase">
            A Short Interactive Film
          </p>
          <h1
            className="font-serif-display mt-3 text-5xl font-normal tracking-wide text-[#f0e9dd] sm:text-7xl"
            style={{ textWrap: 'balance' }}
          >
            Rue d&apos;Automne
          </h1>
          <p className="font-serif-display mt-4 max-w-md text-lg italic leading-relaxed text-[#cfc6b8] sm:text-xl">
            Two silhouettes beneath cold rain, silent limestone, falling leaves, and an antique iron swing.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={onStartExperience}
              className="cursor-pointer border border-[#d4b079]/55 bg-[#12161f]/90 px-8 py-3 text-sm font-medium tracking-[0.14em] text-[#f0e9dd] uppercase transition-colors duration-200 hover:border-[#d4b079] hover:bg-[#1c222e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d4b079]"
            >
              Begin the Walk
            </button>
          </div>

          <p className="mt-6 text-xs text-[#918a80]">
            Sound recommended · Press H to hide controls once inside
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Subtle 35mm edge vignette for moody chiaroscuro framing */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse at 50% 48%, rgba(7, 9, 13, 0) 56%, rgba(5, 7, 11, 0.58) 100%)',
        }}
      />
      {/* Subtle 2.39:1 cinematic matte framing */}
      <div className={`${matteBarClass} top-0 h-5`} />
      <div className={`${matteBarClass} bottom-0 h-5`} />

      {/* Top-left poetic chapter header */}
      <header className="pointer-events-none flex items-start justify-between px-6 pt-8 sm:px-10">
        <div
          className={`transition-opacity duration-500 ${hudCollapsed ? 'opacity-0' : 'opacity-100'}`}
        >
          <p className="text-[11px] tracking-[0.22em] text-[#b9a992] uppercase">
            Act {activeChapter.numeral} · {activeChapter.title}
          </p>
          <p className="font-serif-display mt-1 max-w-md text-lg italic text-[#e6dfd3]/90 sm:text-xl">
            {activeChapter.subtitle}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? 'Mute soundscape' : 'Enable soundscape'}
            className="flex h-10 cursor-pointer items-center gap-2 border border-[#e6dfd3]/15 bg-[#0b0e13]/85 px-3.5 text-xs font-medium text-[#e6dfd3] transition-colors hover:border-[#d4b079]/60 hover:text-[#f5efe4] focus-visible:outline-2 focus-visible:outline-[#d4b079]"
          >
            {audioEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#d4b079]" /> : <VolumeX className="h-3.5 w-3.5 text-[#918a80]" />}
            <span className="hidden whitespace-nowrap sm:inline">{audioEnabled ? 'Sound On' : 'Sound Off'}</span>
          </button>
        </div>
      </header>

      {/* Bottom collapsible Cinema Control Dock */}
      <div className="pointer-events-none relative z-10 flex flex-col items-center px-3 pb-6 sm:px-6">
        {/* Collapse / Expand tab attached to top of dock */}
        <button
          type="button"
          onClick={onToggleHudCollapsed}
          aria-expanded={!hudCollapsed}
          aria-label={hudCollapsed ? 'Show controls' : 'Hide controls'}
          className="pointer-events-auto mb-1.5 flex h-8 cursor-pointer items-center gap-1.5 border border-[#e6dfd3]/15 bg-[#0b0e13]/88 px-3.5 text-[11px] font-medium tracking-[0.12em] text-[#cfc6b8] uppercase transition-colors hover:border-[#d4b079]/60 hover:text-[#f5efe4] focus-visible:outline-2 focus-visible:outline-[#d4b079]"
        >
          {hudCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Cinema View</span>
            </>
          )}
        </button>

        {!hudCollapsed && (
          <section
            aria-label="Scene choreography and atmosphere controls"
            className="pointer-events-auto w-full max-w-[920px] border border-[#e6dfd3]/14 bg-[#0b0e13]/88 px-3 py-2.5 sm:px-5 sm:py-3"
          >
            {/* Row 1: Play/Pause, Chapter Jumps, Timeline Scrubber, Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause walk' : 'Resume walk'}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center border border-[#d4b079]/45 bg-[#151a24] text-[#f0e9dd] transition-colors hover:border-[#d4b079] focus-visible:outline-2 focus-visible:outline-[#d4b079] sm:h-9 sm:w-9"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={onResetWalk}
                  aria-label="Restart walk from beginning"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center border border-[#e6dfd3]/14 bg-[#11151d] text-[#cfc6b8] transition-colors hover:border-[#d4b079]/50 hover:text-[#f0e9dd] focus-visible:outline-2 focus-visible:outline-[#d4b079] sm:h-9 sm:w-9"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Scrubber */}
              <div className="flex min-w-[110px] flex-1 items-center gap-2 sm:min-w-[160px] sm:gap-3">
                <label htmlFor="walk-timeline" className="sr-only">
                  Walk progression
                </label>
                <input
                  id="walk-timeline"
                  type="range"
                  min={0}
                  max={1}
                  step={0.002}
                  value={progress}
                  onChange={(e) => onSeekProgress(parseFloat(e.target.value))}
                  className="cinema-slider w-full"
                />
                <span className="hidden w-10 shrink-0 text-right text-[11px] text-[#9c9488] tabular-nums sm:inline">
                  {Math.round(progress * 100)}%
                </span>
              </div>

              {/* Chapter Act Tabs */}
              <div className="flex items-center gap-0.5 border border-[#e6dfd3]/10 bg-[#080b0f] p-0.5 sm:gap-1">
                {CHAPTERS.map((ch) => {
                  const active = ch.id === activeChapter.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => onSelectChapter(ch)}
                      className={`h-7 cursor-pointer px-2 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d4b079] sm:h-8 sm:px-2.5 ${
                        active
                          ? 'bg-[#222834] text-[#e8d5b5]'
                          : 'text-[#918a80] hover:text-[#e6dfd3]'
                      }`}
                    >
                      {ch.numeral}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 2: Camera Angles + Desktop Atmosphere Sliders + Swing Impulse */}
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#e6dfd3]/10 pt-2 sm:mt-3 sm:gap-3 sm:pt-2.5">
              {/* Camera Modes (horizontally scrollable on narrow phones) */}
              <div className="flex items-center gap-1 overflow-x-auto">
                {CAMERA_OPTIONS.map((cam) => {
                  const active = cameraMode === cam.id;
                  return (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => onSelectCamera(cam.id)}
                      className={`h-7 shrink-0 cursor-pointer px-2 text-[11px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#d4b079] sm:h-8 sm:px-2.5 sm:text-xs ${
                        active
                          ? 'border border-[#d4b079]/55 bg-[#1b202b] text-[#f0e9dd]'
                          : 'border border-transparent text-[#9c9488] hover:text-[#e6dfd3]'
                      }`}
                    >
                      {cam.label}
                    </button>
                  );
                })}
              </div>

              {/* Atmosphere & Swing */}
              <div className="flex shrink-0 items-center gap-4">
                <label className="hidden items-center gap-2 text-[11px] text-[#afa79b] md:flex">
                  <span className="whitespace-nowrap">Rain</span>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={rainIntensity}
                    onChange={(e) => onChangeRain(parseFloat(e.target.value))}
                    className="cinema-slider w-16"
                    aria-label="Rain intensity"
                  />
                </label>

                <label className="hidden items-center gap-2 text-[11px] text-[#afa79b] md:flex">
                  <span className="whitespace-nowrap">Wind</span>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={windStrength}
                    onChange={(e) => onChangeWind(parseFloat(e.target.value))}
                    className="cinema-slider w-16"
                    aria-label="Autumn wind strength"
                  />
                </label>

                <label className="hidden items-center gap-2 text-[11px] text-[#afa79b] md:flex">
                  <span className="whitespace-nowrap">Gaslight</span>
                  <input
                    type="range"
                    min={0.5}
                    max={1.45}
                    step={0.05}
                    value={lanternGlow}
                    onChange={(e) => onChangeLanternGlow(parseFloat(e.target.value))}
                    className="cinema-slider w-16"
                    aria-label="Gaslight glow"
                  />
                </label>

                <button
                  type="button"
                  onClick={onStirSwing}
                  className="flex h-7 cursor-pointer items-center gap-1.5 border border-[#e6dfd3]/14 bg-[#12161f] px-2.5 text-[11px] font-medium whitespace-nowrap text-[#d4b079] transition-colors hover:border-[#d4b079]/60 hover:bg-[#1a202d] focus-visible:outline-2 focus-visible:outline-[#d4b079] sm:h-8 sm:px-3"
                >
                  <Wind className="h-3 w-3" />
                  <span className="hidden sm:inline">Stir Swing</span>
                </button>
              </div>
            </div>
          </section>
        )}

        <p className="mt-1.5 text-[11px] tracking-[0.26em] text-[#b8afa2] lowercase">
          kanashi13
        </p>
      </div>
    </div>
  );
}
