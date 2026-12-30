import type { SubtitleAppearance, SubtitleCue } from '../types/theater';

export const DEFAULT_SUBTITLE_APPEARANCE: SubtitleAppearance = {
  enabled: true,
  fontSize: 'md',
  textColor: 'warm',
  bgOpacity: 'soft',
  position: 'bottom',
};

export const MAX_SUBTITLE_BYTES = 2 * 1024 * 1024; // 2 MB
export const SUBTITLE_CHUNK_SIZE = 24_000; // safe under WebRTC DataChannel message limits

/**
 * Strips inline HTML/SRT formatting tags and control characters so cues always
 * render safely as plain text inside React nodes (no XSS via shared subtitle files).
 */
export function sanitizeCueText(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\{\\[^}]*\}/g, '') // strip ASS/SSA override tags like {\an8}
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

/** Parses an SRT or VTT timestamp (`00:01:23,456` or `01:23.456`) to seconds. */
export function parseSubtitleTimestamp(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.').split(/\s+/)[0] ?? '';
  const match = cleaned.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/);
  if (!match) return null;

  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const msRaw = match[4] ?? '0';
  const millis = Number(msRaw.padEnd(3, '0'));

  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds + millis / 1000;
}

/** Parses .srt or .vtt subtitle text into sorted, sanitized cues. */
export function parseSubtitleText(rawText: string, format: 'srt' | 'vtt'): SubtitleCue[] {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const body = format === 'vtt' ? normalized.replace(/^WEBVTT[^\n]*\n+/i, '') : normalized;
  const blocks = body.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const lines = blocks[i].split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    if (lines[0].startsWith('NOTE') || lines[0].startsWith('STYLE') || lines[0].startsWith('REGION')) {
      continue;
    }

    const timingIdx = lines.findIndex((line) => line.includes('-->'));
    if (timingIdx === -1) continue;

    const [startRaw, endRaw] = lines[timingIdx].split('-->');
    if (!startRaw || !endRaw) continue;
    const startSec = parseSubtitleTimestamp(startRaw);
    const endSec = parseSubtitleTimestamp(endRaw);
    if (startSec === null || endSec === null || endSec <= startSec) continue;

    const text = sanitizeCueText(lines.slice(timingIdx + 1).join('\n'));
    if (!text) continue;

    cues.push({
      id: `cue-${i}-${Math.round(startSec * 1000)}`,
      startSec,
      endSec,
      text,
    });
  }

  return cues.sort((a, b) => a.startSec - b.startSec);
}

/** Returns all active subtitle lines at `movieTimeSec`, applying shared timing offset. */
export function getActiveSubtitleText(
  cues: SubtitleCue[] | undefined,
  movieTimeSec: number,
  offsetSec = 0
): string | null {
  if (!cues || cues.length === 0) return null;
  const effectiveTime = movieTimeSec - offsetSec;
  const active: string[] = [];

  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    if (cue.startSec > effectiveTime) break;
    if (effectiveTime >= cue.startSec && effectiveTime <= cue.endSec) {
      active.push(cue.text);
    }
  }

  return active.length > 0 ? active.join('\n') : null;
}

/** Splits a JSON string into safe chunks for PeerJS WebRTC data channel transfer. */
export function chunkString(input: string, chunkSize = SUBTITLE_CHUNK_SIZE): string[] {
  if (!input) return [''];
  const chunks: string[] = [];
  for (let i = 0; i < input.length; i += chunkSize) {
    chunks.push(input.slice(i, i + chunkSize));
  }
  return chunks;
}

export function detectSubtitleFormat(fileName: string): 'srt' | 'vtt' | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.srt')) return 'srt';
  if (lower.endsWith('.vtt')) return 'vtt';
  return null;
}

export function clampSubtitleOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(-10, Math.min(10, value)) * 10) / 10;
}
