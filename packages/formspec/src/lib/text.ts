// StaticText logic: word wrapping (updateText) and text placement (draw).
import { type FontMetrics, textDimension } from './font';

export type Align = 'start' | 'center' | 'font-center' | 'end';

export interface TextRect {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
}

/** C++ int division, truncating toward zero */
const idiv = (a: number, b: number) => Math.trunc(a / b);

/** Top-left where StaticText::draw starts the text block for the given alignment */
export function textOrigin(
	font: FontMetrics,
	text: string,
	rect: TextRect,
	halign: Align,
	valign: Align,
): { x: number; y: number } {
	const dim = textDimension(font, text);
	let x = rect.x1;
	let y = rect.y1;
	if (valign === 'center') y = idiv(rect.y1 + rect.y2, 2) - idiv(dim.height, 2);
	else if (valign === 'font-center')
		y = rect.y1 + idiv(rect.y2 - rect.y1 - dim.height, 2);
	else if (valign === 'end') y = rect.y2 - dim.height;
	if (halign === 'center') x = idiv(rect.x1 + rect.x2, 2) - idiv(dim.width, 2);
	else if (halign === 'end') x = rect.x2 - dim.width;
	return { x, y };
}

const SOFT_HYPHEN = String.fromCharCode(0xad);

/** StaticText::updateText with word wrap, left-to-right: returns the text with breaks inserted */
export function wrapText(
	font: FontMetrics,
	text: string,
	width: number,
): string {
	const chars = Array.from(text);
	const out: string[] = [];
	const addLine = (l: string) => out.push(l);
	const w = (s: string) => textDimension(font, s).width;
	let line = '';
	let word = '';
	let whitespace = '';
	let length = 0;

	for (let i = 0; i < chars.length; i++) {
		let c = chars[i];
		let lineBreak = false;
		if (c === '\r' || c === '\n') {
			lineBreak = true;
			c = '\0';
		}
		const isWhitespace = c === ' ' || c === '\0';
		if (!isWhitespace) word += c;

		if (isWhitespace || i === chars.length - 1) {
			if (word) {
				const whiteLength = w(whitespace);
				const wordLength = w(word);
				if (wordLength > width) {
					const where = word.indexOf(SOFT_HYPHEN);
					if (where !== -1) {
						const second = word.slice(where);
						addLine(`${line}${word.slice(0, where)}-`);
						length = w(second);
						line = second;
					} else {
						if (length) addLine(line);
						length = wordLength;
						line = word;
					}
				} else if (length && length + wordLength + whiteLength > width) {
					addLine(line);
					length = wordLength;
					line = word;
				} else {
					line += whitespace + word;
					length += whiteLength + wordLength;
				}
				word = '';
				whitespace = '';
			}
			if (isWhitespace && c !== '\0') whitespace += c;
			if (lineBreak) {
				addLine(line + whitespace + word);
				line = '';
				word = '';
				whitespace = '';
				length = 0;
			}
		}
	}
	addLine(line + whitespace + word);
	// BrokenText starts empty, so a leading empty line adds no break
	let broken = '';
	for (const l of out) broken = broken ? `${broken}\n${l}` : `${broken}${l}`;
	return broken;
}

/** CGUIEditBox::breakText with word wrap and multi-line: the lines of a textarea, `width` being the room for text */
export function breakEditText(
	font: FontMetrics,
	text: string,
	width: number,
): string[] {
	const chars = Array.from(text.replace(/\r\n?/g, '\n'));
	const w = (s: string) => textDimension(font, s).width;
	const lines: string[] = [];
	let line = '';
	let word = '';
	let whitespace = '';
	let length = 0;

	for (let i = 0; i < chars.length; i++) {
		let c = chars[i];
		const lineBreak = c === '\n';
		if (lineBreak) c = '';
		// The last character always lands here, so it joins the line as whitespace
		if (c === ' ' || c === '' || i === chars.length - 1) {
			const whiteLength = w(whitespace);
			const wordLength = w(word);
			if (length + wordLength + whiteLength > width && line.length > 0) {
				length = wordLength;
				lines.push(line);
				line = word;
			} else {
				line += whitespace + word;
				length += whiteLength + wordLength;
			}
			word = '';
			whitespace = c;
			if (lineBreak) {
				lines.push(line + whitespace);
				line = '';
				whitespace = '';
				length = 0;
			}
		} else {
			word += c;
		}
	}
	lines.push(line + whitespace + word);
	return lines;
}
