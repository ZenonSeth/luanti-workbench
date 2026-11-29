// Pixel rects for a parsed formspec, ported from regenerateGui, calculateImgsize and the parse* rect code.
// Math.fround marks where the engine computes in f32; Math.trunc is its float -> int conversion.
import { type Color, parseColor } from './color';
import type { ResizeSide } from './edit';
import {
	type FontMetrics,
	fontPixelSize,
	getFont,
	type MeasureChar,
	textDimension,
} from './font';
import {
	type AreaTooltip,
	type ButtonElement,
	type Element,
	type Formspec,
	isButtonElement,
	type LabelElement,
} from './parse';
import {
	DEFAULT_FONT_SIZE,
	FORM_BGCOLOR,
	TOOLTIP_BGCOLOR,
	TOOLTIP_TEXT,
} from './skin';
import { type Align, textOrigin, wrapText } from './text';
import { isYes } from './tokenize';

const f = Math.fround;

export interface Screen {
	/** Window size in px */
	width: number;
	height: number;
	/** gui_scaling setting */
	guiScaling: number;
	/** RenderingEngine::getDisplayDensity(): monitor dpi / 96 * display_density_factor */
	density: number;
}

/** Irrlicht rect: lower-right corner exclusive */
export interface Rect {
	x1: number;
	y1: number;
	x2: number;
	y2: number;
}

export interface ButtonLayout {
	kind: 'button';
	element: ButtonElement;
	rect: Rect;
	clip: Rect;
}

/** One StaticText: the text is already broken into lines */
export interface TextBlock {
	rect: Rect;
	clip: Rect;
	text: string;
	halign: Align;
	valign: Align;
}

export interface LabelLayout {
	kind: 'label';
	element: LabelElement;
	/** Bounds of all blocks, for hit testing */
	rect: Rect;
	blocks: TextBlock[];
}

export interface TooltipSpec {
	text: string;
	bgcolor: Color;
	fontcolor: Color;
}

export interface AreaTooltipLayout {
	kind: 'tooltip';
	element: AreaTooltip;
	rect: Rect;
	clip: Rect;
	bgcolor: Color;
	fontcolor: Color;
}

export type ElementLayout = ButtonLayout | LabelLayout | AreaTooltipLayout;

export interface Layout {
	screen: Screen;
	imgsize: number;
	/** m_btn_height: used for tooltip padding and pointer offset */
	btnHeight: number;
	font: FontMetrics;
	form: Rect;
	formBg: Color | null;
	fullscreenBg: Color | null;
	/** Last tooltip[name;...] per element name */
	nameTooltips: Record<string, TooltipSpec>;
	/** Parallel to formspec.elements; null for elements that are not drawn */
	elements: (ElementLayout | null)[];
	/** Element indices in the order the engine draws them */
	drawOrder: number[];
}

export const DEFAULT_POSITION = { x: 0.5, y: 0.5 };
export const DEFAULT_ANCHOR = { x: 0.5, y: 0.5 };
export const DEFAULT_PADDING = { x: 0.05, y: 0.05 };
/** formspec_fullscreen_bg_opacity / _color defaults */
export const DEFAULT_FULLSCREEN_BG: Color = { r: 0, g: 0, b: 0, a: 140 };

export function intersect(a: Rect, b: Rect): Rect {
	const r = {
		x1: Math.max(a.x1, b.x1),
		y1: Math.max(a.y1, b.y1),
		x2: Math.min(a.x2, b.x2),
		y2: Math.min(a.y2, b.y2),
	};
	if (r.x2 < r.x1) r.x2 = r.x1;
	if (r.y2 < r.y1) r.y2 = r.y1;
	return r;
}

/** getFixedImgsize */
function fixedImgsize(dpi: number, guiScaling: number): number {
	return 0.5555 * dpi * guiScaling;
}

/** calculateImgsize for real_coordinates; `locked` is size[...,true] */
export function calculateImgsize(
	screen: { width: number; height: number },
	invsize: { w: number; h: number },
	padding: { x: number; y: number },
	density: number,
	guiScalingSetting: number,
	locked = false,
): number {
	const dpi = f(f(density) * 96);
	const guiScaling = Math.min(Math.max(f(guiScalingSetting), 0.5), 42);
	if (locked) return fixedImgsize(dpi, guiScaling);

	const paddedX = f(f(screen.width) * f(1 - f(f(padding.x) * 2)));
	const paddedY = f(f(screen.height) * f(1 - f(f(padding.y) * 2)));
	const fitX = f(paddedX / f(invsize.w));
	const fitY = f(paddedY / f(invsize.h));

	// getImgsize: integer division of the smaller padded side by 15
	const minDim = Math.min(Math.trunc(paddedX), Math.trunc(paddedY));
	const prefer = Math.max(
		Math.trunc(minDim / 15) * guiScaling,
		fixedImgsize(dpi, guiScaling),
	);
	return Math.min(prefer, Math.min(fitX, fitY));
}

/** `clip` is the form's clipping rect: the form rect inside the screen */
function layoutButton(
	el: ButtonElement,
	imgsize: number,
	form: Rect,
	clip: Rect,
): ButtonLayout {
	const x = Math.trunc(f(f(el.x) * imgsize));
	const y = Math.trunc(f(f(el.y) * imgsize));
	const w = Math.trunc(f(f(el.w) * imgsize));
	const h = Math.trunc(f(f(el.h) * imgsize));
	const rect = {
		x1: form.x1 + x,
		y1: form.y1 + y,
		x2: form.x1 + x + w,
		y2: form.y1 + y + h,
	};
	return { kind: 'button', element: el, rect, clip: intersect(rect, clip) };
}

function resolveTooltipColors(el: { bgcolor?: string; fontcolor?: string }): {
	bgcolor: Color;
	fontcolor: Color;
} {
	return {
		bgcolor: (el.bgcolor && parseColor(el.bgcolor)) || TOOLTIP_BGCOLOR,
		fontcolor: (el.fontcolor && parseColor(el.fontcolor)) || TOOLTIP_TEXT,
	};
}

function layoutAreaTooltip(
	el: AreaTooltip,
	imgsize: number,
	form: Rect,
	clip: Rect,
): AreaTooltipLayout {
	const x = Math.trunc(f(f(el.x) * imgsize));
	const y = Math.trunc(f(f(el.y) * imgsize));
	const w = Math.trunc(f(f(el.w) * imgsize));
	const h = Math.trunc(f(f(el.h) * imgsize));
	const rect = {
		x1: form.x1 + x,
		y1: form.y1 + y,
		x2: form.x1 + x + w,
		y2: form.y1 + y + h,
	};
	return {
		kind: 'tooltip',
		element: el,
		rect,
		clip: intersect(rect, clip),
		...resolveTooltipColors(el),
	};
}

/** EnrichedString::getNextLine loop: split on '\n', no line after a trailing break */
export function labelLines(text: string): string[] {
	const lines: string[] = [];
	let pos = 0;
	while (pos < text.length) {
		let nl = text.indexOf('\n', pos);
		if (nl === -1) nl = text.length;
		lines.push(text.slice(pos, nl));
		pos = nl + 1;
	}
	return lines;
}

function layoutLabel(
	el: LabelElement,
	imgsize: number,
	font: FontMetrics,
	form: Rect,
	clip: Rect,
): LabelLayout {
	const x = form.x1 + Math.trunc(f(f(el.x) * imgsize));
	const y = Math.trunc(f(f(el.y) * imgsize));
	const w = el.w === undefined ? 0 : Math.trunc(f(f(el.w) * imgsize));
	const h = el.h === undefined ? 0 : Math.trunc(f(f(el.h) * imgsize));
	const blocks: TextBlock[] = [];

	if (w === 0 && h === 0) {
		// Each line is its own label, Y is the center of the first line, lines 1/2 imgsize apart
		labelLines(el.text).forEach((line, i) => {
			const offset = f(f(imgsize / -2) + f(f(imgsize * i) / 2));
			const y1 = form.y1 + Math.trunc(f(y + offset));
			const rect = {
				x1: x,
				y1,
				x2: x + textDimension(font, line).width,
				y2: y1 + imgsize,
			};
			blocks.push({
				rect,
				clip: intersect(rect, clip),
				text: line,
				halign: 'start',
				valign: 'center',
			});
		});
	} else {
		const rect = { x1: x, y1: form.y1 + y, x2: x + w, y2: form.y1 + y + h };
		blocks.push({
			rect,
			clip: intersect(rect, clip),
			text: wrapText(font, el.text, w),
			halign: 'start',
			valign: 'start',
		});
	}

	const rect = blocks.length
		? {
				x1: Math.min(...blocks.map((b) => b.rect.x1)),
				y1: Math.min(...blocks.map((b) => b.rect.y1)),
				x2: Math.max(...blocks.map((b) => b.rect.x2)),
				y2: Math.max(...blocks.map((b) => b.rect.y2)),
			}
		: { x1: x, y1: form.y1 + y, x2: x, y2: form.y1 + y };
	return { kind: 'label', element: el, rect, blocks };
}

/** legacySortElements priorities for formspec_version < 3 */
function legacyPriority(el: Element): number {
	return el.type === 'label' ? 4 : 0;
}

function bgcolorState(
	elements: Element[],
	version: number,
	fullscreenDefault: Color,
) {
	let formBg: Color = FORM_BGCOLOR;
	let fullscreenBg = fullscreenDefault;
	let nonFullscreen = true;
	let fullscreen = false;
	for (const el of elements) {
		if (el.type !== 'bgcolor') continue;
		if (el.color) formBg = parseColor(el.color) ?? formBg;
		if (el.fullscreen !== undefined) {
			if (el.fullscreen === 'both') {
				nonFullscreen = true;
				fullscreen = true;
			} else if (el.fullscreen === 'neither') {
				nonFullscreen = false;
				fullscreen = false;
			} else if (el.fullscreen !== '' || version < 3) {
				fullscreen = isYes(el.fullscreen);
				nonFullscreen = !fullscreen;
			}
		}
		if (el.fbgcolor) fullscreenBg = parseColor(el.fbgcolor) ?? fullscreenBg;
	}
	return {
		formBg: nonFullscreen ? formBg : null,
		fullscreenBg: fullscreen ? fullscreenBg : null,
	};
}

export interface LayoutOptions {
	/** Fullscreen bg from formspec_fullscreen_bg_opacity / _color */
	fullscreenBg?: Color;
	measure?: MeasureChar;
}

export function layoutFormspec(
	fs: Formspec,
	screen: Screen,
	options: LayoutOptions = {},
): Layout {
	const { header } = fs;
	const position = header.position ?? DEFAULT_POSITION;
	const anchor = header.anchor ?? DEFAULT_ANCHOR;
	const padding = header.padding ?? DEFAULT_PADDING;
	const font = getFont(
		fontPixelSize(DEFAULT_FONT_SIZE, screen.density, screen.guiScaling),
		options.measure,
	);

	let imgsize: number;
	let btnHeight: number;
	let form: Rect;
	const sx = Math.trunc(f(f(screen.width) * f(position.x)));
	const sy = Math.trunc(f(f(screen.height) * f(position.y)));
	if (header.size) {
		const locked = header.size.fixed;
		// Locked forms are laid out on 800x600 and then centered
		const area = locked ? { width: 800, height: 600 } : screen;
		const offX =
			locked && screen.width > 800 ? Math.trunc((screen.width - 800) / 2) : 0;
		const offY =
			locked && screen.height > 600 ? Math.trunc((screen.height - 600) / 2) : 0;
		const useImgsize = calculateImgsize(
			area,
			header.size,
			padding,
			screen.density,
			screen.guiScaling,
			locked,
		);
		imgsize = Math.trunc(useImgsize);
		btnHeight = Math.trunc(((useImgsize * 15) / 13) * 0.35);
		const w = Math.trunc(f(f(header.size.w) * imgsize));
		const h = Math.trunc(f(f(header.size.h) * imgsize));
		const ax = Math.trunc(f(f(area.width) * f(position.x)));
		const ay = Math.trunc(f(f(area.height) * f(position.y)));
		form = {
			x1: ax - Math.trunc(f(f(anchor.x) * w)) + offX,
			y1: ay - Math.trunc(f(f(anchor.y) * h)) + offY,
			x2: ax + Math.trunc((1 - f(anchor.x)) * w) + offX,
			y2: ay + Math.trunc((1 - f(anchor.y)) * h) + offY,
		};
	} else {
		// No size[]: the engine uses a 580x300 placeholder rect
		imgsize = Math.trunc(
			calculateImgsize(
				screen,
				{ w: 0, h: 0 },
				padding,
				screen.density,
				screen.guiScaling,
			),
		);
		btnHeight = Math.trunc(font.lineHeight * 0.875);
		form = {
			x1: sx - Math.trunc(f(anchor.x) * 580),
			y1: sy - Math.trunc(f(anchor.y) * 300),
			x2: sx + Math.trunc((1 - f(anchor.x)) * 580),
			y2: sy + Math.trunc((1 - f(anchor.y)) * 300),
		};
	}

	const formClip = intersect(form, {
		x1: 0,
		y1: 0,
		x2: screen.width,
		y2: screen.height,
	});
	const nameTooltips: Record<string, TooltipSpec> = {};
	const elements = fs.elements.map((el) => {
		if (isButtonElement(el)) return layoutButton(el, imgsize, form, formClip);
		if (el.type === 'label')
			return layoutLabel(el, imgsize, font, form, formClip);
		if (el.type === 'tooltip') {
			if (el.mode === 'area')
				return layoutAreaTooltip(el, imgsize, form, formClip);
			nameTooltips[el.name] = {
				text: el.text,
				...resolveTooltipColors(el),
			};
		}
		return null;
	});

	const drawOrder = fs.elements.map((_, i) => i);
	if (header.version < 3) {
		// Array.prototype.sort is stable, like std::stable_sort
		drawOrder.sort(
			(a, b) => legacyPriority(fs.elements[a]) - legacyPriority(fs.elements[b]),
		);
	}

	const bg = bgcolorState(
		fs.elements,
		header.version,
		options.fullscreenBg ?? DEFAULT_FULLSCREEN_BG,
	);
	return {
		screen,
		imgsize,
		btnHeight,
		font,
		form,
		...bg,
		nameTooltips,
		elements,
		drawOrder,
	};
}

/** rect::isPointInside, which includes the lower-right edge */
function pointInside(r: Rect, x: number, y: number): boolean {
	return r.x1 <= x && r.y1 <= y && r.x2 >= x && r.y2 >= y;
}

/**
 * getElementFromPoint: the topmost element whose clip rect holds the point, by index.
 * Labels are skipped: the engine keeps them (and images) invisible except while drawing.
 */
export function elementAt(layout: Layout, x: number, y: number): number | null {
	for (let k = layout.drawOrder.length - 1; k >= 0; k--) {
		const i = layout.drawOrder[k];
		const el = layout.elements[i];
		if (el?.kind === 'button' && pointInside(el.clip, x, y)) return i;
	}
	return null;
}

const isEmpty = (r: Rect) => r.x2 <= r.x1 || r.y2 <= r.y1;

/**
 * Tooltip shown at pointer (x, y), following GUIFormSpecMenu::drawMenu precedence:
 * a hovered element's name tooltip wins over an area tooltip.
 */
export function tooltipAt(
	layout: Layout,
	x: number,
	y: number,
): TooltipSpec | null {
	const hovered = elementAt(layout, x, y);
	if (hovered !== null) {
		const el = layout.elements[hovered];
		if (el?.kind === 'button' && el.element.name) {
			const spec = layout.nameTooltips[el.element.name];
			if (spec?.text) return spec;
		}
	}
	for (const el of layout.elements) {
		if (
			el?.kind === 'tooltip' &&
			!isEmpty(el.clip) &&
			pointInside(el.clip, x, y) &&
			el.element.text
		) {
			return {
				text: el.element.text,
				bgcolor: el.bgcolor,
				fontcolor: el.fontcolor,
			};
		}
	}
	return null;
}

/** GUIFormSpecMenu::showTooltip + positionTooltip (mouse) */
export function tooltipRect(
	layout: Layout,
	text: string,
	x: number,
	y: number,
): Rect {
	const dim = textDimension(layout.font, text);
	const w = dim.width + layout.btnHeight;
	const h = dim.height + 5;
	let tx = x + layout.btnHeight;
	let ty = y + layout.btnHeight;
	const txAlt = layout.screen.width - w - layout.btnHeight;
	const tyAlt = layout.screen.height - h - layout.btnHeight;
	const collision = (txAlt < tx ? 1 : 0) + 2 * (tyAlt < ty ? 1 : 0);
	if (collision === 1) {
		tx = txAlt;
	} else if (collision === 2) {
		ty = tyAlt;
	} else if (collision === 3) {
		tx = txAlt;
		ty = layout.screen.height - 2 * h - layout.btnHeight;
	}
	return { x1: tx, y1: ty, x2: tx + w, y2: ty + h };
}

/** The box the editor grabs an element by: a button's visible part, a label's drawn text, or its area */
export function editBox(layout: Layout, i: number): Rect | null {
	const el = layout.elements[i];
	if (!el) return null;
	if (el.kind === 'button' || el.kind === 'tooltip')
		return isEmpty(el.clip) ? null : el.clip;
	const boxes = el.blocks
		.map((b) => {
			if (b.valign !== 'center') return b.clip;
			const o = textOrigin(layout.font, b.text, b.rect, b.halign, b.valign);
			const dim = textDimension(layout.font, b.text);
			return intersect(
				{ x1: o.x, y1: o.y, x2: o.x + dim.width, y2: o.y + dim.height },
				b.clip,
			);
		})
		.filter((r) => !isEmpty(r));
	if (!boxes.length) return null;
	return {
		x1: Math.min(...boxes.map((r) => r.x1)),
		y1: Math.min(...boxes.map((r) => r.y1)),
		x2: Math.max(...boxes.map((r) => r.x2)),
		y2: Math.max(...boxes.map((r) => r.y2)),
	};
}

/** The topmost drawn element whose edit box holds the point, labels included */
export function editElementAt(
	layout: Layout,
	x: number,
	y: number,
	exclude?: ReadonlySet<number>,
): number | null {
	for (let k = layout.drawOrder.length - 1; k >= 0; k--) {
		const i = layout.drawOrder[k];
		if (exclude?.has(i)) continue;
		const box = editBox(layout, i);
		if (box && pointInside(box, x, y)) return i;
	}
	return null;
}

export interface AlignedSide {
	index: number;
	rect: Rect;
	side: ResizeSide;
}

const ALL_SIDES: readonly ResizeSide[] = ['n', 'e', 's', 'w'];

function sideCoord(r: Rect, side: ResizeSide): number {
	switch (side) {
		case 'n':
			return r.y1;
		case 'e':
			return r.x2;
		case 's':
			return r.y2;
		case 'w':
			return r.x1;
	}
}

function parallelSides(side: ResizeSide): readonly [ResizeSide, ResizeSide] {
	return side === 'n' || side === 's' ? ['n', 's'] : ['w', 'e'];
}

/** Sides on other elements (and the matching side on `activeIndex`) aligned with the moved/resized element */
export function alignedSides(
	layout: Layout,
	activeIndex: number,
	activeSide: ResizeSide | null,
	exclude?: ReadonlySet<number>,
): AlignedSide[] {
	const activeBox = editBox(layout, activeIndex);
	if (!activeBox) return [];
	const checked = activeSide ? [activeSide] : ALL_SIDES;
	const result: AlignedSide[] = [];

	for (const side of checked) {
		const target = sideCoord(activeBox, side);
		const candidates = parallelSides(side);
		let matched = false;
		for (let i = 0; i < layout.elements.length; i++) {
			if (i === activeIndex || exclude?.has(i)) continue;
			const box = editBox(layout, i);
			if (!box) continue;
			for (const otherSide of candidates) {
				if (sideCoord(box, otherSide) === target) {
					result.push({ index: i, rect: box, side: otherSide });
					matched = true;
				}
			}
		}
		if (matched) {
			result.push({ index: activeIndex, rect: activeBox, side });
		}
	}
	return result;
}
