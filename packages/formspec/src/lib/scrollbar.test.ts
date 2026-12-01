import { describe, expect, it } from 'vitest';
import {
	clampScroll,
	layoutScrollbar,
	scrollbarPartAt,
	scrollbarWidth,
	scrollPosAtMouse,
} from './scrollbar';

// The textarea of sheet 03a at gs1, measured from the engine shot: bar x 592..613, y 400..506
const rect = { x1: 592, y1: 400, x2: 613, y2: 506 };
const range = { max: 10, pageSize: 114, smallStep: 57, largeStep: 190 };

describe('scrollbarWidth', () => {
	it('is 21 times the skin scale, truncated', () => {
		expect(scrollbarWidth(1)).toBe(21);
		expect(scrollbarWidth(1.5)).toBe(31);
		expect(scrollbarWidth(2)).toBe(42);
	});
});

describe('layoutScrollbar', () => {
	it('puts square arrow buttons at both ends and sizes the thumb by page size', () => {
		const sb = layoutScrollbar(rect, range, 0);
		expect(sb.up).toEqual({ x1: 592, y1: 400, x2: 613, y2: 421 });
		expect(sb.down).toEqual({ x1: 592, y1: 485, x2: 613, y2: 506 });
		// Same pixels as the engine shot: thumb y 421..480
		expect(sb.thumb).toEqual({ x1: 592, y1: 421, x2: 613, y2: 480 });
		expect(sb.thumbHeight).toBe(59);
	});

	it('moves the thumb with the position and clamps it', () => {
		expect(layoutScrollbar(rect, range, 10).thumb?.y2).toBe(485);
		expect(layoutScrollbar(rect, range, 99).pos).toBe(10);
		expect(layoutScrollbar(rect, range, -5).thumb?.y1).toBe(421);
	});

	it('hides the arrows on a bar shorter than four times its width, and the thumb without range', () => {
		const short = layoutScrollbar({ x1: 0, y1: 0, x2: 21, y2: 80 }, range, 0);
		expect(short.up).toBeNull();
		expect(short.down).toBeNull();
		expect(short.borderSize).toBe(0);
		expect(layoutScrollbar(rect, { ...range, max: 0 }, 0).thumb).toBeNull();
	});

	it('never makes the thumb smaller than half the bar or the bar width', () => {
		const sb = layoutScrollbar(rect, { ...range, pageSize: 100000 }, 0);
		expect(sb.thumbHeight).toBe(21);
	});

	it('lays out a horizontal bar with left/right arrows and supports non-zero min', () => {
		const hrect = { x1: 100, y1: 200, x2: 300, y2: 220 };
		const sb = layoutScrollbar(
			hrect,
			{
				min: 10,
				max: 110,
				pageSize: 400,
				smallStep: 5,
				largeStep: 20,
				horizontal: true,
			},
			60,
		);
		expect(sb.horizontal).toBe(true);
		expect(sb.up).toEqual({ x1: 100, y1: 200, x2: 120, y2: 220 });
		expect(sb.down).toEqual({ x1: 280, y1: 200, x2: 300, y2: 220 });
		expect(sb.thumb?.y1).toBe(200);
		expect(sb.thumb?.y2).toBe(220);
		expect(sb.thumbHeight).toBe(80);
		// Midpoint of 10..110 puts thumb centered in 120..280 -> 160..240
		expect(sb.thumb).toEqual({ x1: 160, y1: 200, x2: 240, y2: 220 });
		expect(scrollbarPartAt(sb, 110, 210)).toBe('up');
		expect(scrollbarPartAt(sb, 290, 210)).toBe('down');
		expect(scrollbarPartAt(sb, 200, 210)).toBe('thumb');
		expect(scrollbarPartAt(sb, 130, 210)).toBe('track');
		expect(scrollPosAtMouse(sb, 200)).toBe(60);
		expect(scrollPosAtMouse(sb, 160, 0)).toBe(60);
	});

	it('honors arrows=show and arrows=hide overrides', () => {
		const short = { x1: 0, y1: 0, x2: 20, y2: 60 };
		expect(
			layoutScrollbar(short, { ...range, arrows: 'show' }, 0).borderSize,
		).toBe(20);
		expect(
			layoutScrollbar(rect, { ...range, arrows: 'hide' }, 0).borderSize,
		).toBe(0);
		expect(
			layoutScrollbar(rect, { ...range, arrows: 'hide' }, 0).up,
		).toBeNull();
	});

	it('treats min >= max as zero range with no thumb', () => {
		const sb = layoutScrollbar(rect, { ...range, min: 50, max: 20 }, 30);
		expect(sb.min).toBe(50);
		expect(sb.max).toBe(50);
		expect(sb.pos).toBe(50);
		expect(sb.thumb).toBeNull();
	});
});

describe('scrollbarPartAt and scrollPosAtMouse', () => {
	const sb = layoutScrollbar(rect, range, 0);

	it('tells the parts apart, arrows first', () => {
		expect(scrollbarPartAt(sb, 600, 410)).toBe('up');
		expect(scrollbarPartAt(sb, 600, 495)).toBe('down');
		expect(scrollbarPartAt(sb, 600, 450)).toBe('thumb');
		expect(scrollbarPartAt(sb, 600, 482)).toBe('track');
		expect(scrollbarPartAt(sb, 500, 450)).toBeNull();
	});

	it('maps the pointer back to a position, centering the thumb on a track click', () => {
		// Position 6 puts the thumb's centre at y 453 (thumb 424..483)
		expect(scrollPosAtMouse(sb, 453)).toBe(6);
		expect(scrollPosAtMouse(sb, 421)).toBeLessThanOrEqual(0);
		// Dragging by the thumb's top edge keeps the grab point under the pointer
		expect(scrollPosAtMouse(sb, 421, 0)).toBe(0);
	});
});

describe('clampScroll', () => {
	it('keeps the position within min..max', () => {
		expect(clampScroll(-3, 10)).toBe(0);
		expect(clampScroll(4, 10)).toBe(4);
		expect(clampScroll(40, 10)).toBe(10);
		expect(clampScroll(2, 20, 5)).toBe(5);
		expect(clampScroll(25, 20, 5)).toBe(20);
	});
});
