// Scrollbar geometry: CGUIScrollBar::setPosRaw / refreshControls / getPosFromMousePos with GUIButton arrows.
import type { Rect } from './layout';

const f = Math.fround;

export type ArrowVisibility = 'default' | 'show' | 'hide';

export interface ScrollRange {
	/** Smallest scroll position, defaults to 0 */
	min?: number;
	/** Largest scroll position */
	max: number;
	/** Content size in px along the scroll axis: scales the thumb */
	pageSize: number;
	smallStep: number;
	largeStep: number;
	/** Horizontal orientation; defaults to false (vertical) */
	horizontal?: boolean;
	/** Arrow button visibility; defaults to 'default' */
	arrows?: ArrowVisibility;
}

export interface ScrollbarLayout extends ScrollRange {
	min: number;
	horizontal: boolean;
	arrows: ArrowVisibility;
	rect: Rect;
	/** Clamped scroll position */
	pos: number;
	/** Arrow buttons (left/right when horizontal); null when hidden */
	up: Rect | null;
	down: Rect | null;
	/** Null when there is nothing to scroll (min === max) */
	thumb: Rect | null;
	/** Thumb length along the scroll axis in px, 0 without one */
	thumbHeight: number;
	/** Size of each arrow button, 0 when hidden */
	borderSize: number;
}

export type ScrollbarPart = 'up' | 'down' | 'thumb' | 'track';

/** EGDS_SCROLLBAR_SIZE: 21 * gui_scaling * display density, set in config_guienv() */
export function scrollbarWidth(scale: number): number {
	return Math.trunc(f(21 * scale));
}

/** core::s32_clamp(pos, min, max) */
export function clampScroll(pos: number, max: number, min = 0): number {
	const hi = Math.max(max, min);
	return Math.min(Math.max(Math.trunc(pos), min), hi);
}

export function layoutScrollbar(
	rect: Rect,
	range: ScrollRange,
	pos: number,
): ScrollbarLayout {
	const horizontal = range.horizontal ?? false;
	const arrows = range.arrows ?? 'default';
	const min = Math.trunc(range.min ?? 0);
	const rawMax = Math.trunc(range.max);
	const max = Math.max(rawMax, min);

	const w = rect.x2 - rect.x1;
	const h = rect.y2 - rect.y1;
	const length = horizontal ? w : h;
	const cross = horizontal ? h : w;

	let borderSize: number;
	if (arrows === 'hide') borderSize = 0;
	else if (arrows === 'show') borderSize = cross;
	else borderSize = length < cross * 4 ? 0 : cross;

	const thumbMin = Math.min(cross, Math.trunc(length / 2));
	const thumbArea = Math.max(0, length - borderSize * 2);
	const span = max - min;
	const hasRange = span !== 0;

	let thumbHeight = 0;
	if (range.pageSize > 0) {
		thumbHeight = Math.trunc(
			f(f(thumbArea * f(thumbArea + borderSize * 2)) / f(range.pageSize)),
		);
	}
	thumbHeight = Math.max(
		0,
		Math.min(Math.max(thumbHeight, thumbMin), thumbArea),
	);

	const clamped = clampScroll(pos, max, min);
	let thumb: Rect | null = null;
	if (hasRange) {
		const ratio = f(f(thumbArea - thumbHeight) / f(span));
		const drawPos =
			Math.trunc(f(f(f(clamped - min) * ratio) + f(f(thumbHeight) * 0.5))) +
			borderSize;
		if (horizontal) {
			const x1 = rect.x1 + drawPos - Math.trunc(thumbHeight / 2);
			thumb = { x1, y1: rect.y1, x2: x1 + thumbHeight, y2: rect.y2 };
		} else {
			const y1 = rect.y1 + drawPos - Math.trunc(thumbHeight / 2);
			thumb = { x1: rect.x1, y1, x2: rect.x2, y2: y1 + thumbHeight };
		}
	}

	const up =
		borderSize > 0
			? horizontal
				? { x1: rect.x1, y1: rect.y1, x2: rect.x1 + h, y2: rect.y2 }
				: { x1: rect.x1, y1: rect.y1, x2: rect.x2, y2: rect.y1 + w }
			: null;
	const down =
		borderSize > 0
			? horizontal
				? { x1: rect.x2 - h, y1: rect.y1, x2: rect.x2, y2: rect.y2 }
				: { x1: rect.x1, y1: rect.y2 - w, x2: rect.x2, y2: rect.y2 }
			: null;

	return {
		...range,
		min,
		max,
		horizontal,
		arrows,
		rect,
		pos: clamped,
		up,
		down,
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
 * getPosFromMousePos for mouse coordinate along the scroll axis (x when horizontal, y when vertical).
 * `grab` is the pointer distance from the thumb's start edge while dragging; omit for a track click.
 */
export function scrollPosAtMouse(
	sb: ScrollbarLayout,
	coord: number,
	grab?: number,
): number {
	const origin = sb.horizontal ? sb.rect.x1 : sb.rect.y1;
	const length = sb.horizontal
		? sb.rect.x2 - sb.rect.x1
		: sb.rect.y2 - sb.rect.y1;
	const occupied = 2 * sb.borderSize + sb.thumbHeight;
	const offset = grab === undefined ? 0 : grab - Math.trunc(sb.thumbHeight / 2);
	const w = length - occupied;
	if (w <= 0) return sb.min;
	const p = coord - origin - Math.trunc(occupied / 2) - offset;
	return Math.trunc(f(f(p * f(sb.max - sb.min)) / f(w))) + sb.min;
}

/** Sprites 229..232 (EGDI_CURSOR_UP/DOWN/LEFT/RIGHT) of irr/src/builtInFont.png */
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
	left: [
		'....',
		'....',
		'...#',
		'..##',
		'.###',
		'####',
		'.###',
		'..##',
		'...#',
		'....',
	],
	right: [
		'....',
		'....',
		'#...',
		'##..',
		'###.',
		'####',
		'###.',
		'##..',
		'#...',
		'....',
	],
} as const;
