import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import { getMovieById } from '../data/catalog';
import type {
  ChatMessage,
  MovieItem,
  Participant,
  PeerPacket,
  PlaybackState,
  ReactionEvent,
  ReactionKind,
  SharedSubtitleTrack,
} from '../types/theater';
import { chunkString, clampSubtitleOffset, parseSubtitleText } from '../utils/subtitles';
import {
  appendUniqueById,
  computeAuthoritativeTime,
  evaluateWaitTogether,
  getHostPeerId,
} from '../utils/sync';

export type PeerRoomStatus =
  | 'initializing'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

interface UsePeerRoomOptions {
  roomCode: string;
  role: 'host' | 'guest';
  displayName: string;
  clientId: string;
  initialMovieId?: string;
}

interface IncomingChunkBuffer {
  fileName: string;
  format: 'srt' | 'vtt';
  offsetSec: number;
  sharedBy: string;
  total: number;
  parts: Map<number, string>;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function usePeerRoom({
  roomCode,
  role,
  displayName,
  clientId,
  initialMovieId,
}: UsePeerRoomOptions) {
  const [status, setStatus] = useState<PeerRoomStatus>('initializing');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [partner, setPartner] = useState<Participant | null>(null);
  const [movie, setMovie] = useState<MovieItem>(() => getMovieById(initialMovieId));
  const [playback, setPlayback] = useState<PlaybackState>(() => ({
    isPlaying: false,
    baseTime: 0,
    updatedAt: Date.now(),
    updatedBy: displayName,
    reason: 'manual',
    autoPaused: false,
  }));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [liveReactions, setLiveReactions] = useState<ReactionEvent[]>([]);
  const [recentReactions, setRecentReactions] = useState<ReactionEvent[]>([]);
  const [subtitles, setSubtitles] = useState<SharedSubtitleTrack | null>(null);
  const [hostClockOffsetMs, setHostClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState<number | null>(null);
  /** Bumped on explicit user seeks so MovieStage knows when to actually jump video.currentTime */
  const [seekSignal, setSeekSignal] = useState<{ positionSec: number; nonce: number } | null>(null);

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const chunkBuffersRef = useRef<Map<string, IncomingChunkBuffer>>(new Map());
  const seenActionsRef = useRef<Set<string>>(new Set());
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);

  // Refs holding latest state for PeerJS event listeners without tearing down connections
  const movieRef = useRef(movie);
  const playbackRef = useRef(playback);
  const messagesRef = useRef(messages);
  const subtitlesRef = useRef(subtitles);
  const partnerRef = useRef(partner);
  const localTimeRef = useRef(0);
  const localBufferingRef = useRef(false);
  const hostClockOffsetRef = useRef(0);
  movieRef.current = movie;
  playbackRef.current = playback;
  messagesRef.current = messages;
  subtitlesRef.current = subtitles;
  partnerRef.current = partner;
  hostClockOffsetRef.current = hostClockOffsetMs;

  const pushSystemMessage = useCallback((text: string, movieTimeSec?: number) => {
    const sysMsg: ChatMessage = {
      id: makeId('sys'),
      senderId: 'system',
      senderName: 'MovieParty',
      text,
      movieTimeSec: movieTimeSec ?? localTimeRef.current,
      createdAt: Date.now(),
      system: true,
    };
    setMessages((prev) => appendUniqueById(prev, sysMsg));
    return sysMsg;
  }, []);

  const recordAction = useCallback((actionId: string): boolean => {
    if (seenActionsRef.current.has(actionId)) return true;
    seenActionsRef.current.add(actionId);
    if (seenActionsRef.current.size > 300) {
      const oldest = seenActionsRef.current.values().next().value;
      if (oldest) seenActionsRef.current.delete(oldest);
    }
    return false;
  }, []);

  const sendPacket = useCallback((packet: PeerPacket): boolean => {
    const conn = connRef.current;
    if (conn && conn.open) {
      conn.send(packet);
      return true;
    }
    return false;
  }, []);

  const sendSubtitleChunks = useCallback(
    (track: SharedSubtitleTrack) => {
      const conn = connRef.current;
      if (!conn || !conn.open) return;
      const serialized = JSON.stringify(track.cues);
      const chunks = chunkString(serialized);
      for (let i = 0; i < chunks.length; i += 1) {
        conn.send({
          type: 'subtitle:chunk',
          transferId: track.id,
          fileName: track.fileName,
          format: track.format,
          offsetSec: track.offsetSec,
          sharedBy: track.sharedBy,
          index: i,
          total: chunks.length,
          data: chunks[i],
        } satisfies PeerPacket);
      }
    },
    []
  );

  // Host evaluates wait-together rule whenever either viewer sends a heartbeat
  const evaluateHostWaitTogether = useCallback(
    (nextPartner: Participant | null) => {
      if (role !== 'host') return;
      const decision = evaluateWaitTogether({
        playback: playbackRef.current,
        localTimeSec: localTimeRef.current,
        localBuffering: localBufferingRef.current,
        localName: displayName,
        partnerTimeSec: nextPartner ? nextPartner.currentTimeSec : null,
        partnerBuffering: nextPartner ? nextPartner.buffering : false,
        partnerName: nextPartner ? nextPartner.name : null,
        partnerConnected: Boolean(nextPartner && connRef.current?.open),
      });

      if (decision.action === 'pause_wait') {
        const nextPb: PlaybackState = {
          isPlaying: false,
          baseTime: decision.pauseAtSec,
          updatedAt: Date.now(),
          updatedBy: 'MovieParty',
          reason: 'buffering',
          autoPaused: true,
          waitingForName: decision.waitingForName,
        };
        setPlayback(nextPb);
        playbackRef.current = nextPb;
        const actionId = makeId('wait');
        sendPacket({ type: 'playback:update', playback: nextPb, actionId, explicitSeek: false });
      } else if (decision.action === 'resume_together') {
        const nextPb: PlaybackState = {
          isPlaying: true,
          baseTime: decision.resumeAtSec,
          updatedAt: Date.now(),
          updatedBy: 'MovieParty',
          reason: 'catchup',
          autoPaused: false,
          waitingForName: undefined,
        };
        setPlayback(nextPb);
        playbackRef.current = nextPb;
        const actionId = makeId('res');
        sendPacket({ type: 'playback:update', playback: nextPb, actionId, explicitSeek: false });
      }
    },
    [role, displayName, sendPacket]
  );

  const handlePacket = useCallback(
    (raw: unknown) => {
      if (!raw || typeof raw !== 'object') return;
      const pkt = raw as PeerPacket;

      if (pkt.type === 'ping') {
        sendPacket({ type: 'pong', sentAt: pkt.sentAt, responderTime: Date.now() });
        return;
      }

      if (pkt.type === 'pong') {
        const now = Date.now();
        const rtt = Math.max(0, now - pkt.sentAt);
        setRttMs(rtt);
        if (role === 'guest') {
          setHostClockOffsetMs(pkt.responderTime + rtt / 2 - now);
        }
        return;
      }

      if (pkt.type === 'hello') {
        setPartner(pkt.participant);
        partnerRef.current = pkt.participant;
        setStatus('connected');
        pushSystemMessage(`${pkt.participant.name} joined the room.`);

        if (role === 'host') {
          const hostProfile: Participant = {
            id: clientId,
            name: displayName,
            role: 'host',
            joinedAt: Date.now(),
            buffering: localBufferingRef.current,
            currentTimeSec: localTimeRef.current,
          };
          sendPacket({
            type: 'room:snapshot',
            host: hostProfile,
            movie: movieRef.current,
            playback: playbackRef.current,
            messages: messagesRef.current.slice(-100),
            subtitles: subtitlesRef.current,
            hostTime: Date.now(),
          });
          if (subtitlesRef.current) {
            sendSubtitleChunks(subtitlesRef.current);
          }
        }
        return;
      }

      if (pkt.type === 'room:snapshot') {
        const now = Date.now();
        setHostClockOffsetMs(pkt.hostTime - now);
        setPartner(pkt.host);
        partnerRef.current = pkt.host;
        setMovie(pkt.movie);
        setPlayback(pkt.playback);
        setMessages((prev) => {
          let merged = prev;
          for (const m of pkt.messages) {
            merged = appendUniqueById(merged, m);
          }
          return merged;
        });
        if (pkt.subtitles) {
          setSubtitles(pkt.subtitles);
        }
        setSeekSignal({
          positionSec: computeAuthoritativeTime(pkt.playback, pkt.hostTime, pkt.movie.durationSec || undefined),
          nonce: Date.now(),
        });
        setStatus('connected');
        return;
      }

      if (pkt.type === 'playback:update') {
        if (recordAction(pkt.actionId)) return;
        setPlayback(pkt.playback);
        playbackRef.current = pkt.playback;
        if (pkt.explicitSeek) {
          setSeekSignal({ positionSec: pkt.playback.baseTime, nonce: Date.now() });
        }
        return;
      }

      if (pkt.type === 'playback:heartbeat') {
        setPartner((prev) => {
          if (!prev) return prev;
          const updated: Participant = {
            ...prev,
            currentTimeSec: pkt.timeSec,
            buffering: pkt.buffering,
          };
          partnerRef.current = updated;
          if (role === 'host') {
            evaluateHostWaitTogether(updated);
          }
          return updated;
        });
        return;
      }

      if (pkt.type === 'movie:setup') {
        if (recordAction(pkt.actionId)) return;
        setMovie(pkt.movie);
        movieRef.current = pkt.movie;
        const resetPb: PlaybackState = {
          isPlaying: false,
          baseTime: 0,
          updatedAt: Date.now() + hostClockOffsetRef.current,
          updatedBy: pkt.senderName,
          reason: 'movie_change',
          autoPaused: false,
        };
        setPlayback(resetPb);
        playbackRef.current = resetPb;
        setSeekSignal({ positionSec: 0, nonce: Date.now() });
        pushSystemMessage(`${pkt.senderName} queued “${pkt.movie.title}”.`, 0);
        return;
      }

      if (pkt.type === 'movie:torrent-file') {
        setMovie((prev) =>
          prev.sourceType === 'torrent' ? { ...prev, torrentFileIndex: pkt.fileIndex } : prev
        );
        pushSystemMessage(`${pkt.senderName} picked “${pkt.fileName}” from the torrent.`);
        return;
      }

      if (pkt.type === 'subtitle:chunk') {
        let buffer = chunkBuffersRef.current.get(pkt.transferId);
        if (!buffer) {
          buffer = {
            fileName: pkt.fileName,
            format: pkt.format,
            offsetSec: pkt.offsetSec,
            sharedBy: pkt.sharedBy,
            total: pkt.total,
            parts: new Map(),
          };
          chunkBuffersRef.current.set(pkt.transferId, buffer);
        }
        buffer.parts.set(pkt.index, pkt.data);
        if (buffer.parts.size === buffer.total) {
          let assembled = '';
          for (let i = 0; i < buffer.total; i += 1) {
            assembled += buffer.parts.get(i) ?? '';
          }
          chunkBuffersRef.current.delete(pkt.transferId);
          try {
            const parsedCues = JSON.parse(assembled) as SharedSubtitleTrack['cues'];
            if (Array.isArray(parsedCues)) {
              const track: SharedSubtitleTrack = {
                id: pkt.transferId,
                fileName: buffer.fileName,
                format: buffer.format,
                cues: parsedCues,
                offsetSec: clampSubtitleOffset(buffer.offsetSec),
                sharedBy: buffer.sharedBy,
                sharedAt: Date.now(),
              };
              setSubtitles(track);
              subtitlesRef.current = track;
              pushSystemMessage(`${buffer.sharedBy} shared subtitles: ${buffer.fileName}.`);
            }
          } catch {
            pushSystemMessage('Received a subtitle file that could not be read.');
          }
        }
        return;
      }

      if (pkt.type === 'subtitle:offset') {
        const clamped = clampSubtitleOffset(pkt.offsetSec);
        setSubtitles((prev) => (prev ? { ...prev, offsetSec: clamped } : prev));
        return;
      }

      if (pkt.type === 'subtitle:clear') {
        setSubtitles(null);
        subtitlesRef.current = null;
        pushSystemMessage(`${pkt.senderName} turned off shared subtitles.`);
        return;
      }

      if (pkt.type === 'chat:message') {
        setMessages((prev) => appendUniqueById(prev, pkt.message));
        return;
      }

      if (pkt.type === 'reaction:event') {
        setRecentReactions((prev) => appendUniqueById(prev, pkt.reaction, 40));
        setLiveReactions((prev) => appendUniqueById(prev, pkt.reaction, 16));
        window.setTimeout(() => {
          setLiveReactions((prev) => prev.filter((r) => r.id !== pkt.reaction.id));
        }, 2600);
      }
    },
    [
      clientId,
      displayName,
      role,
      recordAction,
      sendPacket,
      sendSubtitleChunks,
      pushSystemMessage,
      evaluateHostWaitTogether,
    ]
  );

  const attachConnection = useCallback(
    (conn: DataConnection) => {
      if (connRef.current && connRef.current !== conn) {
        connRef.current.close();
      }
      connRef.current = conn;

      conn.on('open', () => {
        if (unmountedRef.current) {
          conn.close();
          return;
        }
        setErrorMessage(null);
        setStatus('connected');
        conn.send({
          type: 'hello',
          participant: {
            id: clientId,
            name: displayName,
            role,
            joinedAt: Date.now(),
            buffering: localBufferingRef.current,
            currentTimeSec: localTimeRef.current,
          },
        } satisfies PeerPacket);
        conn.send({ type: 'ping', sentAt: Date.now() } satisfies PeerPacket);

        if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = window.setInterval(() => {
          if (conn.open) {
            conn.send({ type: 'ping', sentAt: Date.now() } satisfies PeerPacket);
          }
        }, 10_000);
      });

      conn.on('data', handlePacket);

      conn.on('close', () => {
        if (pingTimerRef.current) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        if (unmountedRef.current) return;
        const leftName = partnerRef.current?.name;
        setPartner(null);
        partnerRef.current = null;
        if (leftName) {
          pushSystemMessage(`${leftName} disconnected.`);
        }
        setStatus(role === 'host' ? 'waiting' : 'reconnecting');
      });

      conn.on('error', () => {
        if (!unmountedRef.current) {
          setStatus(role === 'host' ? 'waiting' : 'reconnecting');
        }
      });
    },
    [clientId, displayName, role, handlePacket, pushSystemMessage]
  );

  const connectToHost = useCallback(
    (peer: Peer) => {
      if (unmountedRef.current || role !== 'guest') return;
      setStatus('connecting');
      const conn = peer.connect(getHostPeerId(roomCode), { reliable: true });
      attachConnection(conn);
    },
    [role, roomCode, attachConnection]
  );

  // Initialize PeerJS instance
  useEffect(() => {
    unmountedRef.current = false;
    setStatus('initializing');
    setErrorMessage(null);

    const peerId = role === 'host' ? getHostPeerId(roomCode) : undefined;
    const peer = new Peer(peerId ?? '', {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    peerRef.current = peer;

    peer.on('open', () => {
      if (unmountedRef.current) return;
      if (role === 'host') {
        setStatus('waiting');
      } else {
        connectToHost(peer);
      }
    });

    peer.on('connection', (conn) => {
      if (role !== 'host') {
        conn.close();
        return;
      }
      // Strictly two seats: replace stale connection or reject third peer cleanly
      if (connRef.current && connRef.current.open && connRef.current.peer !== conn.peer) {
        conn.close();
        return;
      }
      attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (unmountedRef.current) return;
      if (err.type === 'unavailable-id' && role === 'host') {
        setErrorMessage('That room code is already active. Open it as a guest or create a new room.');
        setStatus('error');
        return;
      }
      if (err.type === 'peer-unavailable' && role === 'guest') {
        setErrorMessage('Host is not in this room yet. Ask your partner to open the room link first.');
        setStatus('reconnecting');
        if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = window.setTimeout(() => connectToHost(peer), 3500);
        return;
      }
      setErrorMessage('Peer connection hiccup — trying again…');
    });

    peer.on('disconnected', () => {
      if (unmountedRef.current) return;
      setStatus('reconnecting');
      peer.reconnect();
    });

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
      connRef.current?.close();
      connRef.current = null;
      peer.destroy();
      peerRef.current = null;
    };
  }, [roomCode, role, attachConnection, connectToHost]);

  // Send periodic playback heartbeats (time + buffering) for wait-together sync
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (connRef.current?.open) {
        sendPacket({
          type: 'playback:heartbeat',
          timeSec: localTimeRef.current,
          buffering: localBufferingRef.current,
          sentAt: Date.now(),
        });
      }
      if (role === 'host') {
        evaluateHostWaitTogether(partnerRef.current);
      }
    }, 900);
    return () => window.clearInterval(timer);
  }, [role, sendPacket, evaluateHostWaitTogether]);

  const reportLocalPlayback = useCallback(
    (timeSec: number, buffering: boolean) => {
      localTimeRef.current = timeSec;
      const changedBuffering = buffering !== localBufferingRef.current;
      localBufferingRef.current = buffering;
      if (changedBuffering) {
        sendPacket({
          type: 'playback:heartbeat',
          timeSec,
          buffering,
          sentAt: Date.now(),
        });
        if (role === 'host') {
          evaluateHostWaitTogether(partnerRef.current);
        }
      }
    },
    [role, sendPacket, evaluateHostWaitTogether]
  );

  const setPlaybackState = useCallback(
    (isPlaying: boolean, positionSec: number, explicitSeek = false) => {
      const actionId = makeId('pb');
      const nextPb: PlaybackState = {
        isPlaying,
        baseTime: Math.max(0, positionSec),
        updatedAt: Date.now() + hostClockOffsetRef.current,
        updatedBy: displayName,
        reason: 'manual',
        autoPaused: false,
        waitingForName: undefined,
      };
      setPlayback(nextPb);
      playbackRef.current = nextPb;
      if (explicitSeek) {
        setSeekSignal({ positionSec: nextPb.baseTime, nonce: Date.now() });
      }
      sendPacket({ type: 'playback:update', playback: nextPb, actionId, explicitSeek });
    },
    [displayName, sendPacket]
  );

  const seekTo = useCallback(
    (positionSec: number) => {
      const actionId = makeId('sk');
      const nextPb: PlaybackState = {
        ...playbackRef.current,
        baseTime: Math.max(0, positionSec),
        updatedAt: Date.now() + hostClockOffsetRef.current,
        updatedBy: displayName,
        reason: 'manual',
        autoPaused: false,
        waitingForName: undefined,
      };
      setPlayback(nextPb);
      playbackRef.current = nextPb;
      setSeekSignal({ positionSec: nextPb.baseTime, nonce: Date.now() });
      sendPacket({ type: 'playback:update', playback: nextPb, actionId, explicitSeek: true });
    },
    [displayName, sendPacket]
  );

  const setupMovie = useCallback(
    (nextMovie: MovieItem) => {
      const actionId = makeId('mv');
      setMovie(nextMovie);
      movieRef.current = nextMovie;
      const resetPb: PlaybackState = {
        isPlaying: false,
        baseTime: 0,
        updatedAt: Date.now() + hostClockOffsetRef.current,
        updatedBy: displayName,
        reason: 'movie_change',
        autoPaused: false,
      };
      setPlayback(resetPb);
      playbackRef.current = resetPb;
      setSeekSignal({ positionSec: 0, nonce: Date.now() });
      pushSystemMessage(`You queued “${nextMovie.title}”.`, 0);
      sendPacket({ type: 'movie:setup', movie: nextMovie, actionId, senderName: displayName });
    },
    [displayName, pushSystemMessage, sendPacket]
  );

  const selectTorrentFile = useCallback(
    (fileIndex: number, fileName: string) => {
      setMovie((prev) => (prev.sourceType === 'torrent' ? { ...prev, torrentFileIndex: fileIndex } : prev));
      pushSystemMessage(`Selected torrent video: ${fileName}.`);
      sendPacket({ type: 'movie:torrent-file', fileIndex, fileName, senderName: displayName });
    },
    [displayName, pushSystemMessage, sendPacket]
  );

  const shareSubtitleFile = useCallback(
    (fileName: string, rawText: string, format: 'srt' | 'vtt'): { ok: true; count: number } | { ok: false; error: string } => {
      const cues = parseSubtitleText(rawText, format);
      if (cues.length === 0) {
        return { ok: false, error: 'No readable subtitle lines found in that file.' };
      }
      const track: SharedSubtitleTrack = {
        id: makeId('sub'),
        fileName,
        format,
        cues,
        offsetSec: subtitlesRef.current?.offsetSec ?? 0,
        sharedBy: displayName,
        sharedAt: Date.now(),
      };
      setSubtitles(track);
      subtitlesRef.current = track;
      sendSubtitleChunks(track);
      pushSystemMessage(
        partnerRef.current
          ? `Shared subtitles with ${partnerRef.current.name}: ${fileName} (${cues.length} lines).`
          : `Loaded subtitles: ${fileName} (${cues.length} lines). Will share when your partner joins.`
      );
      return { ok: true, count: cues.length };
    },
    [displayName, pushSystemMessage, sendSubtitleChunks]
  );

  const updateSubtitleOffset = useCallback(
    (nextOffset: number) => {
      const clamped = clampSubtitleOffset(nextOffset);
      setSubtitles((prev) => (prev ? { ...prev, offsetSec: clamped } : prev));
      sendPacket({ type: 'subtitle:offset', offsetSec: clamped, senderName: displayName });
    },
    [displayName, sendPacket]
  );

  const clearSubtitles = useCallback(() => {
    setSubtitles(null);
    subtitlesRef.current = null;
    sendPacket({ type: 'subtitle:clear', senderName: displayName });
    pushSystemMessage('Turned off shared subtitles.');
  }, [displayName, sendPacket, pushSystemMessage]);

  const sendChatMessage = useCallback(
    (text: string, movieTimeSec: number) => {
      const clean = text.trim();
      if (!clean) return;
      const message: ChatMessage = {
        id: makeId('msg'),
        senderId: clientId,
        senderName: displayName,
        text: clean,
        movieTimeSec,
        createdAt: Date.now(),
      };
      setMessages((prev) => appendUniqueById(prev, message));
      sendPacket({ type: 'chat:message', message });
    },
    [clientId, displayName, sendPacket]
  );

  const sendReaction = useCallback(
    (kind: ReactionKind, movieTimeSec: number) => {
      const reaction: ReactionEvent = {
        id: makeId('rx'),
        senderId: clientId,
        senderName: displayName,
        kind,
        movieTimeSec,
        createdAt: Date.now(),
      };
      setRecentReactions((prev) => appendUniqueById(prev, reaction, 40));
      setLiveReactions((prev) => appendUniqueById(prev, reaction, 16));
      window.setTimeout(() => {
        setLiveReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, 2600);
      sendPacket({ type: 'reaction:event', reaction });
    },
    [clientId, displayName, sendPacket]
  );

  const retryConnect = useCallback(() => {
    if (role === 'guest' && peerRef.current && !peerRef.current.destroyed) {
      connectToHost(peerRef.current);
    }
  }, [role, connectToHost]);

  const requestPing = useCallback(() => {
    sendPacket({ type: 'ping', sentAt: Date.now() });
  }, [sendPacket]);

  return {
    status,
    errorMessage,
    partner,
    movie,
    playback,
    messages,
    liveReactions,
    recentReactions,
    subtitles,
    hostClockOffsetMs,
    rttMs,
    seekSignal,
    reportLocalPlayback,
    setPlaybackState,
    seekTo,
    setupMovie,
    selectTorrentFile,
    shareSubtitleFile,
    updateSubtitleOffset,
    clearSubtitles,
    sendChatMessage,
    sendReaction,
    retryConnect,
    requestPing,
  };
}
