// Source edits made from the preview: find the text to replace inside an element's source range.
import type {
	ButtonElement,
	HeaderKey,
	LabelElement,
	ParseResult,
} from './parse';

export interface ElementDefault {
	key: 'button' | 'button_exit' | 'label';
	label: string;
	element: ButtonElement | LabelElement;
}

export const ELEMENT_DEFAULTS: readonly ElementDefault[] = [
	{
		key: 'button',
		label: 'button[]',
		element: {
			type: 'button',
			x: 1,
			y: 1,
			w: 3,
			h: 0.8,
			name: 'button',
			label: 'Button',
		},
	},
	{
		key: 'button_exit',
		label: 'button_exit[]',
		element: {
			type: 'button_exit',
			x: 1,
			y: 1,
			w: 3,
			h: 0.8,
			name: 'exit',
			label: 'Exit',
		},
	},
	{
		key: 'label',
		label: 'label[]',
		element: {
			type: 'label',
			x: 1,
			y: 1,
			text: 'Label',
		},
	},
];

export interface Range {
	start: number;
	end: number;
}

export function snap(value: number, step: number): number {
	return Math.round(value / step) * step;
}

/** An element's source range without the whitespace before its name */
export function elementRange(source: string, range: Range): Range {
	let start = range.start;
	while (start < range.end && /\s/.test(source[start])) start++;
	return { start, end: range.end };
}

/** The range of an element's first argument, its X,Y */
export function positionRange(source: string, range: Range): Range | null {
	const open = source.indexOf('[', range.start);
	if (open === -1 || open >= range.end) return null;
	let end = open + 1;
	while (end < range.end && source[end] !== ';' && source[end] !== ']') end++;
	return { start: open + 1, end };
}

/** The range of an element's first two arguments, its X,Y;W,H */
export function geomRange(source: string, range: Range): Range | null {
	const pos = positionRange(source, range);
	if (!pos || pos.end >= range.end || source[pos.end] !== ';') return null;
	let end = pos.end + 1;
	while (end < range.end && source[end] !== ';' && source[end] !== ']') end++;
	return { start: pos.start, end };
}

export type ResizeSide = 'n' | 'e' | 's' | 'w';

export interface BoxGeom {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** Resizes one side of a box by (dx, dy) in formspec units, snapping the moved edge to `step` */
export function resizeBox(
	box: BoxGeom,
	side: ResizeSide,
	dx: number,
	dy: number,
	step: number,
): BoxGeom {
	let { x, y, w, h } = box;
	if (side === 'e') {
		w = Math.max(step, snap(box.w + dx, step));
	} else if (side === 's') {
		h = Math.max(step, snap(box.h + dy, step));
	} else if (side === 'w') {
		const right = box.x + box.w;
		x = Math.min(snap(right - step, step), snap(box.x + dx, step));
		w = Math.max(step, right - x);
	} else if (side === 'n') {
		const bottom = box.y + box.h;
		y = Math.min(snap(bottom - step, step), snap(box.y + dy, step));
		h = Math.max(step, bottom - y);
	}
	return { x, y, w, h };
}

/** One replacement in the source: [start, end) becomes text */
export interface SourceEdit {
	start: number;
	end: number;
	text: string;
}

const HEADER_ORDER: HeaderKey[] = [
	'version',
	'size',
	'position',
	'anchor',
	'padding',
];

const isSpace = (ch: string) => /\s/.test(ch);

/** Removes an element, with the whitespace before it, or after it when it is first */
function removal(source: string, range: Range): SourceEdit {
	const { start, end } = elementRange(source, range);
	if (source.slice(0, start).trim())
		return { start: range.start, end, text: '' };
	let after = end;
	while (after < source.length && isSpace(source[after])) after++;
	return { start, end: after, text: '' };
}

/** Puts one new element at `at`, matching the source's one-per-line style if it has one */
function insertion(source: string, at: number, text: string): SourceEdit {
	const sep = source.includes('\n') ? '\n' : '';
	if (source.slice(0, at).trim())
		return { start: at, end: at, text: sep + text };
	let start = at;
	while (start < source.length && isSpace(source[start])) start++;
	const rest = source.slice(start).trim();
	return { start, end: start, text: rest ? text + sep : text };
}

function replacement(
	source: string,
	range: Range | undefined,
	text: string | null,
	insertAt: number,
): SourceEdit | null {
	if (range) {
		if (text === null) return removal(source, range);
		const r = elementRange(source, range);
		return { ...r, text };
	}
	return text === null ? null : insertion(source, insertAt, text);
}

/**
 * Sets one header element to `text`, or removes it when null. A missing element is
 * inserted where the engine expects it: after the header elements that come before it.
 */
export function headerEdit(
	source: string,
	result: ParseResult,
	key: HeaderKey,
	text: string | null,
): SourceEdit | null {
	const before = HEADER_ORDER.slice(0, HEADER_ORDER.indexOf(key))
		.map((k) => result.headerRanges[k])
		.filter((r) => r !== undefined);
	const at = before.length ? Math.max(...before.map((r) => r.end)) : 0;
	return replacement(source, result.headerRanges[key], text, at);
}

/** Sets the last bgcolor[] (the one that wins) to `text`, removes it when null, or adds one after the header */
export function bgcolorEdit(
	source: string,
	result: ParseResult,
	text: string | null,
): SourceEdit | null {
	const i = result.formspec.elements.findLastIndex(
		(el) => el.type === 'bgcolor',
	);
	return replacement(
		source,
		i === -1 ? undefined : result.ranges[i],
		text,
		result.headerEnd,
	);
}

/** Replaces the element at `index` in result.formspec.elements with `text`, or removes it when null */
export function elementEdit(
	source: string,
	result: ParseResult,
	index: number,
	text: string | null,
): SourceEdit | null {
	const range = result.ranges[index];
	if (!range) return null;
	if (text === null) return removal(source, range);
	return { ...elementRange(source, range), text };
}

/** Moves the element at `from` to `to` in result.formspec.elements, keeping separators in place */
export function moveElementEdit(
	source: string,
	result: ParseResult,
	from: number,
	to: number,
): SourceEdit | null {
	const { ranges } = result;
	if (
		from === to ||
		from < 0 ||
		to < 0 ||
		from >= ranges.length ||
		to >= ranges.length
	)
		return null;
	const lo = Math.min(from, to);
	const hi = Math.max(from, to);
	const slots = ranges.slice(lo, hi + 1).map((r) => elementRange(source, r));
	const texts = slots.map((r) => source.slice(r.start, r.end));
	const [moved] = texts.splice(from - lo, 1);
	texts.splice(to - lo, 0, moved);
	let text = texts[0];
	for (let i = 0; i < slots.length - 1; i++) {
		text += source.slice(slots[i].end, slots[i + 1].start) + texts[i + 1];
	}
	return { start: slots[0].start, end: slots[slots.length - 1].end, text };
}

/** Appends a new body element after the last existing element, or after the header when none exist */
export function appendElementEdit(
	source: string,
	result: ParseResult,
	text: string,
): SourceEdit {
	const last = result.ranges[result.ranges.length - 1];
	const at = last ? last.end : result.headerEnd;
	return insertion(source, at, text);
}

export function applyEdit(source: string, edit: SourceEdit): string {
	return source.slice(0, edit.start) + edit.text + source.slice(edit.end);
}

/** The one span that differs between two texts: [start, oldEnd) in `before` became [start, newEnd) in `after` */
export function diffSpan(
	before: string,
	after: string,
): { start: number; oldEnd: number; newEnd: number } {
	let start = 0;
	const max = Math.min(before.length, after.length);
	while (start < max && before[start] === after[start]) start++;
	let tail = 0;
	while (
		tail < max - start &&
		before[before.length - 1 - tail] === after[after.length - 1 - tail]
	)
		tail++;
	return { start, oldEnd: before.length - tail, newEnd: after.length - tail };
}

/** Where an offset in `before` lands in `after`, or null when the change covers it */
export function mapOffset(
	before: string,
	after: string,
	offset: number,
): number | null {
	const { start, oldEnd, newEnd } = diffSpan(before, after);
	if (offset < start) return offset;
	if (offset >= oldEnd) return offset + newEnd - oldEnd;
	return null;
}
