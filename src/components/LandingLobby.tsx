import React, { useState } from 'react';
import { ArrowRight, Link2, MessageSquare, Play, Subtitles } from 'lucide-react';
import { CURATED_MOVIES, HERO_IMAGE_PATH } from '../data/catalog';
import type { MovieItem } from '../types/theater';
import { formatTimecode, isValidRoomCode, sanitizeRoomCode } from '../utils/sync';

interface LandingLobbyProps {
  onCreateRoom: (movie: MovieItem) => void;
  onJoinRoomCode: (code: string) => void;
}

export function LandingLobby({ onCreateRoom, onJoinRoomCode }: LandingLobbyProps) {
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeRoomCode(joinInput);
    if (!isValidRoomCode(cleaned)) {
      setJoinError('Enter the 6-character code your partner shared.');
      return;
    }
    setJoinError(null);
    onJoinRoomCode(cleaned);
  };

  return (
    <div className="min-h-screen bg-[#0C0B0B] text-[#F5F1EB]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#F5F1EB]/8 bg-[#0C0B0B]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <a
            href="#/"
            className="font-serif text-xl font-normal tracking-tight text-[#F5F1EB] whitespace-nowrap shrink-0"
          >
            MovieParty
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm text-[#A39D95] md:flex"
          >
            <a
              href="#tonights-picks"
              className="transition-colors hover:text-[#F5F1EB] whitespace-nowrap shrink-0"
            >
              Tonight's Picks
            </a>
            <a
              href="#how-it-works"
              className="transition-colors hover:text-[#F5F1EB] whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#join-room"
              className="transition-colors hover:text-[#F5F1EB] whitespace-nowrap shrink-0"
            >
              Join a Room
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onCreateRoom(CURATED_MOVIES[0])}
            className="rounded-lg bg-[#E5A93C] px-4 py-2 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955] whitespace-nowrap shrink-0"
          >
            Create a Room
          </button>
        </div>
      </header>

      <main id="top">
        {/* Balanced 2-Column Split Hero */}
        <section className="mx-auto max-w-6xl px-6 pb-16 pt-12 md:pb-24 md:pt-16">
          <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-5">
              <p className="text-sm font-medium text-[#E5A93C]">
                Peer-to-peer movie nights
              </p>
              <h1
                className="mt-3 font-serif font-normal leading-[1.08] tracking-tight text-[#F5F1EB]"
                style={{ fontSize: 'clamp(2.4rem, 4.2vw, 3.65rem)', textWrap: 'balance' }}
              >
                Watch movies together, without the jump.
              </h1>
              <p className="mt-5 max-w-md text-base leading-relaxed text-[#A39D95]">
                Connect directly browser-to-browser with no server in between. Load a custom link, magnet torrent, or local file. Both screens set up together, share subtitles automatically, and wait whenever someone buffers.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onCreateRoom(CURATED_MOVIES[0])}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#E5A93C] px-5 py-3 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955] whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Start a Movie Night
                </button>
                <a
                  href="#join-room"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#F5F1EB]/16 px-5 py-3 text-sm font-medium text-[#F5F1EB] transition-colors hover:border-[#F5F1EB]/30 hover:bg-[#F5F1EB]/5 whitespace-nowrap shrink-0"
                >
                  Join with Code
                </a>
              </div>

              <p className="mt-6 text-xs text-[#A39D95]">
                No server required · Shared subtitles · Wait-together sync · Text chat
              </p>
            </div>

            <div className="lg:col-span-7">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-[#F5F1EB]/10 bg-[#151312] sm:min-h-[360px]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE_PATH}
                    alt="Intimate dimly lit home screening room with two velvet armchairs facing a glowing movie screen"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#231C16] via-[#151312] to-[#0C0B0B] p-8 text-center">
                    <Play className="h-10 w-10 text-[#E5A93C]/80" />
                    <p className="mt-3 font-serif text-xl text-[#F5F1EB]">MovieParty Screening Room</p>
                  </div>
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0C0B0B]/70 via-transparent to-transparent"
                />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#F5F1EB]/75">Featured tonight</p>
                    <p className="font-serif text-lg text-[#F5F1EB]">Kyoto After Rain</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateRoom(CURATED_MOVIES[0])}
                    aria-label="Open a room with Kyoto After Rain"
                    className="rounded-lg border border-[#F5F1EB]/20 bg-[#0C0B0B]/80 px-3.5 py-2 text-xs font-medium text-[#F5F1EB] backdrop-blur-sm transition-colors hover:border-[#E5A93C] hover:bg-[#E5A93C] hover:text-[#121110] whitespace-nowrap shrink-0"
                  >
                    Watch this
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tonight's Picks */}
        <section id="tonights-picks" className="border-t border-[#F5F1EB]/8 py-16 md:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div>
              <h2 className="font-serif text-3xl font-normal tracking-tight text-[#F5F1EB]">
                Tonight's Picks
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#A39D95]">
                Start with one of our built-in atmospheric shorts, or swap to any direct video link, YouTube film, magnet torrent, or local movie file—your partner's room updates automatically.
              </p>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {CURATED_MOVIES.map((movie, idx) => (
                <article
                  key={movie.id}
                  className={`group flex flex-col overflow-hidden rounded-xl border border-[#F5F1EB]/10 bg-[#151312] transition-colors hover:border-[#F5F1EB]/24 ${
                    idx === 0 ? 'sm:col-span-2 lg:col-span-2' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onCreateRoom(movie)}
                    className={`relative block w-full overflow-hidden bg-[#0E0D0C] text-left ${
                      idx === 0 ? 'aspect-[16/9] lg:aspect-[21/10]' : 'aspect-[16/10]'
                    }`}
                    aria-label={`Create a screening room for ${movie.title}`}
                  >
                    <img
                      src={movie.poster}
                      alt={movie.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-t from-[#151312] via-[#151312]/15 to-transparent"
                    />
                    <span className="absolute bottom-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#F5F1EB]/20 bg-[#0C0B0B]/75 text-[#F5F1EB] backdrop-blur-sm transition-colors group-hover:border-[#E5A93C] group-hover:bg-[#E5A93C] group-hover:text-[#121110]">
                      <Play className="h-4 w-4 fill-current translate-x-[1px]" />
                    </span>
                  </button>

                  <div className="flex flex-1 flex-col p-5">
                    <p className="text-xs text-[#A39D95] tabular-nums">
                      {movie.genre} · {movie.year} · {formatTimecode(movie.durationSec)}
                    </p>
                    <h3 className="mt-1.5 font-serif text-xl font-normal text-[#F5F1EB]">
                      {movie.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#A39D95]">
                      {movie.synopsis}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-4 text-xs">
                      <span className="text-[#A39D95]">Dir. {movie.director}</span>
                      <button
                        type="button"
                        onClick={() => onCreateRoom(movie)}
                        className="inline-flex items-center gap-1 font-medium text-[#E5A93C] transition-colors hover:text-[#F0B955] whitespace-nowrap shrink-0"
                      >
                        Queue film
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-[#F5F1EB]/8 py-16 md:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="font-serif text-3xl font-normal tracking-tight text-[#F5F1EB]">
              Built to actually watch the movie together.
            </h2>

            <div className="mt-10 grid gap-10 md:grid-cols-3 md:gap-12">
              <div className="border-t border-[#F5F1EB]/12 pt-5">
                <div className="flex items-center gap-2.5 text-[#E5A93C]">
                  <Link2 className="h-4 w-4" />
                  <span className="font-mono text-xs tabular-nums">01</span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-[#F5F1EB]">
                  Direct peer-to-peer room
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A39D95]">
                  Share a link like <span className="font-mono text-xs text-[#F5F1EB]">#/room/K7M4PQ</span>. Browsers pair directly through PeerJS—set up a movie URL, magnet torrent, or local file once and both screens mirror it.
                </p>
              </div>

              <div className="border-t border-[#F5F1EB]/12 pt-5">
                <div className="flex items-center gap-2.5 text-[#E5A93C]">
                  <Subtitles className="h-4 w-4" />
                  <span className="font-mono text-xs tabular-nums">02</span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-[#F5F1EB]">
                  Auto-shared subtitles
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A39D95]">
                  Import any <span className="text-[#F5F1EB]">.srt</span> or <span className="text-[#F5F1EB]">.vtt</span> file and it sends straight to your partner. Timing offset syncs for both while text size, color, backdrop, and position stay personal.
                </p>
              </div>

              <div className="border-t border-[#F5F1EB]/12 pt-5">
                <div className="flex items-center gap-2.5 text-[#E5A93C]">
                  <MessageSquare className="h-4 w-4" />
                  <span className="font-mono text-xs tabular-nums">03</span>
                </div>
                <h3 className="mt-3 text-lg font-semibold text-[#F5F1EB]">
                  Wait-together sync & chat
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#A39D95]">
                  If one connection buffers or falls behind, both screens pause gently until everyone is ready—nobody gets skipped ahead. Keep talking in the full-height timestamped chat.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Join a Room Band */}
        <section id="join-room" className="border-t border-[#F5F1EB]/8 py-16 md:py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid items-center gap-8 rounded-2xl border border-[#F5F1EB]/10 bg-[#151312] p-8 md:grid-cols-12 md:p-10">
              <div className="md:col-span-7">
                <h2 className="font-serif text-2xl font-normal tracking-tight text-[#F5F1EB] sm:text-3xl">
                  Already have a room code?
                </h2>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#A39D95]">
                  Enter the six-character code your partner sent to connect straight to their screening room.
                </p>
              </div>

              <form
                onSubmit={handleJoinSubmit}
                className="flex flex-col gap-3 sm:flex-row md:col-span-5"
                noValidate
              >
                <div className="flex-1">
                  <label htmlFor="join-room-code" className="sr-only">
                    Room code
                  </label>
                  <input
                    id="join-room-code"
                    type="text"
                    value={joinInput}
                    onChange={(e) => {
                      setJoinInput(sanitizeRoomCode(e.target.value));
                      if (joinError) setJoinError(null);
                    }}
                    placeholder="e.g. K7M4PQ"
                    autoComplete="off"
                    className="w-full rounded-lg border border-[#F5F1EB]/15 bg-[#0C0B0B] px-4 py-2.5 font-mono text-sm uppercase tracking-widest text-[#F5F1EB] placeholder-[#A39D95]/55 focus:border-[#E5A93C] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-[#E5A93C] px-5 py-2.5 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955] whitespace-nowrap shrink-0"
                >
                  Join Room
                </button>
              </form>
              {joinError && (
                <p role="alert" className="-mt-4 text-xs text-[#F28482] md:col-span-5 md:col-start-8">
                  {joinError}
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#F5F1EB]/8 py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-[#A39D95]">
          <span className="font-serif text-sm text-[#F5F1EB]">MovieParty</span>
          <span>Peer-to-peer synced screenings for two. Hosted statically on GitHub Pages.</span>
        </div>
      </footer>
    </div>
  );
}
