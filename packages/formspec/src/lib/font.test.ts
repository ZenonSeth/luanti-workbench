import { describe, expect, it } from 'vitest';
import { getFont, placeGlyphs, textDimension } from './font';

describe('font metrics', () => {
	const font = getFont(16);

	it('uses the FreeType table for 16px Arimo', () => {
		expect(font.ascender).toBe(15);
		expect(font.lineHeight).toBe(19);
		expect(font.advance('A'.codePointAt(0) ?? 0)).toBe(11);
		expect(font.advance(32)).toBe(4);
	});

	it('measures with kerning and line breaks like getDimension', () => {
		// A=11, V=11, kerning(A,V) = -1
		expect(textDimension(font, 'AV')).toEqual({ width: 21, height: 19 });
		expect(textDimension(font, 'AV\nA')).toEqual({ width: 21, height: 38 });
		expect(textDimension(font, '')).toEqual({ width: 0, height: 19 });
	});

	it('skips spaces and their kerning when placing glyphs, like CGUITTFont::draw', () => {
		// getDimension: 11 - 1 (A,space) + 4 - 1 (space,A) + 11
		expect(textDimension(font, 'A A').width).toBe(24);
		expect(placeGlyphs(font, 'A A', 0, 0).map((g) => g.x)).toEqual([0, 14]);
	});

	it('starts each line at the left edge, one line height lower', () => {
		const g = placeGlyphs(font, 'A\nV', 5, 7);
		expect(g.map(({ x, y }) => [x, y])).toEqual([
			[5, 7],
			[5, 26],
		]);
	});

	it('drops glyphs outside the clip', () => {
		expect(
			placeGlyphs(font, 'AAA', 0, 0, { x1: 0, y1: 0, x2: 12, y2: 19 }).length,
		).toBe(2);
	});

	it('falls back to estimated metrics for sizes outside the table', () => {
		const big = getFont(100);
		expect(big.ascender).toBe(91);
		expect(big.lineHeight).toBe(116);
	});
});
