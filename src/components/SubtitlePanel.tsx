import React, { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, Subtitles, Trash2, Upload, X } from 'lucide-react';
import type {
  SharedSubtitleTrack,
  SubtitleAppearance,
  SubtitleBgOpacity,
  SubtitleColor,
  SubtitleFontSize,
  SubtitlePosition,
} from '../types/theater';
import { detectSubtitleFormat, MAX_SUBTITLE_BYTES } from '../utils/subtitles';

interface SubtitlePanelProps {
  subtitles: SharedSubtitleTrack | null;
  appearance: SubtitleAppearance;
  partnerName: string | null;
  onShareFile: (
    fileName: string,
    rawText: string,
    format: 'srt' | 'vtt'
  ) => { ok: true; count: number } | { ok: false; error: string };
  onChangeOffset: (offsetSec: number) => void;
  onClearSubtitles: () => void;
  onChangeAppearance: (next: SubtitleAppearance) => void;
  onClose: () => void;
}

const FONT_SIZES: { id: SubtitleFontSize; label: string }[] = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Medium' },
  { id: 'lg', label: 'Large' },
  { id: 'xl', label: 'XL' },
];

const TEXT_COLORS: { id: SubtitleColor; label: string; swatch: string }[] = [
  { id: 'warm', label: 'Warm', swatch: '#F5F1EB' },
  { id: 'white', label: 'White', swatch: '#FFFFFF' },
  { id: 'amber', label: 'Amber', swatch: '#F4C95D' },
  { id: 'sky', label: 'Sky', swatch: '#A8D8FF' },
];

const BG_OPTIONS: { id: SubtitleBgOpacity; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'soft', label: 'Soft box' },
  { id: 'solid', label: 'Solid box' },
];

const POSITION_OPTIONS: { id: SubtitlePosition; label: string }[] = [
  { id: 'bottom', label: 'Bottom' },
  { id: 'raised', label: 'Raised' },
  { id: 'high', label: 'High' },
];

export function SubtitlePanel({
  subtitles,
  appearance,
  partnerName,
  onShareFile,
  onChangeOffset,
  onClearSubtitles,
  onChangeAppearance,
  onClose,
}: SubtitlePanelProps) {
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleFileSelected = async (file: File) => {
    const format = detectSubtitleFormat(file.name);
    if (!format) {
      setFeedback({ kind: 'error', text: 'Please select a .srt or .vtt subtitle file.' });
      return;
    }
    if (file.size > MAX_SUBTITLE_BYTES) {
      setFeedback({ kind: 'error', text: 'Subtitle file is too large (max 2 MB).' });
      return;
    }
    try {
      const text = await file.text();
      const result = onShareFile(file.name, text, format);
      if (!result.ok) {
        setFeedback({ kind: 'error', text: result.error });
        return;
      }
      setFeedback({
        kind: 'ok',
        text: partnerName
          ? `Shared ${result.count} lines with ${partnerName}.`
          : `Loaded ${result.count} lines — ready to share when your partner joins.`,
      });
    } catch {
      setFeedback({ kind: 'error', text: 'Could not read that subtitle file.' });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subtitle-panel-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#F5F1EB]/12 bg-[#141211]">
        <div className="flex items-center justify-between border-b border-[#F5F1EB]/10 px-5 py-4">
          <div className="flex items-center gap-2">
            <Subtitles className="h-4 w-4 text-[#E5A93C]" />
            <h2 id="subtitle-panel-title" className="font-serif text-xl text-[#F5F1EB]">
              Subtitles
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subtitle settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="theater-scroll flex-1 overflow-y-auto p-5 space-y-6">
          {/* Import & Share Track (Synced) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wide text-[#F5F1EB]">
                Shared track
              </h3>
              <span className="text-[11px] text-[#A39D95]">Syncs to both screens</span>
            </div>

            {subtitles ? (
              <div className="rounded-xl border border-[#F5F1EB]/10 bg-[#191615] p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#F5F1EB]">
                      {subtitles.fileName}
                    </p>
                    <p className="mt-0.5 text-xs text-[#A39D95] tabular-nums">
                      {subtitles.format.toUpperCase()} · {subtitles.cues.length} lines · by {subtitles.sharedBy}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClearSubtitles();
                      setFeedback(null);
                    }}
                    aria-label="Remove shared subtitles"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#A39D95] transition-colors hover:bg-[#F28482]/15 hover:text-[#F28482]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {/* Shared Timing Offset */}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F5F1EB]/8 pt-3">
                  <div>
                    <p className="text-xs font-medium text-[#F5F1EB]">Timing offset</p>
                    <p className="text-[11px] text-[#A39D95]">Shared with your partner</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onChangeOffset(subtitles.offsetSec - 0.5)}
                      aria-label="Show subtitles 0.5 seconds earlier"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-[#F5F1EB]/12 bg-[#0E0D0C] text-[#F5F1EB] hover:border-[#E5A93C]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-14 text-center font-mono text-xs text-[#E5A93C] tabular-nums">
                      {subtitles.offsetSec >= 0 ? `+${subtitles.offsetSec.toFixed(1)}s` : `${subtitles.offsetSec.toFixed(1)}s`}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeOffset(subtitles.offsetSec + 0.5)}
                      aria-label="Show subtitles 0.5 seconds later"
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-[#F5F1EB]/12 bg-[#0E0D0C] text-[#F5F1EB] hover:border-[#E5A93C]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeOffset(0)}
                      aria-label="Reset subtitle timing"
                      title="Reset timing"
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#A39D95] hover:bg-[#F5F1EB]/8 hover:text-[#F5F1EB]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#F5F1EB]/18 bg-[#121110] px-4 py-5 text-center transition-colors hover:border-[#E5A93C]">
              <Upload className="h-5 w-5 text-[#E5A93C]" />
              <span className="mt-2 text-sm font-medium text-[#F5F1EB]">
                {subtitles ? 'Replace subtitle file' : 'Import .srt or .vtt file'}
              </span>
              <span className="mt-0.5 text-xs text-[#A39D95]">
                Automatically shared with your partner
              </span>
              <input
                type="file"
                accept=".srt,.vtt,text/vtt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileSelected(file);
                  e.target.value = '';
                }}
              />
            </label>

            {feedback && (
              <p
                role={feedback.kind === 'error' ? 'alert' : 'status'}
                className={`text-xs ${feedback.kind === 'error' ? 'text-[#F28482]' : 'text-[#E5A93C]'}`}
              >
                {feedback.text}
              </p>
            )}
          </section>

          {/* Personal Appearance Settings */}
          <section className="space-y-4 border-t border-[#F5F1EB]/10 pt-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold tracking-wide text-[#F5F1EB]">
                  Your display style
                </h3>
                <p className="text-[11px] text-[#A39D95]">Saved only on your screen</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={appearance.enabled}
                onClick={() => onChangeAppearance({ ...appearance, enabled: !appearance.enabled })}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  appearance.enabled
                    ? 'border-[#E5A93C] bg-[#E5A93C]/20 text-[#E5A93C]'
                    : 'border-[#F5F1EB]/15 bg-[#0E0D0C] text-[#A39D95]'
                }`}
              >
                {appearance.enabled ? 'Visible' : 'Hidden'}
              </button>
            </div>

            {/* Live Preview */}
            <div className="flex h-24 items-end justify-center rounded-xl border border-[#F5F1EB]/10 bg-gradient-to-b from-[#1D1B1A] to-[#090808] p-4">
              <span
                className={`rounded-md px-2.5 py-1 text-center font-sans leading-snug ${
                  appearance.fontSize === 'sm'
                    ? 'text-xs'
                    : appearance.fontSize === 'md'
                      ? 'text-sm'
                      : appearance.fontSize === 'lg'
                        ? 'text-base'
                        : 'text-lg'
                } ${
                  appearance.bgOpacity === 'none'
                    ? 'bg-transparent drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]'
                    : appearance.bgOpacity === 'soft'
                      ? 'bg-black/60'
                      : 'bg-black/92'
                }`}
                style={{
                  color: TEXT_COLORS.find((c) => c.id === appearance.textColor)?.swatch ?? '#F5F1EB',
                }}
              >
                I saved you the corner seat.
              </span>
            </div>

            {/* Text Size */}
            <div>
              <span className="block text-xs font-medium text-[#A39D95]">Text size</span>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {FONT_SIZES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAppearance({ ...appearance, fontSize: opt.id })}
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      appearance.fontSize === opt.id
                        ? 'border-[#E5A93C] bg-[#E5A93C]/15 text-[#F5F1EB]'
                        : 'border-[#F5F1EB]/12 bg-[#0E0D0C] text-[#A39D95] hover:text-[#F5F1EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Color */}
            <div>
              <span className="block text-xs font-medium text-[#A39D95]">Text color</span>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {TEXT_COLORS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAppearance({ ...appearance, textColor: opt.id })}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      appearance.textColor === opt.id
                        ? 'border-[#E5A93C] bg-[#E5A93C]/15 text-[#F5F1EB]'
                        : 'border-[#F5F1EB]/12 bg-[#0E0D0C] text-[#A39D95] hover:text-[#F5F1EB]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full border border-white/25"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Background box */}
            <div>
              <span className="block text-xs font-medium text-[#A39D95]">Backdrop</span>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {BG_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAppearance({ ...appearance, bgOpacity: opt.id })}
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      appearance.bgOpacity === opt.id
                        ? 'border-[#E5A93C] bg-[#E5A93C]/15 text-[#F5F1EB]'
                        : 'border-[#F5F1EB]/12 bg-[#0E0D0C] text-[#A39D95] hover:text-[#F5F1EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Vertical position */}
            <div>
              <span className="block text-xs font-medium text-[#A39D95]">Position</span>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {POSITION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeAppearance({ ...appearance, position: opt.id })}
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      appearance.position === opt.id
                        ? 'border-[#E5A93C] bg-[#E5A93C]/15 text-[#F5F1EB]'
                        : 'border-[#F5F1EB]/12 bg-[#0E0D0C] text-[#A39D95] hover:text-[#F5F1EB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
