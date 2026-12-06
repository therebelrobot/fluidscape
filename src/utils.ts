import type { RGB } from './types';

/** Colours used when the caller does not supply a palette. */
export const DEFAULT_PALETTE: readonly string[] = [
  '#ff4d6d', // rose
  '#ffb703', // amber
  '#06d6a0', // mint
  '#4cc9f0', // sky
  '#7b2cbf', // violet
];

/** Clamp `value` to the inclusive range [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Parse a three- or six-digit hex colour into normalised RGB.
 * Returns `null` when the string is not a valid hex colour.
 */
export function hexToRgb(input: string): RGB | null {
  const hex = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    const r = parseInt(hex[0]! + hex[0]!, 16) / 255;
    const g = parseInt(hex[1]! + hex[1]!, 16) / 255;
    const b = parseInt(hex[2]! + hex[2]!, 16) / 255;
    return [r, g, b];
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;
    return [r, g, b];
  }
  return null;
}

/** Convert an array of hex colours to RGB, falling back for invalid entries. */
export function parsePalette(colors: readonly string[]): RGB[] {
  const parsed = colors
    .map((color) => hexToRgb(color))
    .filter((color): color is RGB => color !== null);
  return parsed.length > 0 ? parsed : DEFAULT_PALETTE.map((c) => hexToRgb(c)!);
}

/**
 * Pick simulation grid dimensions that preserve the canvas aspect ratio while
 * keeping the shorter edge close to `base`. Dimensions are never below 2.
 */
export function computeResolution(
  width: number,
  height: number,
  base: number,
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || base <= 0) {
    return { width: 2, height: 2 };
  }
  const safeBase = Math.max(2, Math.round(base));
  const aspect = width / height;
  if (aspect >= 1) {
    return { width: Math.max(2, Math.round(safeBase * aspect)), height: safeBase };
  }
  return { width: safeBase, height: Math.max(2, Math.round(safeBase / aspect)) };
}

/** Convert a frame duration in milliseconds into a stable simulation step in seconds. */
export function frameDelta(now: number, previous: number): number {
  if (!Number.isFinite(previous) || now <= previous) return 1 / 60;
  return clamp((now - previous) / 1000, 1 / 240, 1 / 30);
}
