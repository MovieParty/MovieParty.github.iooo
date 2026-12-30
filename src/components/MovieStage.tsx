import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  FileVideo,
  Heart,
  Laugh,
  Magnet,
  Pause,
  Play,
  Popcorn,
  Smile,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useWebTorrent } from '../hooks/useWebTorrent';
import type {
  MovieItem,
  PlaybackState,
  ReactionEvent,
  SharedSubtitleTrack,
  SubtitleAppearance,
} from '../types/theater';
import { detectSubtitleFormat, getActiveSubtitleText, MAX_SUBTITLE_BYTES } from '../utils/subtitles';
import { computeAuthoritativeTime, formatBytesPerSec } from '../utils/sync';

interface MovieStageProps {
  movie: MovieItem;
  playback: PlaybackState;
  clockOffsetMs: number;
  volume: number;
  muted: boolean;
  liveReactions: ReactionEvent[];
  localFileUrl: string | null;
  localFileName: string | null;
  subtitles: SharedSubtitleTrack | null;
  subtitleAppearance: SubtitleAppearance;
  seekSignal: { positionSec: number; nonce: number } | null;
  onLocalFilePick: (file: File) => void;
  onTorrentFileSelect: (fileIndex: number, fileName: string) => void;
  onSubtitleDrop: (fileName: string, rawText: string, format: 'srt' | 'vtt') => void;
  onReportPlayback: (timeSec: number, buffering: boolean) => void;
  onTimeDisplay: (timeSec: number, durationSec: number) => void;
  onTogglePlay: () => void;
  onEnded: () => void;
  stageRef: React.RefObject<HTMLDivElement | null>;
}

const SUB_COLOR_MAP: Record<SubtitleAppearance['textColor'], string> = {
  warm: '#F5F1EB',
  white: '#FFFFFF',
  amber: '#F4C95D',
  sky: '#A8D8FF',
};

export function MovieStage({
  movie,
  playback,
  clockOffsetMs,
  volume,
  muted,
  liveReactions,
  localFileUrl,
  localFileName,
  subtitles,
  subtitleAppearance,
  seekSignal,
  onLocalFilePick,
  onTorrentFileSelect,
  onSubtitleDrop,
  onReportPlayback,
  onTimeDisplay,
  onTogglePlay,
  onEnded,
  stageRef,
}: MovieStageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ytPlayerRef = useRef<{
    getCurrentTime?: () => number;
    getDuration?: () => number;
    seekTo?: (t: number, allow: boolean) => void;
    playVideo?: () => void;
    pauseVideo?: () => void;
    setVolume?: (v: number) => void;
    mute?: () => void;
    unMute?: () => void;
    destroy?: () => void;
  } | null>(null);

  const [reelTime, setReelTime] = useState(0);
  const [videoTime, setVideoTime] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [ytReady, setYtReady] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const lastAppliedSeekRef = useRef<number | null>(null);

  // WebTorrent integration activates strictly when sourceType === 'torrent'
  const torrentStats = useWebTorrent(
    movie.sourceType === 'torrent' ? movie.sourceUrl ?? null : null,
    videoRef,
    movie.torrentFileIndex
  );

  // Clear transient error on movie change
  useEffect(() => {
    setVideoError(null);
    setVideoTime(0);
    setReelTime(0);
  }, [movie.id, movie.sourceUrl, localFileUrl]);

  // Built-in screening reel timer synced to reference clock (no jump glitching)
  useEffect(() => {
    if (movie.sourceType !== 'reel') return;
    let rafId = 0;
    let lastEmit = 0;

    const tick = (ts: number) => {
      const refNow = Date.now() + clockOffsetMs;
      const expected = computeAuthoritativeTime(playbackRef.current, refNow, movie.durationSec);
      if (ts - lastEmit > 80) {
        lastEmit = ts;
        setReelTime(expected);
        onReportPlayback(expected, false);
        onTimeDisplay(expected, movie.durationSec);
        if (playbackRef.current.isPlaying && expected >= movie.durationSec) {
          onEnded();
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [movie.sourceType, movie.durationSec, clockOffsetMs, onReportPlayback, onTimeDisplay, onEnded]);

  // Apply play/pause state to HTML5 <video> WITHOUT auto-jumping the lagger!
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (movie.sourceType !== 'video' && movie.sourceType !== 'local' && movie.sourceType !== 'torrent') {
      return;
    }

    if (playback.isPlaying) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [playback.isPlaying, movie.sourceType, localFileUrl, movie.sourceUrl]);

  // Only jump video.currentTime on EXPLICIT user seeks (scrubber, -10s/+10s, @timestamp, movie reset)
  useEffect(() => {
    if (!seekSignal || seekSignal.nonce === lastAppliedSeekRef.current) return;
    lastAppliedSeekRef.current = seekSignal.nonce;

    if (movie.sourceType === 'reel') {
      setReelTime(seekSignal.positionSec);
      return;
    }

    const el = videoRef.current;
    if (el && (movie.sourceType === 'video' || movie.sourceType === 'local' || movie.sourceType === 'torrent')) {
      try {
        el.currentTime = seekSignal.positionSec;
      } catch {
        // Video metadata not loaded yet
      }
      setVideoTime(seekSignal.positionSec);
      return;
    }

    if (movie.sourceType === 'youtube' && ytPlayerRef.current?.seekTo) {
      ytPlayerRef.current.seekTo(seekSignal.positionSec, true);
      setVideoTime(seekSignal.positionSec);
    }
  }, [seekSignal, movie.sourceType]);

  // Keep HTML5 <video> volume synced
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = Math.min(1, Math.max(0, volume));
    el.muted = muted;
  }, [volume, muted, movie.sourceType, localFileUrl]);

  // YouTube IFrame API setup & play/pause control (no forced lag-jumping)
  useEffect(() => {
    if (movie.sourceType !== 'youtube' || !movie.sourceUrl) {
      setYtReady(false);
      return;
    }

    let cancelled = false;
    setYtReady(false);

    const mountPlayer = () => {
      if (cancelled || !ytContainerRef.current) return;
      const win = window as unknown as {
        YT?: {
          Player: new (
            el: HTMLElement,
            opts: Record<string, unknown>
          ) => NonNullable<typeof ytPlayerRef.current>;
          PlayerState?: { BUFFERING: number; ENDED: number };
        };
      };
      if (!win.YT?.Player) return;

      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = new win.YT.Player(ytContainerRef.current, {
        videoId: movie.sourceUrl,
        width: '100%',
        height: '100%',
        playerVars: {
          controls: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
        },
        events: {
          onReady: () => {
            if (!cancelled) setYtReady(true);
          },
          onStateChange: (ev: { data: number }) => {
            if (ev.data === 3) {
              // YT BUFFERING
              onReportPlayback(ytPlayerRef.current?.getCurrentTime?.() ?? 0, true);
            } else if (ev.data === 1 || ev.data === 2) {
              onReportPlayback(ytPlayerRef.current?.getCurrentTime?.() ?? 0, false);
            } else if (ev.data === 0) {
              onEnded();
            }
          },
          onError: () => {
            if (!cancelled) {
              setVideoError('This YouTube video cannot be embedded. Try another link or pick a curated short.');
            }
          },
        },
      });
    };

    const existingScript = document.getElementById('yt-iframe-api');
    const win = window as unknown as {
      YT?: { Player?: unknown };
      onYouTubeIframeAPIReady?: () => void;
    };

    if (win.YT?.Player) {
      mountPlayer();
    } else {
      win.onYouTubeIframeAPIReady = mountPlayer;
      if (!existingScript) {
        const script = document.createElement('script');
        script.id = 'yt-iframe-api';
        script.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = null;
    };
  }, [movie.sourceType, movie.sourceUrl, onReportPlayback, onEnded]);

  useEffect(() => {
    if (movie.sourceType !== 'youtube' || !ytReady) return;
    const player = ytPlayerRef.current;
    if (!player) return;

    if (playback.isPlaying) player.playVideo?.();
    else player.pauseVideo?.();

    if (muted) player.mute?.();
    else {
      player.unMute?.();
      player.setVolume?.(Math.round(volume * 100));
    }

    const poll = window.setInterval(() => {
      const t = player.getCurrentTime?.() ?? 0;
      const d = player.getDuration?.() ?? 0;
      setVideoTime(t);
      onReportPlayback(t, false);
      onTimeDisplay(t, d);
    }, 500);
    return () => window.clearInterval(poll);
  }, [movie.sourceType, ytReady, playback.isPlaying, muted, volume, onReportPlayback, onTimeDisplay]);

  const currentDisplayTime = movie.sourceType === 'reel' ? reelTime : videoTime;
  const activeCueText =
    subtitleAppearance.enabled && subtitles
      ? getActiveSubtitleText(subtitles.cues, currentDisplayTime, subtitles.offsetSec)
      : null;

  // Drag & drop .srt / .vtt directly onto movie screen
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const format = detectSubtitleFormat(file.name);
    if (format && file.size <= MAX_SUBTITLE_BYTES) {
      const text = await file.text();
      onSubtitleDrop(file.name, text, format);
    } else if (file.type.startsWith('video/')) {
      onLocalFilePick(file);
    }
  };

  // Determine current chapter for built-in screening reels
  const chapters = movie.chapters ?? [
    { time: 0, label: movie.title, caption: movie.synopsis, image: movie.poster },
  ];
  let activeChapter = chapters[0];
  for (const ch of chapters) {
    if (reelTime >= ch.time) activeChapter = ch;
  }

  return (
    <div
      ref={stageRef}
      data-testid="movie-stage"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => void handleDrop(e)}
      className={`relative flex w-full flex-1 items-center justify-center overflow-hidden rounded-2xl border bg-[#050505] aspect-video transition-colors ${
        isDragOver ? 'border-[#E5A93C]' : 'border-[#F5F1EB]/10'
      }`}
      style={{
        boxShadow: movie.ambientColor ? `0 24px 90px -28px ${movie.ambientColor}38` : undefined,
      }}
    >
      {/* Built-in Screening Reel */}
      {movie.sourceType === 'reel' && (
        <div
          className="relative h-full w-full overflow-hidden select-none"
          onClick={onTogglePlay}
          role="presentation"
        >
          <img
            key={activeChapter.image}
            src={activeChapter.image}
            alt={activeChapter.label}
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover transition-opacity duration-700 animate-cinema-reel ${
              playback.isPlaying ? '' : 'cinema-reel-paused'
            }`}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/30"
          />

          {!activeCueText && (
            <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-end justify-between gap-4 sm:bottom-6 sm:left-6 sm:right-6">
              <div className="max-w-xl min-w-0">
                <p className="text-[11px] font-medium tracking-wide text-[#E5A93C] sm:text-xs">
                  {activeChapter.label}
                </p>
                <p
                  className={`mt-0.5 font-serif text-sm text-[#F5F1EB]/95 sm:mt-1 sm:text-xl ${
                    playback.isPlaying ? 'block' : 'hidden sm:block'
                  }`}
                >
                  {activeChapter.caption}
                </p>
              </div>
              <p className="hidden text-xs text-[#F5F1EB]/60 sm:block shrink-0">
                {playback.isPlaying ? 'Watching together' : 'Paused'}
              </p>
            </div>
          )}

          {!playback.isPlaying && !playback.autoPaused && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay();
              }}
              aria-label="Play movie"
              className="absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#F5F1EB]/25 bg-black/60 text-[#F5F1EB] backdrop-blur-sm transition-transform hover:scale-105 hover:bg-[#E5A93C] hover:text-[#121110] hover:border-[#E5A93C] sm:h-16 sm:w-16"
            >
              <Play className="h-5 w-5 fill-current translate-x-[1px] sm:h-6 sm:w-6" />
            </button>
          )}
        </div>
      )}

      {/* Direct HTML5 Video Stream / Local File / WebTorrent Video */}
      {(movie.sourceType === 'video' || movie.sourceType === 'local' || movie.sourceType === 'torrent') && (
        <>
          <video
            ref={videoRef}
            src={
              movie.sourceType === 'video'
                ? movie.sourceUrl
                : movie.sourceType === 'local'
                  ? localFileUrl ?? undefined
                  : undefined
            }
            className={`h-full w-full bg-black object-contain ${
              movie.sourceType === 'local' && !localFileUrl ? 'hidden' : 'block'
            }`}
            playsInline
            onClick={onTogglePlay}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              setVideoTime(el.currentTime);
              onReportPlayback(el.currentTime, false);
              if (Number.isFinite(el.duration) && el.duration > 0) {
                onTimeDisplay(el.currentTime, el.duration);
              }
            }}
            onWaiting={(e) => {
              onReportPlayback(e.currentTarget.currentTime, true);
            }}
            onStalled={(e) => {
              onReportPlayback(e.currentTarget.currentTime, true);
            }}
            onCanPlay={(e) => {
              onReportPlayback(e.currentTarget.currentTime, false);
            }}
            onPlaying={(e) => {
              onReportPlayback(e.currentTarget.currentTime, false);
            }}
            onEnded={onEnded}
            onError={() => {
              if (movie.sourceType === 'video') {
                setVideoError('Could not play this video URL. Check that it points directly to an .mp4 or .webm file.');
              }
            }}
          />

          {/* Local file picker prompt when no file selected yet */}
          {movie.sourceType === 'local' && !localFileUrl && (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#121110] p-8 text-center">
              <FileVideo className="h-10 w-10 text-[#E5A93C]" />
              <h3 className="mt-4 font-serif text-2xl text-[#F5F1EB]">
                Pick “{movie.title}” from your device
              </h3>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#A39D95]">
                Your file never leaves your laptop. Once both of you select the matching movie file, playback and subtitles stay synced together.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onLocalFilePick(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955]"
              >
                <Upload className="h-4 w-4" />
                Choose Video File
              </button>
            </div>
          )}

          {movie.sourceType === 'local' && localFileUrl && localFileName && (
            <div className="pointer-events-none absolute left-4 top-4 rounded-md bg-black/65 px-2.5 py-1 text-xs text-[#F5F1EB]/85 backdrop-blur-sm">
              {localFileName}
            </div>
          )}

          {/* WebTorrent status / connecting overlay */}
          {movie.sourceType === 'torrent' && (
            <div className="pointer-events-none absolute left-4 right-4 top-4 flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-lg bg-black/75 px-3 py-1.5 text-xs text-[#F5F1EB] backdrop-blur-sm border border-[#F5F1EB]/12">
                <Magnet className="h-3.5 w-3.5 text-[#E5A93C]" />
                {torrentStats.state === 'loading-engine' && <span>Loading torrent engine…</span>}
                {torrentStats.state === 'connecting' && <span>Finding WebRTC peers…</span>}
                {torrentStats.state === 'streaming' && (
                  <span className="tabular-nums">
                    {Math.round(torrentStats.progress * 100)}% · {torrentStats.numPeers} peers ·{' '}
                    {formatBytesPerSec(torrentStats.downloadSpeed)}
                  </span>
                )}
                {torrentStats.state === 'error' && (
                  <span className="text-[#F28482]">{torrentStats.error}</span>
                )}
              </div>

              {torrentStats.files.length > 1 && (
                <select
                  aria-label="Choose video file inside torrent"
                  value={torrentStats.activeFileIndex ?? 0}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    const picked = torrentStats.files.find((f) => f.index === idx);
                    if (picked) onTorrentFileSelect(picked.index, picked.name);
                  }}
                  className="pointer-events-auto max-w-[240px] rounded-lg border border-[#F5F1EB]/15 bg-black/80 px-2.5 py-1.5 text-xs text-[#F5F1EB] backdrop-blur-sm"
                >
                  {torrentStats.files.map((file) => (
                    <option key={file.index} value={file.index}>
                      {file.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {movie.sourceType === 'torrent' && torrentStats.state === 'connecting' && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0C0B0B]/70 px-6 text-center">
              <Magnet className="h-8 w-8 text-[#E5A93C]" />
              <p className="mt-3 font-serif text-xl text-[#F5F1EB]">Connecting to torrent peers…</p>
              <p className="mt-1.5 max-w-md text-xs text-[#A39D95]">
                Browser streaming only connects to WebRTC-enabled seeders. If no peers appear, try a direct video URL or select a local file.
              </p>
            </div>
          )}

          {videoError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0C0B0B]/95 p-6 text-center">
              <AlertCircle className="h-8 w-8 text-[#F28482]" />
              <p className="mt-3 max-w-md text-sm text-[#F5F1EB]">{videoError}</p>
            </div>
          )}
        </>
      )}

      {/* YouTube Embed */}
      {movie.sourceType === 'youtube' && (
        <div className="relative h-full w-full bg-black">
          <div ref={ytContainerRef} className="h-full w-full" />
          {videoError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0C0B0B]/95 p-6 text-center">
              <AlertCircle className="h-8 w-8 text-[#F28482]" />
              <p className="mt-3 max-w-md text-sm text-[#F5F1EB]">{videoError}</p>
            </div>
          )}
        </div>
      )}

      {/* Wait-Together Auto-Pause Banner (never jumps the lagging viewer) */}
      {playback.autoPaused && (
        <div
          role="status"
          className="pointer-events-none absolute left-1/2 top-5 z-20 -translate-x-1/2 inline-flex items-center gap-2 rounded-lg border border-[#E5A93C]/40 bg-black/85 px-4 py-2 text-xs font-medium text-[#F5F1EB] backdrop-blur-md"
        >
          <Pause className="h-3.5 w-3.5 text-[#E5A93C]" />
          <span>
            Paused — waiting for {playback.waitingForName || 'your partner'} to catch up…
          </span>
        </div>
      )}

      {/* Safe Plain-Text Subtitle Overlay */}
      {activeCueText && (
        <div
          aria-live="off"
          data-testid="subtitle-overlay"
          className={`pointer-events-none absolute inset-x-4 z-20 flex justify-center sm:inset-x-10 ${
            subtitleAppearance.position === 'bottom'
              ? 'bottom-5 sm:bottom-8'
              : subtitleAppearance.position === 'raised'
                ? 'bottom-12 sm:bottom-16'
                : 'bottom-20 sm:bottom-24'
          }`}
        >
          <p
            className={`max-w-3xl whitespace-pre-line rounded-md px-3 py-1 text-center font-sans leading-snug ${
              subtitleAppearance.fontSize === 'sm'
                ? 'text-xs sm:text-sm'
                : subtitleAppearance.fontSize === 'md'
                  ? 'text-sm sm:text-base'
                  : subtitleAppearance.fontSize === 'lg'
                    ? 'text-base sm:text-xl'
                    : 'text-lg sm:text-2xl'
            } ${
              subtitleAppearance.bgOpacity === 'none'
                ? 'bg-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]'
                : subtitleAppearance.bgOpacity === 'soft'
                  ? 'bg-black/62'
                  : 'bg-black/92'
            }`}
            style={{ color: SUB_COLOR_MAP[subtitleAppearance.textColor] }}
          >
            {activeCueText}
          </p>
        </div>
      )}

      {/* Drop target cue */}
      {isDragOver && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#0C0B0B]/70 backdrop-blur-xs">
          <p className="rounded-xl border border-[#E5A93C] bg-[#161413] px-5 py-3 text-sm font-medium text-[#F5F1EB]">
            Drop a .srt/.vtt subtitle file or local movie to share
          </p>
        </div>
      )}

      {/* Floating GPU-composited reactions */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 right-6 z-20 flex flex-col items-end gap-2"
      >
        {liveReactions.map((rx, index) => {
          const offsetX = ((index % 3) - 1) * 24;
          return (
            <div
              key={rx.id}
              className="animate-float-reaction flex items-center gap-1.5 rounded-full border border-[#F5F1EB]/12 bg-black/65 px-2.5 py-1 text-xs text-[#F5F1EB] backdrop-blur-sm"
              style={{ marginRight: `${Math.max(0, 16 + offsetX)}px` }}
            >
              {rx.kind === 'heart' ? (
                <Heart className="h-3.5 w-3.5 fill-[#E5A93C] text-[#E5A93C]" />
              ) : rx.kind === 'laugh' ? (
                <Laugh className="h-3.5 w-3.5 text-[#E5A93C]" />
              ) : rx.kind === 'gasp' ? (
                <Sparkles className="h-3.5 w-3.5 text-[#E5A93C]" />
              ) : rx.kind === 'popcorn' ? (
                <Popcorn className="h-3.5 w-3.5 text-[#E5A93C]" />
              ) : (
                <Smile className="h-3.5 w-3.5 text-[#E5A93C]" />
              )}
              <span>{rx.senderName}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
