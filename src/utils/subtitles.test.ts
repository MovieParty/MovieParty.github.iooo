import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkString,
  clampSubtitleOffset,
  detectSubtitleFormat,
  getActiveSubtitleText,
  parseSubtitleText,
  parseSubtitleTimestamp,
  sanitizeCueText,
} from './subtitles';

test('parseSubtitleTimestamp parses SRT and VTT timestamps accurately', () => {
  assert.equal(parseSubtitleTimestamp('00:01:23,456'), 83.456);
  assert.equal(parseSubtitleTimestamp('01:05.500'), 65.5);
  assert.equal(parseSubtitleTimestamp('02:00:00.000 align:start'), 7200);
  assert.equal(parseSubtitleTimestamp('invalid'), null);
});

test('sanitizeCueText strips HTML tags, scripts, and ASS overrides safely', () => {
  assert.equal(
    sanitizeCueText('<i>Hello</i> <script>alert(1)</script>{\\an8}world'),
    'Hello world'
  );
});

test('parseSubtitleText parses SRT and VTT blocks cleanly', () => {
  const srt = `1\n00:00:01,000 --> 00:00:03,500\n<b>First line</b>\nSecond line\n\n2\n00:00:05,000 --> 00:00:07,000\nHello partner!`;
  const cues = parseSubtitleText(srt, 'srt');
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, 'First line\nSecond line');
  assert.equal(cues[0].startSec, 1);
  assert.equal(cues[1].startSec, 5);

  const vtt = `WEBVTT\n\nNOTE ignore me\n\n00:02.000 --> 00:04.000\nWelcome to MovieParty`;
  const vttCues = parseSubtitleText(vtt, 'vtt');
  assert.equal(vttCues.length, 1);
  assert.equal(vttCues[0].text, 'Welcome to MovieParty');
});

test('getActiveSubtitleText applies shared timing offset cleanly', () => {
  const cues = [
    { id: '1', startSec: 10, endSec: 13, text: 'Hello' },
    { id: '2', startSec: 15, endSec: 18, text: 'World' },
  ];
  assert.equal(getActiveSubtitleText(cues, 11, 0), 'Hello');
  // Positive offset delays subtitles by +2s (so cue 10..13 appears at movie time 12..15)
  assert.equal(getActiveSubtitleText(cues, 11, 2), null);
  assert.equal(getActiveSubtitleText(cues, 13.5, 2), 'Hello');
});

test('chunkString, detectSubtitleFormat, and clampSubtitleOffset behave reliably', () => {
  assert.deepEqual(chunkString('abcdefgh', 3), ['abc', 'def', 'gh']);
  assert.equal(detectSubtitleFormat('film.en.SRT'), 'srt');
  assert.equal(detectSubtitleFormat('film.vtt'), 'vtt');
  assert.equal(detectSubtitleFormat('film.txt'), null);
  assert.equal(clampSubtitleOffset(25), 10);
  assert.equal(clampSubtitleOffset(-15), -10);
  assert.equal(clampSubtitleOffset(1.26), 1.3);
});
