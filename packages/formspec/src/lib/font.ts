// Text metrics as CGUITTFont computes them, from the FreeType table in fonts/ (scripts/font-metrics).
import arimoJson from './fonts/arimo-regular.json';

interface SizeTable {
	ascender: number;
	height: number;
	/** Advance per codepoint from firstCodepoint, -1 when the font has no glyph */
	advances: number[];
	/** Flat [prev, cur, x, ...] */
	kerning: number[];
}

interface FontTable {
	family: string;
	freetype: string;
	firstCodepoint: number;
	sizes: Record<string, SizeTable>;
}

const ARIMO = arimoJson as FontTable;

/** hhea metrics of Arimo-Regular, for sizes outside the table */
const ARIMO_UPEM = 2048;
const ARIMO_ASCENT = 1854;
const ARIMO_LINE = 1854 + 434 + 67;

/** Measures one character in px, used where the table has no entry */
export type MeasureChar = (ch: string, size: number) => number;

export interface FontMetrics {
	size: number;
	ascender: number;
	/** getLineHeight(): FreeType height + 1 */
	lineHeight: number;
	advance(cp: number): number;
	kerning(prev: number, cur: number): number;
}

export interface Glyph {
	ch: string;
	/** Pen position: top-left of the line box; the baseline is y + ascender */
	x: number;
	y: number;
}

export interface Box {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
}

const cache = new Map<string, FontMetrics>();

/** Pixel size used by FontEngine::initFont for the default 16px font */
export function fontPixelSize(
	baseSize: number,
	density: number,
	guiScaling: number,
): number {
	const f = Math.fround;
	const size = f(f(baseSize * f(density)) * f(guiScaling));
	return Math.trunc(Math.min(Math.max(size, 1), 500));
}

export function getFont(size: number, measure?: MeasureChar): FontMetrics {
	const key = `${size}:${measure ? 'm' : ''}`;
	let font = cache.get(key);
	if (!font) {
		font = makeFont(size, measure);
		cache.set(key, font);
	}
	return font;
}

function makeFont(size: number, measure?: MeasureChar): FontMetrics {
	const table = ARIMO.sizes[String(size)];
	const first = ARIMO.firstCodepoint;
	const fallback = (cp: number) => {
		if (measure) return Math.round(measure(String.fromCodePoint(cp), size));
		return Math.round(size * 0.5);
	};
	if (!table) {
		return {
			size,
			ascender: Math.ceil((ARIMO_ASCENT * size) / ARIMO_UPEM),
			lineHeight: Math.round((ARIMO_LINE * size) / ARIMO_UPEM) + 1,
			advance: fallback,
			kerning: () => 0,
		};
	}
	const kern = new Map<number, number>();
	for (let i = 0; i < table.kerning.length; i += 3) {
		kern.set(
			table.kerning[i] * 0x10000 + table.kerning[i + 1],
			table.kerning[i + 2],
		);
	}
	return {
		size,
		ascender: table.ascender,
		lineHeight: table.height + 1,
		advance(cp) {
			const adv = table.advances[cp - first];
			return adv === undefined || adv < 0 ? fallback(cp) : adv;
		},
		kerning(prev, cur) {
			if (prev === 0 || cur === 0) return 0;
			return kern.get(prev * 0x10000 + cur) ?? 0;
		},
	};
}

function codepoints(text: string): number[] {
	return Array.from(text, (c) => c.codePointAt(0) ?? 0);
}

/** Splits like CGUITTFont: \r\n, \r and \n all break lines */
function lines(text: string): string[] {
	return text.split(/\r\n|\r|\n/);
}

/** CGUITTFont::getDimension */
export function textDimension(
	font: FontMetrics,
	text: string,
): { width: number; height: number } {
	let width = 0;
	const all = lines(text);
	for (const line of all) {
		let w = 0;
		let prev = 0;
		for (const cp of codepoints(line)) {
			w += font.kerning(prev, cp);
			w += font.advance(cp);
			prev = cp;
		}
		width = Math.max(width, w);
	}
	return { width, height: font.lineHeight * all.length };
}

function overlaps(a: Box, b: Box): boolean {
	return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

/**
 * CGUITTFont::draw pen walk from the top-left of `origin`. Spaces and fully clipped
 * characters are skipped before kerning is applied, as in the engine.
 */
export function placeGlyphs(
	font: FontMetrics,
	text: string,
	x: number,
	y: number,
	clip?: Box,
): Glyph[] {
	const out: Glyph[] = [];
	let penY = y;
	for (const line of lines(text)) {
		let penX = x;
		let prev = 0;
		for (const cp of codepoints(line)) {
			const width = font.advance(cp);
			const clipped =
				clip &&
				!overlaps(
					{ x1: penX, y1: penY, x2: penX + width, y2: penY + font.lineHeight },
					clip,
				);
			if (cp !== 32 && !clipped) {
				penX += font.kerning(prev, cp);
				out.push({ ch: String.fromCodePoint(cp), x: penX, y: penY });
			}
			penX += width;
			prev = cp;
		}
		penY += font.lineHeight;
	}
	return out;
}

export const FONT_INFO = { family: ARIMO.family, freetype: ARIMO.freetype };
