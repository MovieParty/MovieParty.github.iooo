import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Film,
  Maximize,
  Minimize,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Subtitles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePeerRoom } from '../hooks/usePeerRoom';
import type { MovieItem, SubtitleAppearance } from '../types/theater';
import { DEFAULT_SUBTITLE_APPEARANCE } from '../utils/subtitles';
import { computeAuthoritativeTime, formatTimecode } from '../utils/sync';
import { MovieStage } from './MovieStage';
import { TheaterChat } from './TheaterChat';
import { MoviePickerDrawer } from './MoviePickerDrawer';
import { SubtitlePanel } from './SubtitlePanel';

const SUB_STYLE_STORAGE_KEY = 'movieparty_subtitle_appearance';

function loadSubtitleAppearance(): SubtitleAppearance {
  try {
    const raw = localStorage.getItem(SUB_STYLE_STORAGE_KEY);
    if (!raw) return DEFAULT_SUBTITLE_APPEARANCE;
    const parsed = JSON.parse(raw) as Partial<SubtitleAppearance>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      fontSize: parsed.fontSize ?? DEFAULT_SUBTITLE_APPEARANCE.fontSize,
      textColor: parsed.textColor ?? DEFAULT_SUBTITLE_APPEARANCE.textColor,
      bgOpacity: parsed.bgOpacity ?? DEFAULT_SUBTITLE_APPEARANCE.bgOpacity,
      position: parsed.position ?? DEFAULT_SUBTITLE_APPEARANCE.position,
    };
  } catch {
    return DEFAULT_SUBTITLE_APPEARANCE;
  }
}

interface ScreeningRoomProps {
  roomCode: string;
  role: 'host' | 'guest';
  displayName: string;
  clientId: string;
  initialMovieId?: string;
  onExit: () => void;
}

export function ScreeningRoom({
  roomCode,
  role,
  displayName,
  clientId,
  initialMovieId,
  onExit,
}: ScreeningRoomProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [subtitlesOpen, setSubtitlesOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [localFileUrl, setLocalFileUrl] = useState<string | null>(null);
  const [localFileName, setLocalFileName] = useState<string | null>(null);
  const [syncPulse, setSyncPulse] = useState(false);
  const [subAppearance, setSubAppearance] = useState<SubtitleAppearance>(loadSubtitleAppearance);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const currentTimeRef = useRef(0);
  currentTimeRef.current = currentTimeSec;

  const peer = usePeerRoom({
    roomCode,
    role,
    displayName,
    clientId,
    initialMovieId,
  });

  useEffect(() => {
    return () => {
      if (localFileUrl) URL.revokeObjectURL(localFileUrl);
    };
  }, [localFileUrl]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleAppearanceChange = useCallback((next: SubtitleAppearance) => {
    setSubAppearance(next);
    try {
      localStorage.setItem(SUB_STYLE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }, []);

  const { movie, playback } = peer;
  const effectiveDuration = durationSec || movie.durationSec || 0;

  const handleTogglePlay = useCallback(() => {
    const refNow = Date.now() + peer.hostClockOffsetMs;
    const nowPos =
      movie.sourceType === 'reel'
        ? computeAuthoritativeTime(playback, refNow, effectiveDuration || undefined)
        : currentTimeRef.current;

    if (!playback.isPlaying && effectiveDuration > 0 && nowPos >= effectiveDuration - 0.5) {
      peer.setPlaybackState(true, 0, true);
      return;
    }
    peer.setPlaybackState(!playback.isPlaying, nowPos, false);
  }, [movie.sourceType, playback, peer, effectiveDuration]);

  const handleSeek = useCallback(
    (targetSec: number) => {
      const clamped =
        effectiveDuration > 0
          ? Math.min(effectiveDuration, Math.max(0, targetSec))
          : Math.max(0, targetSec);
      setCurrentTimeSec(clamped);
      peer.seekTo(clamped);
    },
    [effectiveDuration, peer]
  );

  const handleRelativeSeek = useCallback(
    (delta: number) => {
      handleSeek(currentTimeRef.current + delta);
    },
    [handleSeek]
  );

  const handleToggleFullscreen = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || pickerOpen || subtitlesOpen) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleRelativeSeek(-10);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleRelativeSeek(10);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => !prev);
      } else if (e.key.toLowerCase() === 'f') {
        handleToggleFullscreen();
      } else if (e.key.toLowerCase() === 'c' && peer.subtitles) {
        handleAppearanceChange({ ...subAppearance, enabled: !subAppearance.enabled });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTogglePlay,
    handleRelativeSeek,
    handleToggleFullscreen,
    handleAppearanceChange,
    pickerOpen,
    subtitlesOpen,
    peer.subtitles,
    subAppearance,
  ]);

  const handleTimeDisplay = useCallback((t: number, d: number) => {
    setCurrentTimeSec(t);
    if (d > 0) setDurationSec(d);
  }, []);

  const handleEnded = useCallback(() => {
    if (playback.isPlaying) {
      peer.setPlaybackState(false, effectiveDuration, false);
    }
  }, [playback.isPlaying, peer, effectiveDuration]);

  const handleCopyCode = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/room/${roomCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Ignore if clipboard blocked
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleSyncNow = () => {
    peer.requestPing();
    peer.seekTo(currentTimeRef.current);
    setSyncPulse(true);
    window.setTimeout(() => setSyncPulse(false), 800);
  };

  const handlePickLocalFile = (file: File) => {
    if (localFileUrl) URL.revokeObjectURL(localFileUrl);
    const url = URL.createObjectURL(file);
    setLocalFileUrl(url);
    setLocalFileName(file.name);

    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = url;
    probe.onloadedmetadata = () => {
      const localMovie: MovieItem = {
        id: `local-${file.name.slice(0, 20)}`,
        title: file.name.replace(/\.(mp4|webm|mkv|mov|m4v|ogg)$/i, ''),
        director: 'Shared local file',
        year: new Date().getFullYear(),
        durationSec: Number.isFinite(probe.duration) ? Math.round(probe.duration) : 3600,
        genre: 'Personal',
        mood: 'Synced locally',
        synopsis: 'Private video file synced locally between both partners.',
        poster: movie.poster,
        sourceType: 'local',
        ambientColor: '#d98a36',
      };
      peer.setupMovie(localMovie);
    };
  };

  const handleSelectMovie = (nextMovie: MovieItem) => {
    peer.setupMovie(nextMovie);
    setCurrentTimeSec(0);
    setDurationSec(nextMovie.durationSec || 0);
  };

  if (peer.status === 'error' && peer.errorMessage) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0C0B0B] px-6 text-center text-[#F5F1EB]">
        <h1 className="font-serif text-3xl font-normal">Could not open room</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-[#A39D95]">{peer.errorMessage}</p>
        <button
          type="button"
          onClick={onExit}
          className="mt-6 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955]"
        >
          Back to MovieParty
        </button>
      </div>
    );
  }

  const progressPct =
    effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTimeSec / effectiveDuration) * 100)) : 0;

  return (
    <div className="flex min-h-dvh flex-col bg-[#0C0B0B] text-[#F5F1EB] lg:h-dvh lg:overflow-hidden">
      {/* Compact Screening Room Header */}
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#F5F1EB]/10 bg-[#110F0E] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onExit}
            aria-label="Leave screening room"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="truncate font-serif text-base font-normal text-[#F5F1EB] sm:text-lg">
              {movie.title}
            </h1>
            <p className="truncate text-[11px] text-[#A39D95]">
              {peer.partner ? `with ${peer.partner.name}` : 'Solo · waiting'}
              {peer.rttMs !== null && peer.partner ? ` · ${peer.rttMs}ms` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyCode}
            aria-label={`Copy invite link for room ${roomCode}`}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#F5F1EB]/12 bg-[#1A1716] px-3 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#F5F1EB]/25 whitespace-nowrap shrink-0"
          >
            <span className="font-mono tracking-wider">{roomCode}</span>
            {copiedCode ? (
              <Check className="h-3.5 w-3.5 text-[#E5A93C]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[#A39D95]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label="Change movie"
            className="hidden h-9 items-center gap-1.5 rounded-lg border border-[#F5F1EB]/12 bg-[#1A1716] px-3 text-xs font-medium text-[#F5F1EB] transition-colors hover:border-[#F5F1EB]/25 sm:inline-flex whitespace-nowrap shrink-0"
          >
            <Film className="h-3.5 w-3.5 text-[#E5A93C]" />
            Change Movie
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? 'Hide chat panel' : 'Show chat panel'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F5F1EB]/12 bg-[#1A1716] text-[#A39D95] transition-colors hover:text-[#F5F1EB]"
          >
            {sidebarOpen ? (
              <PanelRightClose className="h-4 w-4" />
            ) : (
              <PanelRightOpen className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Theater Workspace */}
      <div className="relative flex flex-1 flex-col lg:min-h-0 lg:flex-row lg:overflow-hidden">
        {/* Widescreen Stage + Playback Controls */}
        <main className="relative flex shrink-0 flex-col justify-between p-3 sm:p-5 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            <MovieStage
              movie={movie}
              playback={playback}
              clockOffsetMs={peer.hostClockOffsetMs}
              volume={volume}
              muted={muted}
              liveReactions={peer.liveReactions}
              localFileUrl={localFileUrl}
              localFileName={localFileName}
              subtitles={peer.subtitles}
              subtitleAppearance={subAppearance}
              seekSignal={peer.seekSignal}
              onLocalFilePick={handlePickLocalFile}
              onTorrentFileSelect={peer.selectTorrentFile}
              onSubtitleDrop={(fileName, rawText, format) => {
                peer.shareSubtitleFile(fileName, rawText, format);
              }}
              onReportPlayback={peer.reportLocalPlayback}
              onTimeDisplay={handleTimeDisplay}
              onTogglePlay={handleTogglePlay}
              onEnded={handleEnded}
              stageRef={stageRef}
            />
          </div>

          {/* Playback Controls Bar */}
          <div className="mt-3 shrink-0 rounded-xl border border-[#F5F1EB]/10 bg-[#141211] px-4 py-3">
            <div className="relative flex items-center gap-3">
              <span className="w-11 font-mono text-xs text-[#F5F1EB] tabular-nums shrink-0">
                {formatTimecode(currentTimeSec)}
              </span>

              <div className="relative flex h-6 flex-1 items-center">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F5F1EB]/12">
                  <div
                    className="h-full rounded-full bg-[#E5A93C]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                {effectiveDuration > 0 &&
                  peer.recentReactions.map((rx) => {
                    const leftPct = Math.min(99, Math.max(1, (rx.movieTimeSec / effectiveDuration) * 100));
                    return (
                      <span
                        key={rx.id}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#E5A93C]/85"
                        style={{ left: `${leftPct}%` }}
                      />
                    );
                  })}

                <input
                  type="range"
                  aria-label="Movie timeline scrubber"
                  min={0}
                  max={effectiveDuration || 100}
                  step={0.5}
                  value={Math.min(currentTimeSec, effectiveDuration || 100)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  disabled={effectiveDuration <= 0}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                />
              </div>

              <span className="w-11 text-right font-mono text-xs text-[#A39D95] tabular-nums shrink-0">
                {effectiveDuration > 0 ? formatTimecode(effectiveDuration) : '--:--'}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={playback.isPlaying ? 'Pause movie' : 'Play movie'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E5A93C] px-3.5 text-xs font-semibold text-[#121110] transition-colors hover:bg-[#F0B955] whitespace-nowrap shrink-0"
                >
                  {playback.isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5 fill-current" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Play
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleRelativeSeek(-10)}
                  aria-label="Jump back 10 seconds"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRelativeSeek(10)}
                  aria-label="Jump forward 10 seconds"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
                >
                  <RotateCw className="h-4 w-4" />
                </button>

                <div className="ml-2 hidden items-center gap-2 sm:flex">
                  <button
                    type="button"
                    onClick={() => setMuted((prev) => !prev)}
                    aria-label={muted ? 'Unmute movie' : 'Mute movie'}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label="Movie volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setVolume(next);
                      if (next > 0 && muted) setMuted(false);
                    }}
                    className="h-1 w-20 cursor-pointer accent-[#E5A93C]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  aria-label="Choose another movie"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB] sm:hidden"
                >
                  <Film className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setSubtitlesOpen(true)}
                  aria-label="Subtitle settings"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-2.5 ${
                    peer.subtitles && subAppearance.enabled
                      ? 'text-[#E5A93C] hover:bg-[#E5A93C]/12'
                      : 'text-[#A39D95] hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]'
                  }`}
                >
                  <Subtitles className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {peer.subtitles ? 'CC on' : 'Subtitles'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSyncNow}
                  aria-label="Bring both screens to current time"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB] whitespace-nowrap shrink-0 sm:px-2.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncPulse ? 'text-[#E5A93C]' : ''}`} />
                  <span className="hidden sm:inline">{syncPulse ? 'Synced' : 'Align'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
                >
                  {isFullscreen ? (
                    <Minimize className="h-4 w-4" />
                  ) : (
                    <Maximize className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* Dedicated Full-Height Text Chat Panel */}
        {sidebarOpen && (
          <aside className="flex w-full shrink-0 flex-col border-t border-[#F5F1EB]/10 bg-[#141211] lg:h-full lg:w-[340px] lg:border-l lg:border-t-0 lg:overflow-hidden">
            <TheaterChat
              roomCode={roomCode}
              status={peer.status}
              errorMessage={peer.errorMessage}
              partner={peer.partner}
              messages={peer.messages}
              localClientId={clientId}
              currentTimeSec={currentTimeSec}
              onSendMessage={(text) => peer.sendChatMessage(text, currentTimeSec)}
              onSendReaction={(kind) => peer.sendReaction(kind, currentTimeSec)}
              onJumpToTime={handleSeek}
              onRetryConnect={peer.retryConnect}
            />
          </aside>
        )}
      </div>

      {pickerOpen && (
        <MoviePickerDrawer
          currentMovieId={movie.id}
          onClose={() => setPickerOpen(false)}
          onSelectMovie={handleSelectMovie}
          onPickLocalFile={handlePickLocalFile}
        />
      )}

      {subtitlesOpen && (
        <SubtitlePanel
          subtitles={peer.subtitles}
          appearance={subAppearance}
          partnerName={peer.partner?.name ?? null}
          onShareFile={peer.shareSubtitleFile}
          onChangeOffset={peer.updateSubtitleOffset}
          onClearSubtitles={peer.clearSubtitles}
          onChangeAppearance={handleAppearanceChange}
          onClose={() => setSubtitlesOpen(false)}
        />
      )}
    </div>
  );
}
