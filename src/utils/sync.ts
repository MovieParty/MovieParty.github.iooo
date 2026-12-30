import type { ParsedMovieError, ParsedMovieInput, PlaybackState } from '../types/theater';

export const ROOM_CODE_LENGTH = 6;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;

/**
 * Wait-together drift threshold: if a partner falls behind (or ahead) by more
 * than this amount during playback, we pause both together instead of forcing
 * the lagging viewer to jump forward.
 */
export const WAIT_TOGETHER_DRIFT_SEC = 2.0;
export const RESUME_SYNC_TOLERANCE_SEC = 0.75;

/**
 * Computes expected playback position at `nowMs` from a PlaybackState anchor.
 */
export function computeAuthoritativeTime(
  playback: Pick<PlaybackState, 'isPlaying' | 'baseTime' | 'updatedAt'>,
  nowMs: number,
  durationSec?: number
): number {
  const safeBase = Number.isFinite(playback.baseTime) ? Math.max(0, playback.baseTime) : 0;
  let computed = safeBase;

  if (playback.isPlaying) {
    const elapsedSec = Math.max(0, (nowMs - playback.updatedAt) / 1000);
    computed = safeBase + elapsedSec;
  }

  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0) {
    return Math.min(durationSec, Math.max(0, computed));
  }

  return Math.max(0, computed);
}

export type WaitTogetherDecision =
  | { action: 'none' }
  | { action: 'pause_wait'; pauseAtSec: number; waitingForName: string }
  | { action: 'resume_together'; resumeAtSec: number };

/**
 * Wait-together coordinator used by the room host so the slower/buffering
 * viewer is NEVER forcibly jumped ahead. Instead:
 * - If either viewer is buffering while playing -> pause both at the minimum
 *   (earliest) position so nobody misses a moment.
 * - If playback drift between viewers exceeds WAIT_TOGETHER_DRIFT_SEC -> pause
 *   both at the lagging viewer's timestamp so we wait for them to catch up.
 * - If auto-paused and both viewers are no longer buffering -> resume together.
 */
export function evaluateWaitTogether(params: {
  playback: PlaybackState;
  localTimeSec: number;
  localBuffering: boolean;
  localName: string;
  partnerTimeSec: number | null;
  partnerBuffering: boolean;
  partnerName: string | null;
  partnerConnected: boolean;
}): WaitTogetherDecision {
  const {
    playback,
    localTimeSec,
    localBuffering,
    localName,
    partnerTimeSec,
    partnerBuffering,
    partnerName,
    partnerConnected,
  } = params;

  if (!partnerConnected || partnerTimeSec === null || !partnerName) {
    return { action: 'none' };
  }

  if (playback.isPlaying) {
    if (localBuffering) {
      return {
        action: 'pause_wait',
        pauseAtSec: Math.max(0, Math.min(localTimeSec, partnerTimeSec)),
        waitingForName: localName,
      };
    }
    if (partnerBuffering) {
      return {
        action: 'pause_wait',
        pauseAtSec: Math.max(0, Math.min(localTimeSec, partnerTimeSec)),
        waitingForName: partnerName,
      };
    }
    const diff = localTimeSec - partnerTimeSec;
    if (Math.abs(diff) > WAIT_TOGETHER_DRIFT_SEC) {
      const laggingName = diff > 0 ? partnerName : localName;
      return {
        action: 'pause_wait',
        pauseAtSec: Math.max(0, Math.min(localTimeSec, partnerTimeSec)),
        waitingForName: laggingName,
      };
    }
    return { action: 'none' };
  }

  // Only auto-resume if the pause itself was triggered automatically by buffering/lag
  if (playback.autoPaused && !localBuffering && !partnerBuffering) {
    return {
      action: 'resume_together',
      resumeAtSec: Math.max(0, Math.min(localTimeSec, partnerTimeSec)),
    };
  }

  return { action: 'none' };
}

/** Formats seconds into MM:SS or H:MM:SS with clean padding. */
export function formatTimecode(totalSeconds: number): string {
  const clamped = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatBytesPerSec(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s';
  if (bytesPerSec >= 1024 * 1024) return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
  return `${Math.round(bytesPerSec / 1024)} KB/s`;
}

export function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code);
}

export function generateRoomCode(randomFn: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const idx = Math.floor(randomFn() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
    out += ROOM_CODE_ALPHABET[idx];
  }
  return out;
}

/** Deterministic PeerJS ID for a room's host so joiners only need the 6-char room code. */
export function getHostPeerId(roomCode: string): string {
  return `movieparty-${sanitizeRoomCode(roomCode).toLowerCase()}-host`;
}

export function sanitizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 28);
}

/** Parses hash URL (`#/room/CODE` or `#/room/CODE?autostart=1`) for GitHub Pages static routing. */
export function parseHashRoute(hash: string): {
  view: 'lobby' | 'room';
  roomCode?: string;
  autostart: boolean;
} {
  const raw = hash.replace(/^#/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const params = new URLSearchParams(queryPart);
  const autostart = params.get('autostart') === '1';

  const match = pathPart.match(/^\/?room\/([A-Za-z0-9-]+)\/?$/i);
  if (match) {
    const code = sanitizeRoomCode(match[1]);
    if (isValidRoomCode(code)) {
      return { view: 'room', roomCode: code, autostart };
    }
  }

  return { view: 'lobby', autostart };
}

/** Extracts a safe YouTube video ID from standard YouTube watch/share/embed URLs. */
export function extractYouTubeId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const idPattern = /^[A-Za-z0-9_-]{11}$/;

  if (host === 'youtu.be') {
    const segment = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
    return idPattern.test(segment) ? segment : null;
  }

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = parsed.searchParams.get('v');
    if (vParam && idPattern.test(vParam)) return vParam;

    const segments = parsed.pathname.split('/').filter(Boolean);
    if ((segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live') && segments[1]) {
      return idPattern.test(segments[1]) ? segments[1] : null;
    }
  }

  return null;
}

/**
 * Validates a BitTorrent magnet link (`magnet:?xt=urn:btih:<hex|base32>`).
 * Rejects malformed strings and non-magnet schemes.
 */
export function parseMagnetLink(raw: string): ParsedMovieInput | ParsedMovieError {
  const trimmed = raw.trim();
  if (!trimmed.toLowerCase().startsWith('magnet:?')) {
    return { ok: false, error: 'Magnet links must start with magnet:?' };
  }

  const query = trimmed.slice('magnet:?'.length);
  const params = new URLSearchParams(query);
  const xtValues = params.getAll('xt');
  const btih = xtValues.find((v) => /^urn:btih:([a-fA-F0-9]{40}|[A-Za-z2-7]{32})$/.test(v));

  if (!btih) {
    return {
      ok: false,
      error: 'Magnet link is missing a valid info hash (xt=urn:btih:...).',
    };
  }

  const displayName = params.get('dn')?.replace(/[+._]+/g, ' ').trim();
  const title = displayName ? displayName.slice(0, 72) : 'Torrent Screening';

  return {
    ok: true,
    sourceType: 'torrent',
    sourceUrl: trimmed,
    suggestedTitle: title,
  };
}

/**
 * Validates user-supplied movie links (direct video URL, YouTube URL, or magnet link).
 * Explicitly rejects unsafe schemes like `javascript:`, `data:`, `blob:`, `file:`.
 */
export function parseMovieInput(rawUrl: string): ParsedMovieInput | ParsedMovieError {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a direct video link (.mp4, .webm), YouTube URL, or magnet link.' };
  }

  if (trimmed.toLowerCase().startsWith('magnet:')) {
    return parseMagnetLink(trimmed);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid https:// video URL or magnet:? link.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Only http://, https://, and magnet:? links are supported.' };
  }

  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    return {
      ok: true,
      sourceType: 'youtube',
      sourceUrl: ytId,
      suggestedTitle: `YouTube Screening (${ytId})`,
    };
  }

  const lastSegment = parsed.pathname.split('/').filter(Boolean).pop() ?? 'Custom Screening';
  const readable = decodeURIComponent(lastSegment)
    .replace(/\.(mp4|webm|ogg|m4v|mov)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();

  return {
    ok: true,
    sourceType: 'video',
    sourceUrl: parsed.toString(),
    suggestedTitle: readable ? readable.slice(0, 60) : 'Custom Screening',
  };
}

/**
 * Appends an item to a list idempotently so duplicate PeerJS deliveries never
 * render the same message/reaction twice.
 */
export function appendUniqueById<T extends { id: string }>(
  items: T[],
  incoming: T,
  maxLength = 200
): T[] {
  if (items.some((item) => item.id === incoming.id)) {
    return items;
  }
  const next = [...items, incoming];
  return next.length > maxLength ? next.slice(next.length - maxLength) : next;
}
