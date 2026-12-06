import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PALETTE,
  clamp,
  computeResolution,
  frameDelta,
  hexToRgb,
  parsePalette,
} from './utils.ts';

test('hexToRgb parses three- and six-digit colours', () => {
  assert.deepEqual(hexToRgb('#f00'), [1, 0, 0]);
  assert.deepEqual(hexToRgb('0a7cff'), [10 / 255, 124 / 255, 1]);
  assert.deepEqual(hexToRgb('#ABCDEF'), [171 / 255, 205 / 255, 239 / 255]);
});

test('hexToRgb rejects malformed input', () => {
  assert.equal(hexToRgb('red'), null);
  assert.equal(hexToRgb('#12345'), null);
  assert.equal(hexToRgb(''), null);
});

test('parsePalette drops invalid colours and falls back when empty', () => {
  assert.deepEqual(parsePalette(['#fff', 'nope', '#000']), [
    [1, 1, 1],
    [0, 0, 0],
  ]);
  assert.deepEqual(parsePalette(['', '???']), DEFAULT_PALETTE.map((c) => hexToRgb(c)!));
});

test('computeResolution keeps the short edge at the requested base', () => {
  assert.deepEqual(computeResolution(1920, 1080, 128), { width: 228, height: 128 });
  assert.deepEqual(computeResolution(1080, 1920, 128), { width: 128, height: 228 });
  assert.deepEqual(computeResolution(1024, 1024, 256), { width: 256, height: 256 });
});

test('computeResolution always returns usable dimensions', () => {
  assert.deepEqual(computeResolution(0, 0, 128), { width: 2, height: 2 });
  assert.deepEqual(computeResolution(100, 100, 0), { width: 2, height: 2 });
  assert.deepEqual(computeResolution(Number.NaN, 100, 128), { width: 2, height: 2 });
});

test('clamp and frameDelta bound their inputs', () => {
  assert.equal(clamp(5, 0, 1), 1);
  assert.equal(clamp(-5, 0, 1), 0);
  assert.equal(frameDelta(1000, 900), 1 / 30); // capped for simulation stability
  assert.equal(frameDelta(1000, 0), 1 / 30);
  assert.equal(frameDelta(1000, 2000), 1 / 60);
});
