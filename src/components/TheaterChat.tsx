import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Heart, Laugh, Popcorn, Send, Smile, Sparkles, UserPlus } from 'lucide-react';
import type { ChatMessage, Participant, ReactionKind } from '../types/theater';
import type { PeerRoomStatus } from '../hooks/usePeerRoom';
import { formatTimecode } from '../utils/sync';

interface TheaterChatProps {
  roomCode: string;
  status: PeerRoomStatus;
  errorMessage: string | null;
  partner: Participant | null;
  messages: ChatMessage[];
  localClientId: string;
  currentTimeSec: number;
  onSendMessage: (text: string) => void;
  onSendReaction: (kind: ReactionKind) => void;
  onJumpToTime: (seconds: number) => void;
  onRetryConnect: () => void;
}

const QUICK_REACTIONS: { kind: ReactionKind; label: string; glyph: React.ReactNode }[] = [
  { kind: 'heart', label: 'Send love reaction', glyph: <Heart className="h-4 w-4" /> },
  { kind: 'laugh', label: 'Send laugh reaction', glyph: <Laugh className="h-4 w-4" /> },
  { kind: 'gasp', label: 'Send wow reaction', glyph: <Sparkles className="h-4 w-4" /> },
  { kind: 'popcorn', label: 'Send popcorn reaction', glyph: <Popcorn className="h-4 w-4" /> },
  { kind: 'tear', label: 'Send moved reaction', glyph: <Smile className="h-4 w-4" /> },
];

export function TheaterChat({
  roomCode,
  status,
  errorMessage,
  partner,
  messages,
  localClientId,
  currentTimeSec,
  onSendMessage,
  onSendReaction,
  onJumpToTime,
  onRetryConnect,
}: TheaterChatProps) {
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleCopyInvite = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#/room/${roomCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // Clipboard may be blocked in restricted previews
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraft('');
  };

  const statusLabel = partner
    ? `Connected with ${partner.name}`
    : status === 'waiting' || status === 'initializing'
      ? 'Waiting for partner'
      : status === 'connecting'
        ? 'Connecting…'
        : status === 'reconnecting'
          ? 'Reconnecting…'
          : 'Offline';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Clean Dedicated Chat Header */}
      <div className="border-b border-[#F5F1EB]/10 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#F5F1EB]">Room Chat</h2>
          <span className="font-mono text-[11px] text-[#A39D95] tabular-nums">
            {formatTimecode(currentTimeSec)}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-[#A39D95]">{statusLabel}</p>

        {!partner && (
          <div className="mt-3 rounded-xl border border-dashed border-[#F5F1EB]/15 bg-[#100E0D] p-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F5F1EB]">
              <UserPlus className="h-3.5 w-3.5 text-[#E5A93C]" />
              <span>Invite your partner</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#A39D95]">
              {errorMessage || `Share room code ${roomCode} or the link below to connect directly.`}
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#E5A93C] px-3 py-1.5 text-xs font-semibold text-[#121110] transition-colors hover:bg-[#F0B955] whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Link Copied' : 'Copy Invite Link'}
              </button>
              {status === 'reconnecting' && (
                <button
                  type="button"
                  onClick={onRetryConnect}
                  className="rounded-lg border border-[#F5F1EB]/15 px-3 py-1.5 text-xs font-medium text-[#F5F1EB] hover:bg-[#F5F1EB]/8 whitespace-nowrap shrink-0"
                >
                  Retry
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Full-height Messages Feed */}
      <div className="theater-scroll flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-[160px]" aria-live="polite">
        {messages.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-xs leading-relaxed text-[#A39D95]">
              Chat live during the film. Every message stamps the movie moment so you can jump back together anytime.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.system) {
              return (
                <p key={msg.id} className="text-center text-[11px] leading-snug text-[#A39D95]/85">
                  {msg.text}
                </p>
              );
            }
            const mine = msg.senderId === localClientId;
            return (
              <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <div className="mb-1 flex items-center gap-2 text-[11px] text-[#A39D95]">
                  <span>{mine ? 'You' : msg.senderName}</span>
                  <button
                    type="button"
                    onClick={() => onJumpToTime(msg.movieTimeSec)}
                    title={`Jump movie to ${formatTimecode(msg.movieTimeSec)}`}
                    className="font-mono text-[#E5A93C] transition-colors hover:text-[#F0B955] tabular-nums"
                  >
                    @{formatTimecode(msg.movieTimeSec)}
                  </button>
                </div>
                <div
                  className={`max-w-[90%] break-words rounded-xl px-3 py-2 text-sm leading-snug ${
                    mine
                      ? 'bg-[#E5A93C] text-[#121110]'
                      : 'border border-[#F5F1EB]/10 bg-[#1B1817] text-[#F5F1EB]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Cohesive quick-reaction bar */}
      <div className="flex items-center justify-between gap-1 border-t border-[#F5F1EB]/8 px-3 py-2">
        {QUICK_REACTIONS.map((rx) => (
          <button
            key={rx.kind}
            type="button"
            onClick={() => onSendReaction(rx.kind)}
            aria-label={rx.label}
            title={rx.label}
            className="flex h-8 flex-1 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#E5A93C]"
          >
            {rx.glyph}
          </button>
        ))}
      </div>

      {/* Message composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[#F5F1EB]/8 p-3"
      >
        <label htmlFor="theater-chat-input" className="sr-only">
          Send a message to your partner
        </label>
        <input
          id="theater-chat-input"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          placeholder="Say something…"
          className="h-9 flex-1 rounded-lg border border-[#F5F1EB]/12 bg-[#0E0D0C] px-3 text-sm text-[#F5F1EB] placeholder-[#A39D95]/60 focus:border-[#E5A93C] focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Send message"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E5A93C] text-[#121110] transition-colors hover:bg-[#F0B955] disabled:opacity-40"
          disabled={!draft.trim()}
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
