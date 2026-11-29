import { describe, expect, it } from 'vitest';
import { textDimension } from './font';
import {
	alignedSides,
	calculateImgsize,
	editBox,
	editElementAt,
	elementAt,
	layoutFormspec,
	type Screen,
	tooltipAt,
	tooltipRect,
} from './layout';
import { parseFormspec } from './parse';

const screen = (
	width: number,
	height: number,
	guiScaling = 1,
	density = 1,
): Screen => ({
	width,
	height,
	guiScaling,
	density,
});

const pad = { x: 0.05, y: 0.05 };

describe('calculateImgsize', () => {
	it('uses the fixed 0.5555 inch size when the screen-based size is smaller', () => {
		// padded 1152x720: 720/15 = 48 < 0.5555*96 = 53.328
		expect(
			calculateImgsize({ width: 1280, height: 800 }, { w: 8, h: 6 }, pad, 1, 1),
		).toBeCloseTo(53.328, 5);
	});

	it('uses min(padded side)/15 on big screens, with integer division', () => {
		// padded 1728x972: 972/15 = 64 (64.8 truncated)
		expect(
			calculateImgsize(
				{ width: 1920, height: 1080 },
				{ w: 8, h: 6 },
				pad,
				1,
				1,
			),
		).toBe(64);
		expect(
			calculateImgsize(
				{ width: 1920, height: 1080 },
				{ w: 8, h: 6 },
				pad,
				1,
				1.5,
			),
		).toBe(96);
	});

	it('is limited by the space the form needs', () => {
		// fit: 720/20 = 36
		expect(
			calculateImgsize(
				{ width: 1280, height: 800 },
				{ w: 8, h: 20 },
				pad,
				1,
				1,
			),
		).toBe(36);
	});

	it('scales the fixed size with gui_scaling and density', () => {
		expect(
			calculateImgsize({ width: 1280, height: 800 }, { w: 8, h: 6 }, pad, 1, 2),
		).toBeCloseTo(106.656, 4);
		expect(
			calculateImgsize(
				{ width: 1280, height: 800 },
				{ w: 8, h: 6 },
				pad,
				1.5,
				1,
			),
		).toBeCloseTo(79.992, 3);
	});

	it('returns the fixed size for size[...,true]', () => {
		expect(
			calculateImgsize(
				{ width: 800, height: 600 },
				{ w: 30, h: 30 },
				pad,
				1,
				1,
				true,
			),
		).toBeCloseTo(53.328, 5);
	});
});

describe('layoutFormspec', () => {
	it('centers the form and places buttons in imgsize units', () => {
		const { formspec } = parseFormspec(
			'formspec_version[2]size[8,6]button[1,1;2,1;a;A]',
		);
		const l = layoutFormspec(formspec, screen(1280, 800));
		expect(l.imgsize).toBe(53);
		// 8*53 = 424, 6*53 = 318
		expect(l.form).toEqual({ x1: 428, y1: 241, x2: 852, y2: 559 });
		expect(l.elements[0]?.rect).toEqual({ x1: 481, y1: 294, x2: 587, y2: 347 });
		expect(l.font.size).toBe(16);
	});

	it('truncates fractional positions and sizes separately', () => {
		const { formspec } = parseFormspec(
			'formspec_version[2]size[8,6]button[0.3,0.7;1.55,0.8;a;A]',
		);
		const l = layoutFormspec(formspec, screen(1280, 800));
		// 0.3*53 = 15.9, 0.7*53 = 37.1, 1.55*53 = 82.15, 0.8*53 = 42.4
		expect(l.elements[0]?.rect).toEqual({ x1: 443, y1: 278, x2: 525, y2: 320 });
	});

	it('applies position and anchor', () => {
		const { formspec } = parseFormspec(
			'formspec_version[2]size[4,2]position[0,1]anchor[0,1]',
		);
		const l = layoutFormspec(formspec, screen(1280, 800));
		expect(l.form).toEqual({ x1: 0, y1: 800 - 106, x2: 212, y2: 800 });
	});

	it('lays out locked forms on 800x600 and centers them', () => {
		const { formspec } = parseFormspec('formspec_version[2]size[4,2,true]');
		const l = layoutFormspec(formspec, screen(1280, 800));
		// imgsize 53: 212x106 centered in 800x600, offset by (240, 100)
		expect(l.form).toEqual({
			x1: 240 + 294,
			y1: 100 + 247,
			x2: 240 + 506,
			y2: 100 + 353,
		});
	});

	it('clips buttons to the form', () => {
		const { formspec } = parseFormspec(
			'formspec_version[2]size[2,1]button[1.5,0;2,1;a;A]',
		);
		const l = layoutFormspec(formspec, screen(1280, 800));
		const b = l.elements[0];
		if (b?.kind !== 'button') throw new Error('not a button');
		expect(b.clip.x2).toBe(l.form.x2);
		expect(b.rect.x2).toBeGreaterThan(l.form.x2);
	});

	it('scales the font with gui_scaling and density', () => {
		const { formspec } = parseFormspec('formspec_version[2]size[2,1]');
		expect(layoutFormspec(formspec, screen(1280, 800, 2)).font.size).toBe(32);
		expect(layoutFormspec(formspec, screen(1280, 800, 1.3, 1)).font.size).toBe(
			20,
		);
	});

	it('follows bgcolor for the form and fullscreen backgrounds', () => {
		const bg = (s: string) => {
			const l = layoutFormspec(
				parseFormspec(`formspec_version[3]size[2,1]${s}`).formspec,
				screen(1280, 800),
			);
			return [l.formBg, l.fullscreenBg];
		};
		expect(bg('')).toEqual([{ r: 0, g: 0, b: 0, a: 140 }, null]);
		expect(bg('bgcolor[#f00;both;#00f8]')).toEqual([
			{ r: 255, g: 0, b: 0, a: 255 },
			{ r: 0, g: 0, b: 255, a: 136 },
		]);
		expect(bg('bgcolor[;true]')).toEqual([null, { r: 0, g: 0, b: 0, a: 140 }]);
		expect(bg('bgcolor[;neither]')).toEqual([null, null]);
	});
});

describe('labels', () => {
	const layout = (s: string, version = 2) =>
		layoutFormspec(
			parseFormspec(`formspec_version[${version}]size[8,6]${s}`).formspec,
			screen(1280, 800),
		);

	it('centers each line on Y, half an imgsize apart', () => {
		const { elements, font } = layout('label[1,1;Hello\nAV]');
		const l = elements[0];
		expect(l?.kind).toBe('label');
		if (l?.kind !== 'label') return;
		// form at (428, 241), imgsize 53: y = 53 - 26.5 = 26.5 -> 26, next line + 26.5 -> 53
		expect(l.blocks.map((b) => b.rect)).toEqual([
			{
				x1: 481,
				y1: 267,
				x2: 481 + textDimension(font, 'Hello').width,
				y2: 320,
			},
			{ x1: 481, y1: 294, x2: 481 + 21, y2: 347 },
		]);
		expect(l.blocks.map((b) => [b.text, b.halign, b.valign])).toEqual([
			['Hello', 'start', 'center'],
			['AV', 'start', 'center'],
		]);
	});

	it('makes no line after a trailing newline', () => {
		const l = layout('label[1,1;a\n]').elements[0];
		expect(l?.kind === 'label' && l.blocks.length).toBe(1);
	});

	it('wraps area labels inside their rect, aligned top-left', () => {
		const l = layout('label[1,1;1,1;AV AV AV]').elements[0];
		if (l?.kind !== 'label') throw new Error('not a label');
		expect(l.blocks).toHaveLength(1);
		expect(l.blocks[0].rect).toEqual({ x1: 481, y1: 294, x2: 534, y2: 347 });
		expect(l.blocks[0].text).toBe('AV AV\nAV');
		expect([l.blocks[0].halign, l.blocks[0].valign]).toEqual([
			'start',
			'start',
		]);
	});

	it('treats a zero area as a point label', () => {
		const l = layout('label[1,1;0,0;x]').elements[0];
		expect(l?.kind === 'label' && l.blocks[0].valign).toBe('center');
	});

	it('draws labels last before formspec_version 3, in document order after', () => {
		const s = 'label[1,1;a]button[1,1;2,1;b;B]label[2,2;c]button[3,3;1,1;d;D]';
		expect(layout(s, 2).drawOrder).toEqual([1, 3, 0, 2]);
		expect(layout(s, 3).drawOrder).toEqual([0, 1, 2, 3]);
	});
});

describe('elementAt', () => {
	const layout = (s: string, version = 3) =>
		layoutFormspec(
			parseFormspec(`formspec_version[${version}]size[8,6]${s}`).formspec,
			screen(1280, 800),
		);

	it('finds a button, including its lower-right edge', () => {
		// button[1,1;2,1] covers 481..587 x 294..347
		const l = layout('button[1,1;2,1;a;A]');
		expect(elementAt(l, 481, 294)).toBe(0);
		expect(elementAt(l, 587, 347)).toBe(0);
		expect(elementAt(l, 588, 300)).toBeNull();
	});

	it('returns the topmost button, following draw order', () => {
		const s = 'button[1,1;2,1;a;A]button[1.5,1;2,1;b;B]';
		expect(elementAt(layout(s), 540, 320)).toBe(1);
		expect(elementAt(layout(s), 500, 320)).toBe(0);
	});

	it('lets labels through to the button below, in both versions', () => {
		const s = 'button[1,1;2,1;a;A]label[1,1.5;covering]';
		expect(elementAt(layout(s, 3), 490, 320)).toBe(0);
		expect(elementAt(layout(s, 2), 490, 320)).toBe(0);
		expect(elementAt(layout('label[1,1.5;alone]'), 490, 320)).toBeNull();
	});

	it('uses the clip rect, so parts outside the form do not count', () => {
		const l = layout('button[7,1;2,1;a;A]');
		expect(elementAt(l, l.form.x2 - 1, 300)).toBe(0);
		expect(elementAt(l, l.form.x2 + 1, 300)).toBeNull();
	});
});

describe('editElementAt', () => {
	const layout = (s: string) =>
		layoutFormspec(
			parseFormspec(`formspec_version[6]size[8,6]${s}`).formspec,
			screen(1280, 800),
		);

	it('grabs a point label by its text, not the unit-high line box', () => {
		const l = layout('button[1,1;2,1;a;A]label[1,1.5;covering]');
		const box = editBox(l, 1);
		const block =
			l.elements[1]?.kind === 'label' ? l.elements[1].blocks[0] : null;
		expect(box && block).toBeTruthy();
		if (!box || !block) return;
		expect(box.y2 - box.y1).toBe(l.font.lineHeight);
		expect(box.x2 - box.x1).toBe(block.rect.x2 - block.rect.x1);
		expect(box.y1).toBeGreaterThan(block.rect.y1);
		expect(editElementAt(l, box.x1 + 1, box.y1 + 1)).toBe(1);
		expect(editElementAt(l, box.x1 + 1, box.y1 - 2)).toBe(0);
	});

	it('spans every line of a multi-line point label', () => {
		const l = layout('label[1,1;one\ntwo]');
		const box = editBox(l, 0);
		const el = l.elements[0];
		if (!box || el?.kind !== 'label') throw new Error('no label');
		expect(el.blocks).toHaveLength(2);
		expect(box.y2 - box.y1).toBeLessThan(el.rect.y2 - el.rect.y1);
		expect(box.y2).toBeGreaterThan(el.blocks[1].rect.y1);
	});

	it('grabs an area label by its area', () => {
		const l = layout('label[1,1;3,2;short]');
		const el = l.elements[0];
		if (el?.kind !== 'label') throw new Error('no label');
		expect(editBox(l, 0)).toEqual(el.blocks[0].clip);
	});

	it('finds nothing outside every element', () => {
		expect(editElementAt(layout('button[1,1;2,1;a;A]'), 10, 10)).toBeNull();
	});
});

describe('alignedSides', () => {
	const layout = (s: string) =>
		layoutFormspec(
			parseFormspec(`formspec_version[6]size[8,6]${s}`).formspec,
			screen(1280, 800),
		);

	it('finds matching and opposite parallel edges when moving', () => {
		// 0: x=1..3, y=1..2; 1: x=3..5, y=1..2
		const l = layout('button[1,1;2,1;a;A]button[3,1;2,1;b;B]');
		const matches = alignedSides(l, 0, null).map((m) => [m.index, m.side]);
		expect(matches).toEqual([
			[1, 'n'],
			[0, 'n'],
			[1, 'w'],
			[0, 'e'],
			[1, 's'],
			[0, 's'],
		]);
	});

	it('checks only the resized side when resizing', () => {
		const l = layout('button[1,1;2,1;a;A]button[3,1;2,1;b;B]');
		expect(alignedSides(l, 0, 'e').map((m) => [m.index, m.side])).toEqual([
			[1, 'w'],
			[0, 'e'],
		]);
		expect(alignedSides(l, 0, 'w')).toEqual([]);
	});

	it('returns empty when no sides align', () => {
		const l = layout('button[0.5,0.5;2,1;a;A]button[3,2;2,1;b;B]');
		expect(alignedSides(l, 0, null)).toEqual([]);
	});
});

describe('tooltips', () => {
	const layout = (s: string) =>
		layoutFormspec(
			parseFormspec(`formspec_version[6]size[12,8]${s}`).formspec,
			screen(1280, 800),
		);

	it('resolves name tooltips over area tooltips and uses default or custom colors', () => {
		const l = layout(
			'button[1,1;2,1;b1;One]tooltip[b1;On b1]tooltip[1,1;4,1;Area;#304050;#ffd27f]',
		);
		// Over b1: name tooltip wins
		const onBtn = tooltipAt(
			l,
			l.form.x1 + l.imgsize * 1.5,
			l.form.y1 + l.imgsize * 1.5,
		);
		expect(onBtn).toEqual({
			text: 'On b1',
			bgcolor: { r: 110, g: 130, b: 60, a: 255 },
			fontcolor: { r: 255, g: 255, b: 255, a: 255 },
		});
		// Right of b1, inside area tooltip: area tooltip shows with custom colors
		const onArea = tooltipAt(
			l,
			l.form.x1 + l.imgsize * 3.5,
			l.form.y1 + l.imgsize * 1.5,
		);
		expect(onArea).toEqual({
			text: 'Area',
			bgcolor: { r: 0x30, g: 0x40, b: 0x50, a: 255 },
			fontcolor: { r: 0xff, g: 0xd2, b: 0x7f, a: 255 },
		});
		// Outside both: null
		expect(tooltipAt(l, l.form.x1 + 5, l.form.y1 + 5)).toBeNull();
	});

	it('positions tooltip offset by btnHeight and clamps against screen edges', () => {
		const l = layout('button[1,1;2,1;b1;One]tooltip[b1;Tooltip on Two]');
		const r = tooltipRect(l, 'Tooltip on Two', 500, 300);
		expect(r.x1).toBe(500 + l.btnHeight);
		expect(r.y1).toBe(300 + l.btnHeight);
		expect(r.x2 - r.x1).toBe(
			textDimension(l.font, 'Tooltip on Two').width + l.btnHeight,
		);
		expect(r.y2 - r.y1).toBe(
			textDimension(l.font, 'Tooltip on Two').height + 5,
		);

		// Near bottom-right corner: collision === 3
		const corner = tooltipRect(l, 'Tooltip on Two', 1260, 790);
		const w = corner.x2 - corner.x1;
		const h = corner.y2 - corner.y1;
		expect(corner.x1).toBe(1280 - w - l.btnHeight);
		expect(corner.y1).toBe(800 - 2 * h - l.btnHeight);
	});
});

describe('vertlabel and box', () => {
	it('centers vertlabel on X with one character per line and clickthrough', () => {
		const { formspec } = parseFormspec(
			'formspec_version[6]size[8,6]button[1,0.5;2,2;b;B]vertlabel[2,0.5;Hi]',
		);
		const l = layoutFormspec(formspec, screen(1280, 800));
		const vl = l.elements[1];
		expect(vl?.kind).toBe('label');
		if (vl?.kind !== 'label') return;
		// X=2 -> 2*53 = 106, centered in imgsize (53): 106 - 26 = 80
		expect(vl.rect.x1).toBe(l.form.x1 + 106 - 26);
		expect(vl.rect.x2 - vl.rect.x1).toBe(53);
		expect(vl.blocks[0].text).toBe('H\ni\n');
		// vertlabel does not block button hover
		expect(elementAt(l, l.form.x1 + 106, l.form.y1 + 35)).toBe(0);
		// editBox covers only the 2 drawn lines
		const eb = editBox(l, 1);
		expect(eb && eb.y2 - eb.y1).toBe(2 * l.font.lineHeight);
	});

	it('applies default 0x8c alpha to hex box colors, sorts box behind buttons in v2, and keeps noclip in v2', () => {
		const v2 = layoutFormspec(
			parseFormspec(
				'formspec_version[2]size[4,4]button[1,1;2,1;b;B]box[1,1;5,1;#ff0000]',
			).formspec,
			screen(1280, 800),
		);
		expect(v2.drawOrder).toEqual([1, 0]);
		const boxV2 = v2.elements[1];
		expect(boxV2?.kind).toBe('box');
		if (boxV2?.kind !== 'box') return;
		expect(boxV2.color).toEqual({ r: 255, g: 0, b: 0, a: 0x8c });
		expect(boxV2.clip.x2).toBeGreaterThan(v2.form.x2);

		const v3 = layoutFormspec(
			parseFormspec(
				'formspec_version[3]size[4,4]button[1,1;2,1;b;B]box[1,1;5,1;red]',
			).formspec,
			screen(1280, 800),
		);
		expect(v3.drawOrder).toEqual([0, 1]);
		const boxV3 = v3.elements[1];
		if (boxV3?.kind !== 'box') return;
		expect(boxV3.color).toEqual({ r: 255, g: 0, b: 0, a: 255 });
		expect(boxV3.clip.x2).toBe(v3.form.x2);
	});
});

describe('fields and focus', () => {
	it('places label above named field, scrolls overflowing default to tail, and focuses first empty editbox', () => {
		const { formspec } = parseFormspec(
			'formspec_version[6]size[12,8]field[0.5,0.8;5,0.8;f1;Title;Hello]field[6.5,0.8;5,0.8;empty;;]field[6.5,2.4;5,0.8;long;;A default text that is much longer than the field is wide]',
		);
		const l = layoutFormspec(formspec, screen(1280, 800));
		// Second field ('empty') is the first empty editbox
		expect(l.initialFocus).toBe(1);

		const f1 = l.elements[0];
		expect(f1?.kind).toBe('field');
		if (f1?.kind !== 'field') return;
		expect(f1.editable).toBe(true);
		expect(f1.labelAbove?.rect.y2).toBe(f1.rect.y1);
		expect(f1.labelAbove?.rect.y1).toBe(f1.rect.y1 - l.font.lineHeight);

		const long = l.elements[2];
		if (long?.kind !== 'field') return;
		// Scrolled left so text + '_' fits inside FrameRect
		expect(long.text.rect.x1).toBeLessThan(long.rect.x1);
		expect(long.cursorX + textDimension(l.font, '_').width).toBe(
			long.rect.x2 - 3,
		);
	});

	it('honors set_focus before the target element and treats unnamed field as plain label', () => {
		const { formspec } = parseFormspec(
			'formspec_version[6]size[12,8]set_focus[btn;true]field[0.5,0.8;5,0.8;empty;;]field[0.5,2;5,0.8;;Read label;Ignored]button[6.5,6.7;3,0.8;btn;Button]',
		);
		const l = layoutFormspec(formspec, screen(1280, 800));
		expect(l.initialFocus).toBe(3);
		const unnamed = l.elements[2];
		if (unnamed?.kind !== 'field') return;
		expect(unnamed.editable).toBe(false);
		expect(unnamed.text.text).toBe('Read label');
	});
});

describe('checkboxes', () => {
	it('centers checkbox on Y and switches icon tier with effective scale', () => {
		const fs = parseFormspec(
			'formspec_version[6]size[12,8]checkbox[0.5,1.5;cb;Checked;true]',
		).formspec;
		const gs1 = layoutFormspec(fs, screen(1280, 800, 1, 1));
		const cb1 = gs1.elements[0];
		expect(cb1?.kind).toBe('checkbox');
		if (cb1?.kind !== 'checkbox') return;
		expect(cb1.boxRect.x2 - cb1.boxRect.x1).toBe(17);
		expect(cb1.icon).toBe('builtin');
		expect(cb1.label?.rect.x1).toBe(cb1.rect.x1 + 17 + 5);

		const gs2 = layoutFormspec(fs, screen(1280, 800, 2, 1));
		const cb2 = gs2.elements[0];
		if (cb2?.kind !== 'checkbox') return;
		expect(cb2.boxRect.x2 - cb2.boxRect.x1).toBe(34);
		expect(cb2.icon).toBe('16');

		const gs3 = layoutFormspec(fs, screen(1280, 800, 2.5, 1));
		const cb3 = gs3.elements[0];
		if (cb3?.kind !== 'checkbox') return;
		expect(cb3.icon).toBe('32');

		const gs4 = layoutFormspec(fs, screen(1280, 800, 4, 1));
		const cb4 = gs4.elements[0];
		if (cb4?.kind !== 'checkbox') return;
		expect(cb4.icon).toBe('64');
	});
});
