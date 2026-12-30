import React, { useEffect, useState } from 'react';
import { FileVideo, Link2, Magnet, Play, X } from 'lucide-react';
import { CURATED_MOVIES } from '../data/catalog';
import type { MovieItem } from '../types/theater';
import { formatTimecode, parseMagnetLink, parseMovieInput } from '../utils/sync';

interface MoviePickerDrawerProps {
  currentMovieId: string;
  onClose: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onPickLocalFile: (file: File) => void;
}

export function MoviePickerDrawer({
  currentMovieId,
  onClose,
  onSelectMovie,
  onPickLocalFile,
}: MoviePickerDrawerProps) {
  const [tab, setTab] = useState<'picks' | 'link' | 'magnet' | 'local'>('picks');
  const [urlInput, setUrlInput] = useState('');
  const [magnetInput, setMagnetInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseMovieInput(urlInput);
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }
    setFormError(null);
    const customMovie: MovieItem = {
      id: `${parsed.sourceType}-${Date.now()}`,
      title: titleInput.trim() || parsed.suggestedTitle,
      director:
        parsed.sourceType === 'youtube'
          ? 'YouTube stream'
          : parsed.sourceType === 'torrent'
            ? 'WebTorrent magnet'
            : 'Direct video stream',
      year: new Date().getFullYear(),
      durationSec: 0,
      genre: parsed.sourceType === 'youtube' ? 'Web Video' : parsed.sourceType === 'torrent' ? 'Torrent' : 'Custom Stream',
      mood: 'Shared link',
      synopsis: 'Automatically shared and set up on both screens.',
      poster: CURATED_MOVIES[1].poster,
      sourceType: parsed.sourceType,
      sourceUrl: parsed.sourceUrl,
      ambientColor: '#c97e38',
    };
    onSelectMovie(customMovie);
    onClose();
  };

  const handleMagnetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseMagnetLink(magnetInput);
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }
    setFormError(null);
    const torrentMovie: MovieItem = {
      id: `torrent-${Date.now()}`,
      title: titleInput.trim() || parsed.suggestedTitle,
      director: 'WebTorrent stream',
      year: new Date().getFullYear(),
      durationSec: 0,
      genre: 'Torrent',
      mood: 'Shared magnet link',
      synopsis: 'Streaming directly inside both browsers via WebTorrent.',
      poster: CURATED_MOVIES[2].poster,
      sourceType: 'torrent',
      sourceUrl: parsed.sourceUrl,
      ambientColor: '#567896',
    };
    onSelectMovie(torrentMovie);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="movie-picker-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#F5F1EB]/12 bg-[#141211]">
        <div className="flex items-center justify-between border-b border-[#F5F1EB]/10 px-5 py-4">
          <h2 id="movie-picker-title" className="font-serif text-xl text-[#F5F1EB]">
            Change Movie
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close movie picker"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="border-b border-[#F5F1EB]/8 px-5 py-3">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0C0B0B] p-1" role="tablist">
            {[
              { id: 'picks' as const, label: 'Curated' },
              { id: 'link' as const, label: 'URL' },
              { id: 'magnet' as const, label: 'Magnet' },
              { id: 'local' as const, label: 'Local' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setFormError(null);
                }}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-[#211E1C] text-[#F5F1EB]'
                    : 'text-[#A39D95] hover:text-[#F5F1EB]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="theater-scroll flex-1 overflow-y-auto p-5">
          {tab === 'picks' && (
            <div className="space-y-3">
              {CURATED_MOVIES.map((movie) => {
                const isActive = movie.id === currentMovieId;
                return (
                  <button
                    key={movie.id}
                    type="button"
                    onClick={() => {
                      onSelectMovie(movie);
                      onClose();
                    }}
                    className={`flex w-full items-center gap-3.5 rounded-xl border p-2.5 text-left transition-colors ${
                      isActive
                        ? 'border-[#E5A93C] bg-[#E5A93C]/10'
                        : 'border-[#F5F1EB]/10 bg-[#191615] hover:border-[#F5F1EB]/25'
                    }`}
                  >
                    <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-[#0C0B0B]">
                      <img
                        src={movie.poster}
                        alt={movie.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                      {isActive && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-[#E5A93C]">
                          <Play className="h-4 w-4 fill-current" />
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-serif text-base text-[#F5F1EB]">{movie.title}</p>
                      <p className="mt-0.5 text-xs text-[#A39D95] tabular-nums">
                        {movie.genre} · {movie.year} · {formatTimecode(movie.durationSec)}
                      </p>
                      <p className="mt-1 truncate text-xs text-[#A39D95]/80">
                        {isActive ? 'Now queued' : movie.mood}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'link' && (
            <form onSubmit={handleLinkSubmit} className="space-y-4" noValidate>
              <div className="flex items-start gap-3 rounded-xl border border-[#F5F1EB]/10 bg-[#191615] p-3.5 text-xs leading-relaxed text-[#A39D95]">
                <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E5A93C]" />
                <span>
                  Paste a direct <span className="text-[#F5F1EB]">.mp4 / .webm</span> URL or a{' '}
                  <span className="text-[#F5F1EB]">YouTube link</span>. It sets up automatically on your partner's screen.
                </span>
              </div>

              <div>
                <label htmlFor="custom-movie-url" className="block text-sm font-medium text-[#F5F1EB]">
                  Video URL
                </label>
                <input
                  id="custom-movie-url"
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="https://example.com/movie.mp4 or YouTube URL"
                  className="mt-1.5 w-full rounded-lg border border-[#F5F1EB]/15 bg-[#0C0B0B] px-3.5 py-2.5 text-sm text-[#F5F1EB] placeholder-[#A39D95]/55 focus:border-[#E5A93C] focus:outline-none"
                />
                {formError && (
                  <p role="alert" className="mt-1.5 text-xs text-[#F28482]">
                    {formError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="custom-movie-title" className="block text-sm font-medium text-[#F5F1EB]">
                  Title <span className="font-normal text-[#A39D95]">(optional)</span>
                </label>
                <input
                  id="custom-movie-title"
                  type="text"
                  maxLength={80}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Movie night feature"
                  className="mt-1.5 w-full rounded-lg border border-[#F5F1EB]/15 bg-[#0C0B0B] px-3.5 py-2.5 text-sm text-[#F5F1EB] placeholder-[#A39D95]/55 focus:border-[#E5A93C] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955]"
              >
                Set Up for Both of Us
              </button>
            </form>
          )}

          {tab === 'magnet' && (
            <form onSubmit={handleMagnetSubmit} className="space-y-4" noValidate>
              <div className="flex items-start gap-3 rounded-xl border border-[#F5F1EB]/10 bg-[#191615] p-3.5 text-xs leading-relaxed text-[#A39D95]">
                <Magnet className="mt-0.5 h-4 w-4 shrink-0 text-[#E5A93C]" />
                <span>
                  Paste a <span className="text-[#F5F1EB]">magnet:?</span> link to stream directly inside both browsers via WebTorrent. Browser torrents connect to WebRTC-compatible peers (classic desktop-only swarms may show 0 peers).
                </span>
              </div>

              <div>
                <label htmlFor="magnet-link-input" className="block text-sm font-medium text-[#F5F1EB]">
                  Magnet link
                </label>
                <textarea
                  id="magnet-link-input"
                  rows={3}
                  value={magnetInput}
                  onChange={(e) => {
                    setMagnetInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="magnet:?xt=urn:btih:..."
                  className="mt-1.5 w-full rounded-lg border border-[#F5F1EB]/15 bg-[#0C0B0B] px-3.5 py-2.5 font-mono text-xs text-[#F5F1EB] placeholder-[#A39D95]/55 focus:border-[#E5A93C] focus:outline-none"
                />
                {formError && (
                  <p role="alert" className="mt-1.5 text-xs text-[#F28482]">
                    {formError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="magnet-movie-title" className="block text-sm font-medium text-[#F5F1EB]">
                  Display title <span className="font-normal text-[#A39D95]">(optional)</span>
                </label>
                <input
                  id="magnet-movie-title"
                  type="text"
                  maxLength={80}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Defaults to magnet display name"
                  className="mt-1.5 w-full rounded-lg border border-[#F5F1EB]/15 bg-[#0C0B0B] px-3.5 py-2.5 text-sm text-[#F5F1EB] placeholder-[#A39D95]/55 focus:border-[#E5A93C] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955]"
              >
                Load Magnet for Both
              </button>
            </form>
          )}

          {tab === 'local' && (
            <div className="rounded-xl border border-[#F5F1EB]/10 bg-[#191615] p-5 text-center">
              <FileVideo className="mx-auto h-9 w-9 text-[#E5A93C]" />
              <h3 className="mt-3 font-serif text-lg text-[#F5F1EB]">
                Watch a movie from your computer
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#A39D95]">
                Your video file never uploads. Once you pick it here, your partner is prompted to select the matching file on their own laptop.
              </p>
              <label className="mt-5 inline-flex cursor-pointer items-center justify-center rounded-lg bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955]">
                Choose Video File
                <input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onPickLocalFile(file);
                      onClose();
                    }
                  }}
                />
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
