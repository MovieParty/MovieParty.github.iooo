import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { MovieItem } from '../types/theater';
import { formatTimecode, sanitizeDisplayName } from '../utils/sync';

interface RoomEntryModalProps {
  mode: 'create' | 'join';
  roomCode?: string;
  selectedMovie?: MovieItem;
  defaultName: string;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (name: string) => void;
}

export function RoomEntryModal({
  mode,
  roomCode,
  selectedMovie,
  defaultName,
  errorMessage,
  onClose,
  onConfirm,
}: RoomEntryModalProps) {
  const [name, setName] = useState(defaultName);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeDisplayName(name);
    if (!cleaned) {
      setValidationError('Enter the name your partner will see in chat.');
      return;
    }
    setValidationError(null);
    onConfirm(cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-2xl border border-[#F5F1EB]/12 bg-[#161413] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close room entry dialog"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="text-xs font-medium tracking-wide text-[#E5A93C]">
          {mode === 'create' ? 'New MovieParty Room' : `Room ${roomCode}`}
        </p>
        <h2
          id="entry-modal-title"
          className="mt-1.5 font-serif text-2xl font-normal tracking-tight text-[#F5F1EB]"
        >
          {mode === 'create' ? 'Host a screening' : 'Join your partner'}
        </h2>

        {selectedMovie && (
          <div className="mt-4 flex items-center gap-3.5 rounded-xl border border-[#F5F1EB]/8 bg-[#0E0D0C] p-2.5">
            <img
              src={selectedMovie.poster}
              alt={selectedMovie.title}
              referrerPolicy="no-referrer"
              className="h-14 w-24 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#F5F1EB]">{selectedMovie.title}</p>
              <p className="mt-0.5 text-xs text-[#A39D95] tabular-nums">
                {selectedMovie.genre} · {selectedMovie.year} · {formatTimecode(selectedMovie.durationSec)}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="partner-name-input" className="block text-sm font-medium text-[#F5F1EB]">
              Your name
            </label>
            <input
              ref={inputRef}
              id="partner-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (validationError) setValidationError(null);
              }}
              maxLength={28}
              placeholder="e.g. Maya or Sam"
              className="mt-1.5 w-full rounded-lg border border-[#F5F1EB]/15 bg-[#0E0D0C] px-3.5 py-2.5 text-sm text-[#F5F1EB] placeholder-[#A39D95]/60 transition-colors focus:border-[#E5A93C] focus:outline-none"
            />
            {(validationError || errorMessage) && (
              <p role="alert" className="mt-1.5 text-xs text-[#F28482]">
                {validationError || errorMessage}
              </p>
            )}
          </div>

          <p className="text-xs leading-relaxed text-[#A39D95]">
            Connects directly browser-to-browser via PeerJS for synced playback, automatic movie setup, shared subtitles, and text chat. No camera or mic needed.
          </p>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB] whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#E5A93C] px-5 py-2 text-sm font-semibold text-[#121110] transition-colors hover:bg-[#F0B955] whitespace-nowrap shrink-0"
            >
              {mode === 'create' ? 'Open Room' : 'Join Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
