import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AutumnSoundscape } from './audio/soundscape';
import { CinemaHud } from './components/CinemaHud';
import { CinematicViewport, SceneControlState } from './components/CinematicViewport';
import { CHAPTERS, CameraMode, ChapterInfo, getChapterForProgress } from './scene/narrative';

function hasAutostartParam(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const soundscapeRef = useRef<AutumnSoundscape | null>(null);
  if (!soundscapeRef.current) {
    soundscapeRef.current = new AutumnSoundscape();
  }

  const [started, setStarted] = useState<boolean>(() => hasAutostartParam());
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [progress, setProgress] = useState<number>(0);
  const [cameraMode, setCameraMode] = useState<CameraMode>('director');
  const [rainIntensity, setRainIntensity] = useState<number>(0.68);
  const [windStrength, setWindStrength] = useState<number>(0.45);
  const [lanternGlow, setLanternGlow] = useState<number>(1.0);
  const [mistDensity] = useState<number>(0.55);
  const [swingImpulseToken, setSwingImpulseToken] = useState<number>(0);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(false);

  const activeChapter = useMemo(() => getChapterForProgress(progress), [progress]);

  // Expose semantic state attributes on document.body for verification & accessibility
  useEffect(() => {
    const stateLabel = !started ? 'title' : isPlaying ? 'playing' : 'paused';
    document.body.dataset.state = stateLabel;
    document.body.dataset.act = activeChapter.id;
  }, [started, isPlaying, activeChapter.id]);

  // Cleanup Web Audio on unmount
  useEffect(() => {
    const snd = soundscapeRef.current;
    return () => {
      snd?.dispose();
    };
  }, []);

  const handleStartExperience = useCallback(() => {
    setStarted(true);
    setIsPlaying(true);
    soundscapeRef.current?.enable().then(() => {
      setAudioEnabled(Boolean(soundscapeRef.current?.isEnabled()));
    }).catch(() => {});
  }, []);

  const handleToggleAudio = useCallback(() => {
    soundscapeRef.current?.toggle().then((on) => {
      setAudioEnabled(on);
    }).catch(() => {});
  }, []);

  const handleSelectChapter = useCallback((chapter: ChapterInfo) => {
    setStarted(true);
    setProgress(chapter.startT + 0.01);
    setIsPlaying(true);
  }, []);

  const handleResetWalk = useCallback(() => {
    setProgress(0);
    setIsPlaying(true);
    setCameraMode('director');
  }, []);

  // Keyboard shortcuts: Space (Play/Pause), H (Cinema/Zen HUD), 1-4 (Acts), M (Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!started) {
          handleStartExperience();
        } else {
          setIsPlaying((p) => !p);
        }
      } else if (e.key === 'h' || e.key === 'H') {
        if (started) setHudCollapsed((c) => !c);
      } else if (e.key === 'm' || e.key === 'M') {
        handleToggleAudio();
      } else if (e.key >= '1' && e.key <= '4') {
        const ch = CHAPTERS[Number(e.key) - 1];
        if (ch) handleSelectChapter(ch);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [started, handleStartExperience, handleToggleAudio, handleSelectChapter]);

  const controlsState: SceneControlState = {
    started,
    isPlaying,
    progress,
    cameraMode,
    rainIntensity,
    windStrength,
    lanternGlow,
    mistDensity,
    swingImpulseToken,
  };

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#0b0e13]">
      <CinematicViewport
        controlsState={controlsState}
        soundscape={soundscapeRef.current}
        onProgressTick={setProgress}
        onOrbitSelected={() => setCameraMode('orbit')}
      />
      <CinemaHud
        started={started}
        isPlaying={isPlaying}
        progress={progress}
        activeChapter={activeChapter}
        cameraMode={cameraMode}
        rainIntensity={rainIntensity}
        windStrength={windStrength}
        lanternGlow={lanternGlow}
        audioEnabled={audioEnabled}
        hudCollapsed={hudCollapsed}
        onStartExperience={handleStartExperience}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onSeekProgress={(next) => setProgress(next)}
        onSelectChapter={handleSelectChapter}
        onSelectCamera={setCameraMode}
        onChangeRain={setRainIntensity}
        onChangeWind={setWindStrength}
        onChangeLanternGlow={setLanternGlow}
        onStirSwing={() => setSwingImpulseToken((t) => t + 1)}
        onToggleAudio={handleToggleAudio}
        onToggleHudCollapsed={() => setHudCollapsed((c) => !c)}
        onResetWalk={handleResetWalk}
      />
    </main>
  );
}
