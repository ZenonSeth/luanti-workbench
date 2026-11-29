import { describe, expect, it } from 'vitest';
import {
	atof,
	formspecEscape,
	isYes,
	splitEscaped,
	trim,
	unescapeString,
} from './tokenize';

describe('splitEscaped', () => {
	it('splits and keeps escapes in tokens', () => {
		expect(splitEscaped('a\\;b;c', ';')).toEqual(['a\\;b', 'c']);
		expect(splitEscaped('label[1,2;x\\]y]', ']')).toEqual([
			'label[1,2;x\\]y',
			'',
		]);
	});

	it('keeps empty tokens and drops a trailing lone escape', () => {
		expect(splitEscaped(';;', ';')).toEqual(['', '', '']);
		expect(splitEscaped('a\\', ';')).toEqual(['a']);
	});
});

describe('unescape / escape', () => {
	it('drops each backslash and keeps the next char', () => {
		expect(unescapeString('a\\;b\\\\c\\')).toBe('a;b\\c');
	});

	it('escapes like core.formspec_escape and round-trips', () => {
		const s = 'x[1];y,z$\\';
		expect(formspecEscape(s)).toBe('x\\[1\\]\\;y\\,z\\$\\\\');
		expect(unescapeString(formspecEscape(s))).toBe(s);
	});
});

describe('number parsing', () => {
	it('atof reads the leading number like C', () => {
		expect(atof('1.5')).toBe(1.5);
		expect(atof('  -2.25abc')).toBe(-2.25);
		expect(atof('.5')).toBe(0.5);
		expect(atof('1e2')).toBe(100);
		expect(atof('abc')).toBe(0);
		expect(atof('')).toBe(0);
	});

	it('isYes accepts y/yes/true and non-zero integers', () => {
		for (const v of ['y', 'YES', ' true ', '1', '-3'])
			expect(isYes(v)).toBe(true);
		for (const v of ['', 'no', 'false', '0', 'on'])
			expect(isYes(v)).toBe(false);
	});

	it('trim strips C whitespace', () => {
		expect(trim('\n\t size \r')).toBe('size');
	});
});
