import { useEffect, useRef, useState } from 'react';

export interface TorrentFileSummary {
  index: number;
  name: string;
  length: number;
}

export interface TorrentStats {
  state: 'idle' | 'loading-engine' | 'connecting' | 'streaming' | 'error';
  name: string | null;
  progress: number;
  downloadSpeed: number;
  numPeers: number;
  files: TorrentFileSummary[];
  activeFileIndex: number | null;
  error: string | null;
}

interface WebTorrentFileLike {
  name: string;
  length: number;
  getBlobURL: (cb: (err: Error | null, url?: string) => void) => void;
  renderTo?: (el: HTMLVideoElement, opts?: Record<string, unknown>, cb?: (err: Error | null) => void) => void;
  streamTo?: (el: HTMLVideoElement) => void;
}

interface WebTorrentTorrentLike {
  name: string;
  progress: number;
  downloadSpeed: number;
  numPeers: number;
  files: WebTorrentFileLike[];
  on: (event: string, cb: (...args: unknown[]) => void) => void;
  destroy: (opts?: Record<string, unknown>) => void;
}

interface WebTorrentClientLike {
  add: (magnet: string, cb: (torrent: WebTorrentTorrentLike) => void) => WebTorrentTorrentLike;
  on: (event: string, cb: (err: Error) => void) => void;
  destroy: () => void;
}

const WEBTORRENT_CDN = 'https://cdn.jsdelivr.net/npm/webtorrent@2/dist/webtorrent.min.js';
const VIDEO_EXT_RE = /\.(mp4|webm|m4v|mov|mkv|ogv|ogg)$/i;

function loadWebTorrentScript(): Promise<new () => WebTorrentClientLike> {
  const win = window as unknown as { WebTorrent?: new () => WebTorrentClientLike };
  if (win.WebTorrent) return Promise.resolve(win.WebTorrent);

  return new Promise((resolve, reject) => {
    const existing = document.getElementById('webtorrent-browser-sdk') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => {
        if (win.WebTorrent) resolve(win.WebTorrent);
        else reject(new Error('WebTorrent failed to initialize.'));
      });
      existing.addEventListener('error', () => reject(new Error('Could not load WebTorrent engine.')));
      return;
    }

    const script = document.createElement('script');
    script.id = 'webtorrent-browser-sdk';
    script.src = WEBTORRENT_CDN;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => {
      if (win.WebTorrent) resolve(win.WebTorrent);
      else reject(new Error('WebTorrent script loaded without global constructor.'));
    };
    script.onerror = () =>
      reject(new Error('Could not reach the WebTorrent CDN. Check your connection or try a direct MP4 link.'));
    document.body.appendChild(script);
  });
}

export function useWebTorrent(
  magnetUri: string | null,
  videoElRef: React.RefObject<HTMLVideoElement | null>,
  preferredFileIndex?: number
): TorrentStats {
  const [stats, setStats] = useState<TorrentStats>({
    state: 'idle',
    name: null,
    progress: 0,
    downloadSpeed: 0,
    numPeers: 0,
    files: [],
    activeFileIndex: null,
    error: null,
  });

  const clientRef = useRef<WebTorrentClientLike | null>(null);
  const torrentRef = useRef<WebTorrentTorrentLike | null>(null);
  const activeBlobRef = useRef<string | null>(null);

  useEffect(() => {
    if (!magnetUri) {
      if (activeBlobRef.current) {
        URL.revokeObjectURL(activeBlobRef.current);
        activeBlobRef.current = null;
      }
      if (clientRef.current) {
        clientRef.current.destroy();
        clientRef.current = null;
      }
      torrentRef.current = null;
      setStats({
        state: 'idle',
        name: null,
        progress: 0,
        downloadSpeed: 0,
        numPeers: 0,
        files: [],
        activeFileIndex: null,
        error: null,
      });
      return;
    }

    let cancelled = false;
    let pollTimer: number | null = null;

    setStats({
      state: 'loading-engine',
      name: null,
      progress: 0,
      downloadSpeed: 0,
      numPeers: 0,
      files: [],
      activeFileIndex: null,
      error: null,
    });

    (async () => {
      try {
        const WebTorrentCtor = await loadWebTorrentScript();
        if (cancelled) return;

        const client = new WebTorrentCtor();
        clientRef.current = client;

        client.on('error', (err) => {
          if (!cancelled) {
            setStats((prev) => ({
              ...prev,
              state: 'error',
              error: err.message || 'Torrent playback error.',
            }));
          }
        });

        setStats((prev) => ({ ...prev, state: 'connecting' }));

        const torrent = client.add(magnetUri, (readyTorrent) => {
          if (cancelled) return;
          torrentRef.current = readyTorrent;

          const videoFiles: TorrentFileSummary[] = readyTorrent.files
            .map((file, index) => ({ index, name: file.name, length: file.length }))
            .filter((item) => VIDEO_EXT_RE.test(item.name));

          const chosen =
            (preferredFileIndex !== undefined &&
              readyTorrent.files[preferredFileIndex] && { index: preferredFileIndex, name: readyTorrent.files[preferredFileIndex].name, length: readyTorrent.files[preferredFileIndex].length }) ||
            videoFiles.sort((a, b) => b.length - a.length)[0] ||
            (readyTorrent.files[0] ? { index: 0, name: readyTorrent.files[0].name, length: readyTorrent.files[0].length } : null);

          if (!chosen) {
            setStats((prev) => ({
              ...prev,
              state: 'error',
              error: 'This magnet link did not contain any playable video files.',
            }));
            return;
          }

          const targetFile = readyTorrent.files[chosen.index];
          const videoEl = videoElRef.current;

          if (videoEl && typeof targetFile.renderTo === 'function') {
            targetFile.renderTo(videoEl, { autoplay: false }, () => {});
          } else if (videoEl && typeof targetFile.streamTo === 'function') {
            targetFile.streamTo(videoEl);
          } else if (videoEl) {
            targetFile.getBlobURL((err, url) => {
              if (cancelled || err || !url) return;
              if (activeBlobRef.current) URL.revokeObjectURL(activeBlobRef.current);
              activeBlobRef.current = url;
              videoEl.src = url;
            });
          }

          setStats({
            state: 'streaming',
            name: readyTorrent.name || chosen.name,
            progress: readyTorrent.progress,
            downloadSpeed: readyTorrent.downloadSpeed,
            numPeers: readyTorrent.numPeers,
            files: videoFiles.length > 0 ? videoFiles : [{ index: 0, name: chosen.name, length: chosen.length }],
            activeFileIndex: chosen.index,
            error: null,
          });
        });

        pollTimer = window.setInterval(() => {
          const active = torrentRef.current ?? torrent;
          if (!active || cancelled) return;
          setStats((prev) => ({
            ...prev,
            progress: active.progress ?? prev.progress,
            downloadSpeed: active.downloadSpeed ?? prev.downloadSpeed,
            numPeers: active.numPeers ?? prev.numPeers,
          }));
        }, 1200);
      } catch (err) {
        if (!cancelled) {
          setStats((prev) => ({
            ...prev,
            state: 'error',
            error: err instanceof Error ? err.message : 'Unable to start WebTorrent.',
          }));
        }
      }
    })();

    return () => {
      cancelled = true;
      if (pollTimer) window.clearInterval(pollTimer);
      if (activeBlobRef.current) {
        URL.revokeObjectURL(activeBlobRef.current);
        activeBlobRef.current = null;
      }
      if (clientRef.current) {
        clientRef.current.destroy();
        clientRef.current = null;
      }
      torrentRef.current = null;
    };
  }, [magnetUri, videoElRef, preferredFileIndex]);

  return stats;
}
