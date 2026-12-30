export type MovieSourceType = 'reel' | 'video' | 'youtube' | 'torrent' | 'local';

export interface ReelChapter {
  time: number;
  label: string;
  caption: string;
  image: string;
}

export interface MovieItem {
  id: string;
  title: string;
  director: string;
  year: number;
  durationSec: number;
  genre: string;
  mood: string;
  synopsis: string;
  poster: string;
  sourceType: MovieSourceType;
  /** Validated direct video URL, YouTube video ID, or magnet:? URI */
  sourceUrl?: string;
  /** Optional chosen video file index inside a multi-file torrent */
  torrentFileIndex?: number;
  /** Optional subtitle file hint or notes */
  chapters?: ReelChapter[];
  ambientColor?: string;
}

export type PlaybackReason = 'manual' | 'buffering' | 'catchup' | 'movie_change' | 'ended';

export interface PlaybackState {
  isPlaying: boolean;
  /** Position in seconds recorded at `updatedAt` */
  baseTime: number;
  /** Reference epoch ms (host clock) when `baseTime` was stamped */
  updatedAt: number;
  updatedBy: string;
  reason: PlaybackReason;
  /** True when playback was automatically paused to wait for a lagging/buffering partner */
  autoPaused?: boolean;
  /** Name of the partner we are waiting for, if auto-paused */
  waitingForName?: string;
}

export interface Participant {
  id: string;
  name: string;
  role: 'host' | 'guest';
  joinedAt: number;
  buffering: boolean;
  currentTimeSec: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  movieTimeSec: number;
  createdAt: number;
  system?: boolean;
}

export type ReactionKind = 'heart' | 'laugh' | 'gasp' | 'popcorn' | 'tear';

export interface ReactionEvent {
  id: string;
  senderId: string;
  senderName: string;
  kind: ReactionKind;
  movieTimeSec: number;
  createdAt: number;
}

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SharedSubtitleTrack {
  id: string;
  fileName: string;
  format: 'srt' | 'vtt';
  cues: SubtitleCue[];
  offsetSec: number;
  sharedBy: string;
  sharedAt: number;
}

export type SubtitleFontSize = 'sm' | 'md' | 'lg' | 'xl';
export type SubtitleColor = 'warm' | 'white' | 'amber' | 'sky';
export type SubtitleBgOpacity = 'none' | 'soft' | 'solid';
export type SubtitlePosition = 'bottom' | 'raised' | 'high';

export interface SubtitleAppearance {
  enabled: boolean;
  fontSize: SubtitleFontSize;
  textColor: SubtitleColor;
  bgOpacity: SubtitleBgOpacity;
  position: SubtitlePosition;
}

export interface ParsedMovieInput {
  ok: true;
  sourceType: 'video' | 'youtube' | 'torrent';
  sourceUrl: string;
  suggestedTitle: string;
}

export interface ParsedMovieError {
  ok: false;
  error: string;
}

/** Messages sent directly over PeerJS WebRTC DataChannel */
export type PeerPacket =
  | { type: 'hello'; participant: Participant }
  | {
      type: 'room:snapshot';
      host: Participant;
      movie: MovieItem;
      playback: PlaybackState;
      messages: ChatMessage[];
      subtitles: SharedSubtitleTrack | null;
      hostTime: number;
    }
  | {
      type: 'playback:update';
      playback: PlaybackState;
      actionId: string;
      /** Explicit jump flag — true only when a user deliberately seeks/jumps */
      explicitSeek?: boolean;
    }
  | { type: 'playback:heartbeat'; timeSec: number; buffering: boolean; sentAt: number }
  | { type: 'movie:setup'; movie: MovieItem; actionId: string; senderName: string }
  | { type: 'movie:torrent-file'; fileIndex: number; fileName: string; senderName: string }
  | { type: 'subtitle:chunk'; transferId: string; fileName: string; format: 'srt' | 'vtt'; offsetSec: number; sharedBy: string; index: number; total: number; data: string }
  | { type: 'subtitle:offset'; offsetSec: number; senderName: string }
  | { type: 'subtitle:clear'; senderName: string }
  | { type: 'chat:message'; message: ChatMessage }
  | { type: 'reaction:event'; reaction: ReactionEvent }
  | { type: 'ping'; sentAt: number }
  | { type: 'pong'; sentAt: number; responderTime: number };
