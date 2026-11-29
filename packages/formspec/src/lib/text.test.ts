import { describe, expect, it } from 'vitest';
import { getFont } from './font';
import { breakEditText, textOrigin, wrapText } from './text';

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

describe('breakEditText', () => {
	it('wraps at spaces and keeps every explicit break, including leading and trailing ones', () => {
		expect(breakEditText(font, 'AV AV AV', 46)).toEqual(['AV AV', 'AV']);
		expect(breakEditText(font, 'a\n\nb\n', 100)).toEqual(['a', '', 'b', '']);
		expect(breakEditText(font, '\nb', 100)).toEqual(['', 'b']);
	});

	it('treats \\r\\n and a lone \\r as one break', () => {
		expect(breakEditText(font, 'a\r\nb\rc', 100)).toEqual(['a', 'b', 'c']);
	});

	it('does not split a word wider than the box, and gives empty text one empty line', () => {
		expect(breakEditText(font, 'a WWWWWWWW b', 50)).toEqual([
			'a',
			'WWWWWWWW',
			'b',
		]);
		expect(breakEditText(font, '', 100)).toEqual(['']);
	});

	it('leaves the last character out of the final word width, as the engine does', () => {
		// "AV A": the last char is only appended as whitespace, so the width test sees "AV" and "A" apart
		expect(breakEditText(font, 'AV AV', 25)).toEqual(['AV', 'AV']);
	});
});
