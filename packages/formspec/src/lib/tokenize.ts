// String helpers matching Luanti's src/util/string.h, which the formspec parser is built on.

/** split(): the escape char and the char after it are both kept in the token */
export function splitEscaped(s: string, delim: string, esc = '\\'): string[] {
	const tokens: string[] = [];
	let current = '';
	let lastWasEscape = false;
	for (const ch of s) {
		if (lastWasEscape) {
			current += esc + ch;
			lastWasEscape = false;
		} else if (ch === delim) {
			tokens.push(current);
			current = '';
		} else if (ch === esc) {
			lastWasEscape = true;
		} else {
			current += ch;
		}
	}
	tokens.push(current);
	return tokens;
}

/** unescape_string(): drops each escape char and keeps the char after it */
export function unescapeString(s: string, esc = '\\'): string {
	let out = '';
	for (let i = 0; i < s.length; i++) {
		if (s[i] === esc) {
			if (i + 1 < s.length) out += s[i + 1];
			i++;
		} else {
			out += s[i];
		}
	}
	return out;
}

/** core.formspec_escape() */
export function formspecEscape(s: string): string {
	return s.replace(/[\\[\];,$]/g, (c) => `\\${c}`);
}

/** C isspace() set, which trim() and atof() use */
const SPACE = ' \t\n\v\f\r';

export function trim(s: string): string {
	let a = 0;
	let b = s.length;
	while (a < b && SPACE.includes(s[a])) a++;
	while (b > a && SPACE.includes(s[b - 1])) b--;
	return s.slice(a, b);
}

const FLOAT_PREFIX = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/;

/** stof() is atof(): parses the longest leading number, 0 when there is none */
export function atof(s: string): number {
	let i = 0;
	while (i < s.length && SPACE.includes(s[i])) i++;
	const m = FLOAT_PREFIX.exec(s.slice(i));
	return m ? Number.parseFloat(m[0]) : 0;
}

/** atoi(): leading integer, 0 when there is none */
export function atoi(s: string): number {
	let i = 0;
	while (i < s.length && SPACE.includes(s[i])) i++;
	const m = /^[+-]?\d+/.exec(s.slice(i));
	return m ? Number.parseInt(m[0], 10) : 0;
}

export function isYes(s: string): boolean {
	const v = trim(s).toLowerCase();
	return v === 'y' || v === 'yes' || v === 'true' || atoi(v) !== 0;
}

/** is_number(): non-empty and only decimal digits */
export function isNumber(s: string): boolean {
	return /^\d+$/.test(s);
}
