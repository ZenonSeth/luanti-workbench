// Vertical scrollbar geometry: CGUIScrollBar::setPosRaw / refreshControls / getPosFromMousePos with GUIButton arrows.
import type { Rect } from './layout';

const f = Math.fround;

export interface ScrollRange {
	/** Largest scroll position (Min is always 0 here) */
	max: number;
	/** Content height: scales the thumb */
	pageSize: number;
	smallStep: number;
	largeStep: number;
}

export interface ScrollbarLayout extends ScrollRange {
	rect: Rect;
	/** Clamped scroll position */
	pos: number;
	/** Arrow buttons; null when the bar is too short to show them */
	up: Rect | null;
	down: Rect | null;
	/** Null when there is nothing to scroll */
	thumb: Rect | null;
	/** Height of the thumb in px, 0 without one */
	thumbHeight: number;
	/** Size of each arrow button, 0 when hidden */
	borderSize: number;
}

export type ScrollbarPart = 'up' | 'down' | 'thumb' | 'track';

/** EGDS_SCROLLBAR_SIZE: 21 * gui_scaling * display density, set in config_guienv() */
export function scrollbarWidth(scale: number): number {
	return Math.trunc(f(21 * scale));
}

/** core::s32_clamp(pos, 0, max) */
export function clampScroll(pos: number, max: number): number {
	return Math.min(Math.max(Math.trunc(pos), 0), max);
}

export function layoutScrollbar(
	rect: Rect,
	range: ScrollRange,
	pos: number,
): ScrollbarLayout {
	const w = rect.x2 - rect.x1;
	const h = rect.y2 - rect.y1;
	const borderSize = h < w * 4 ? 0 : w;
	const thumbMin = Math.min(w, Math.trunc(h / 2));
	const thumbArea = h - borderSize * 2;
	const hasRange = range.max !== 0;

	let thumbHeight = 0;
	if (range.pageSize > 0) {
		thumbHeight = Math.trunc(
			f(f(thumbArea * f(thumbArea + borderSize * 2)) / f(range.pageSize)),
		);
	}
	thumbHeight = Math.min(Math.max(thumbHeight, thumbMin), thumbArea);

	const clamped = clampScroll(pos, range.max);
	let thumb: Rect | null = null;
	if (hasRange) {
		const ratio = f(f(thumbArea - thumbHeight) / f(range.max));
		const drawPos =
			Math.trunc(f(f(f(clamped) * ratio) + f(f(thumbHeight) * 0.5))) +
			borderSize;
		const y1 = rect.y1 + drawPos - Math.trunc(thumbHeight / 2);
		thumb = { x1: rect.x1, y1, x2: rect.x2, y2: y1 + thumbHeight };
	}

	return {
		...range,
		rect,
		pos: clamped,
		up:
			borderSize > 0
				? { x1: rect.x1, y1: rect.y1, x2: rect.x2, y2: rect.y1 + w }
				: null,
		down:
			borderSize > 0
				? { x1: rect.x1, y1: rect.y2 - w, x2: rect.x2, y2: rect.y2 }
				: null,
		thumb,
		thumbHeight: hasRange ? thumbHeight : 0,
		borderSize,
	};
}

/** rect::isPointInside, which includes the lower-right edge */
function inside(r: Rect, x: number, y: number): boolean {
	return r.x1 <= x && r.y1 <= y && r.x2 >= x && r.y2 >= y;
}

/** What a click at (x, y) lands on; the arrow buttons are children and win over the track */
export function scrollbarPartAt(
	sb: ScrollbarLayout,
	x: number,
	y: number,
): ScrollbarPart | null {
	if (!inside(sb.rect, x, y)) return null;
	if (sb.up && inside(sb.up, x, y)) return 'up';
	if (sb.down && inside(sb.down, x, y)) return 'down';
	if (sb.thumb && inside(sb.thumb, x, y)) return 'thumb';
	return 'track';
}

/**
 * getPosFromMousePos for mouse height y. `grab` is the distance from the thumb's top to the
 * pointer while the thumb is dragged; omit it for a click on the track.
 */
export function scrollPosAtMouse(
	sb: ScrollbarLayout,
	y: number,
	grab?: number,
): number {
	const occupied = 2 * sb.borderSize + sb.thumbHeight;
	const offset = grab === undefined ? 0 : grab - Math.trunc(sb.thumbHeight / 2);
	const w = sb.rect.y2 - sb.rect.y1 - occupied;
	if (w <= 0) return 0;
	const p = y - sb.rect.y1 - Math.trunc(occupied / 2) - offset;
	return Math.trunc(f(f(p * f(sb.max)) / f(w)));
}

/** Sprites 229 (EGDI_CURSOR_UP) and 230 (EGDI_CURSOR_DOWN) of irr/src/builtInFont.png, 7x10 cells */
export const ARROW_SPRITES = {
	up: [
		'.......',
		'.......',
		'.......',
		'...#...',
		'..###..',
		'.#####.',
		'#######',
		'.......',
		'.......',
		'.......',
	],
	down: [
		'.......',
		'.......',
		'.......',
		'.......',
		'#######',
		'.#####.',
		'..###..',
		'...#...',
		'.......',
		'.......',
	],
} as const;
