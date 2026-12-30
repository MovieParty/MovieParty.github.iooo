import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendUniqueById,
  computeAuthoritativeTime,
  evaluateWaitTogether,
  formatBytesPerSec,
  formatTimecode,
  generateRoomCode,
  getHostPeerId,
  isValidRoomCode,
  parseHashRoute,
  parseMagnetLink,
  parseMovieInput,
  sanitizeDisplayName,
  sanitizeRoomCode,
} from './sync';

test('computeAuthoritativeTime stays stationary when paused and advances when playing', () => {
  assert.equal(
    computeAuthoritativeTime({ isPlaying: false, baseTime: 42.5, updatedAt: 1000 }, 9000, 300),
    42.5
  );
  assert.equal(
    computeAuthoritativeTime({ isPlaying: true, baseTime: 10, updatedAt: 1000 }, 3500, 300),
    12.5
  );
  assert.equal(
    computeAuthoritativeTime({ isPlaying: true, baseTime: 95, updatedAt: 0 }, 20_000, 100),
    100
  );
});

test('evaluateWaitTogether pauses both at earliest position when someone buffers or lags', () => {
  const playing = {
    isPlaying: true,
    baseTime: 50,
    updatedAt: 0,
    updatedBy: 'Maya',
    reason: 'manual' as const,
  };

  const partnerBuffering = evaluateWaitTogether({
    playback: playing,
    localTimeSec: 52,
    localBuffering: false,
    localName: 'Maya',
    partnerTimeSec: 50.5,
    partnerBuffering: true,
    partnerName: 'Sam',
    partnerConnected: true,
  });
  assert.deepEqual(partnerBuffering, {
    action: 'pause_wait',
    pauseAtSec: 50.5,
    waitingForName: 'Sam',
  });

  const partnerLagging = evaluateWaitTogether({
    playback: playing,
    localTimeSec: 60,
    localBuffering: false,
    localName: 'Maya',
    partnerTimeSec: 56.2,
    partnerBuffering: false,
    partnerName: 'Sam',
    partnerConnected: true,
  });
  assert.deepEqual(partnerLagging, {
    action: 'pause_wait',
    pauseAtSec: 56.2,
    waitingForName: 'Sam',
  });

  const aligned = evaluateWaitTogether({
    playback: playing,
    localTimeSec: 60,
    localBuffering: false,
    localName: 'Maya',
    partnerTimeSec: 59.1,
    partnerBuffering: false,
    partnerName: 'Sam',
    partnerConnected: true,
  });
  assert.deepEqual(aligned, { action: 'none' });
});

test('evaluateWaitTogether auto-resumes only after an auto-pause once both are ready', () => {
  const manualPause = {
    isPlaying: false,
    baseTime: 40,
    updatedAt: 0,
    updatedBy: 'Maya',
    reason: 'manual' as const,
    autoPaused: false,
  };
  assert.deepEqual(
    evaluateWaitTogether({
      playback: manualPause,
      localTimeSec: 40,
      localBuffering: false,
      localName: 'Maya',
      partnerTimeSec: 40,
      partnerBuffering: false,
      partnerName: 'Sam',
      partnerConnected: true,
    }),
    { action: 'none' }
  );

  const autoPaused = {
    ...manualPause,
    reason: 'buffering' as const,
    autoPaused: true,
    waitingForName: 'Sam',
  };
  assert.deepEqual(
    evaluateWaitTogether({
      playback: autoPaused,
      localTimeSec: 40,
      localBuffering: false,
      localName: 'Maya',
      partnerTimeSec: 39.8,
      partnerBuffering: false,
      partnerName: 'Sam',
      partnerConnected: true,
    }),
    { action: 'resume_together', resumeAtSec: 39.8 }
  );
});

test('parseHashRoute handles GitHub Pages hash links cleanly', () => {
  assert.deepEqual(parseHashRoute('#/room/ab12cd'), {
    view: 'room',
    roomCode: 'AB12CD',
    autostart: false,
  });
  assert.deepEqual(parseHashRoute('#/room/AB12CD?autostart=1'), {
    view: 'room',
    roomCode: 'AB12CD',
    autostart: true,
  });
  assert.deepEqual(parseHashRoute(''), { view: 'lobby', autostart: false });
  assert.deepEqual(parseHashRoute('#/room/BAD'), { view: 'lobby', autostart: false });
});

test('parseMagnetLink validates btih info hashes and extracts display name', () => {
  const validHex = 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Big+Buck+Bunny';
  const parsed = parseMagnetLink(validHex);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.sourceType, 'torrent');
    assert.equal(parsed.suggestedTitle, 'Big Buck Bunny');
  }

  assert.equal(parseMagnetLink('magnet:?dn=NoHash').ok, false);
  assert.equal(parseMagnetLink('http://example.com/movie.mp4').ok, false);
});

test('parseMovieInput accepts video URLs, YouTube URLs, and magnets while rejecting unsafe schemes', () => {
  assert.equal(parseMovieInput('https://youtu.be/abcDEF12345').ok, true);
  assert.equal(parseMovieInput('https://example.com/films/night.mp4').ok, true);
  assert.equal(
    parseMovieInput('magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567').ok,
    true
  );
  assert.equal(parseMovieInput('javascript:alert(1)').ok, false);
  assert.equal(parseMovieInput('data:text/html,<script>1</script>').ok, false);
  assert.equal(parseMovieInput('not a url').ok, false);
});

test('room codes, PeerJS host IDs, formatting, and deduplication work cleanly', () => {
  assert.equal(sanitizeRoomCode('ab-12 c3!'), 'AB12C3');
  assert.equal(isValidRoomCode('AB12C3'), true);
  assert.equal(getHostPeerId('AB12C3'), 'movieparty-ab12c3-host');
  assert.equal(generateRoomCode(() => 0.25).length, 6);
  assert.equal(formatTimecode(3723), '1:02:03');
  assert.equal(formatBytesPerSec(2 * 1024 * 1024), '2.0 MB/s');
  assert.equal(sanitizeDisplayName('  Sam   Park  '), 'Sam Park');
  assert.equal(appendUniqueById([{ id: '1' }], { id: '1' }).length, 1);
});
