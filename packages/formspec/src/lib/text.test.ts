import { describe, expect, it } from 'vitest';
import { getFont } from './font';
import { textOrigin, wrapText } from './text';

const font = getFont(16);

describe('wrapText', () => {
	it('breaks between words using word widths without cross-space kerning', () => {
		// AV = 21, space = 4: the second word fits in 21 + 4 + 21 = 46
		expect(wrapText(font, 'AV AV AV', 46)).toBe('AV AV\nAV');
		expect(wrapText(font, 'AV AV AV', 45)).toBe('AV\nAV\nAV');
	});

	it('keeps explicit breaks and trailing spaces', () => {
		expect(wrapText(font, 'a\nb', 100)).toBe('a\nb');
		expect(wrapText(font, 'a b ', 100)).toBe('a b ');
	});

	it('drops leading empty lines, as BrokenText only adds a break once it has text', () => {
		expect(wrapText(font, '\n\nb', 100)).toBe('b');
		expect(wrapText(font, 'a\n\nb', 100)).toBe('a\n\nb');
	});

	it('puts a word wider than the box on its own line', () => {
		expect(wrapText(font, 'a WWWWWWWW b', 50)).toBe('a\nWWWWWWWW\nb');
	});

	it('returns an empty string for empty text', () => {
		expect(wrapText(font, '', 100)).toBe('');
	});
});

describe('textOrigin', () => {
	const rect = { x1: 10, y1: 20, x2: 110, y2: 73 };

	it('centers with integer division like StaticText::draw', () => {
		// AV: 21 x 19; center (60, 46)
		expect(textOrigin(font, 'AV', rect, 'center', 'center')).toEqual({
			x: 50,
			y: 37,
		});
	});

	it('aligns to the start and end edges', () => {
		expect(textOrigin(font, 'AV', rect, 'start', 'start')).toEqual({
			x: 10,
			y: 20,
		});
		expect(textOrigin(font, 'AV', rect, 'end', 'end')).toEqual({
			x: 89,
			y: 54,
		});
	});

	it('matches CGUITTFont vcenter truncation on even-height rects with odd lineHeight', () => {
		// height 20, dim.height 19: StaticText gives 257+10-9=258, CGUITTFont gives 257+(20-19)/2=257
		const r = { x1: 300, y1: 257, x2: 400, y2: 277 };
		expect(textOrigin(font, 'Checked', r, 'start', 'center').y).toBe(258);
		expect(textOrigin(font, 'Checked', r, 'start', 'font-center').y).toBe(257);
	});
});
