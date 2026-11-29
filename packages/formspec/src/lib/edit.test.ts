import { describe, expect, it } from 'vitest';
import {
	appendElementEdit,
	applyEdit,
	associatedTooltips,
	bgcolorEdit,
	duplicateNames,
	ELEMENT_DEFAULTS,
	elementEdit,
	elementRange,
	geomRange,
	headerEdit,
	mapOffset,
	mergeEdits,
	moveElementEdit,
	positionRange,
	resizeBox,
	snap,
} from './edit';
import { parseFormspec } from './parse';
import { formatNumber, serializeElement } from './serialize';

describe('snap', () => {
	it('rounds to the step, leaving float noise for formatNumber', () => {
		expect(formatNumber(snap(1.26, 0.1))).toBe('1.3');
		expect(formatNumber(snap(1.264, 0.01))).toBe('1.26');
		expect(formatNumber(snap(-0.04, 0.1))).toBe('0');
	});
});

describe('source ranges', () => {
	const src =
		'formspec_version[6]size[8,6]\n  button[ 1 ,2;3,1;b;Hi]\nlabel[4,5;a;b]';
	const { ranges } = parseFormspec(src);

	it('finds each element without the whitespace before it', () => {
		const [button, label] = ranges.map((r) => elementRange(src, r));
		expect(src.slice(button.start, button.end)).toBe('button[ 1 ,2;3,1;b;Hi]');
		expect(src.slice(label.start, label.end)).toBe('label[4,5;a;b]');
	});

	it('finds the X,Y argument, keeping the rest of the element as written', () => {
		const pos = positionRange(src, ranges[0]);
		if (!pos) throw new Error('no position');
		expect(src.slice(pos.start, pos.end)).toBe(' 1 ,2');
		const moved = `${src.slice(0, pos.start)}1.5,2.5${src.slice(pos.end)}`;
		expect(parseFormspec(moved).formspec.elements[0]).toMatchObject({
			x: 1.5,
			y: 2.5,
			label: 'Hi',
		});
	});

	it('finds the X,Y;W,H arguments, keeping the rest of the element as written', () => {
		const geom = geomRange(src, ranges[0]);
		if (!geom) throw new Error('no geom');
		expect(src.slice(geom.start, geom.end)).toBe(' 1 ,2;3,1');
		const resized = `${src.slice(0, geom.start)}0.5,1.5;4,1.2${src.slice(geom.end)}`;
		expect(parseFormspec(resized).formspec.elements[0]).toMatchObject({
			x: 0.5,
			y: 1.5,
			w: 4,
			h: 1.2,
			label: 'Hi',
		});
	});
});

describe('resizeBox', () => {
	const box = { x: 1, y: 2, w: 3, h: 1 };
	const fmt = (b: typeof box) => ({
		x: Number(formatNumber(b.x)),
		y: Number(formatNumber(b.y)),
		w: Number(formatNumber(b.w)),
		h: Number(formatNumber(b.h)),
	});

	it('resizes east and south edges and clamps to step', () => {
		expect(fmt(resizeBox(box, 'e', 0.44, 0, 0.1))).toEqual({
			x: 1,
			y: 2,
			w: 3.4,
			h: 1,
		});
		expect(fmt(resizeBox(box, 's', 0, -5, 0.1))).toEqual({
			x: 1,
			y: 2,
			w: 3,
			h: 0.1,
		});
	});

	it('resizes west and north edges while anchoring the opposite edge', () => {
		expect(fmt(resizeBox(box, 'w', -0.5, 0, 0.1))).toEqual({
			x: 0.5,
			y: 2,
			w: 3.5,
			h: 1,
		});
		expect(fmt(resizeBox(box, 'w', 10, 0, 0.1))).toEqual({
			x: 3.9,
			y: 2,
			w: 0.1,
			h: 1,
		});
		expect(fmt(resizeBox(box, 'n', 0, 0.3, 0.1))).toEqual({
			x: 1,
			y: 2.3,
			w: 3,
			h: 0.7,
		});
		expect(fmt(resizeBox(box, 'n', 0, 5, 0.1))).toEqual({
			x: 1,
			y: 2.9,
			w: 3,
			h: 0.1,
		});
	});
});

describe('header edits', () => {
	const edit = (
		src: string,
		key: Parameters<typeof headerEdit>[2],
		text: string | null,
	) => {
		const e = headerEdit(src, parseFormspec(src), key, text);
		return e ? applyEdit(src, e) : src;
	};
	const multi =
		'formspec_version[6]\nsize[ 8, 6 ]\nanchor[0,0]\nbutton[1,1;2,1;a;A]';

	it('replaces an element, leaving the rest as written', () => {
		expect(edit(multi, 'size', 'size[10,7]')).toBe(
			'formspec_version[6]\nsize[10,7]\nanchor[0,0]\nbutton[1,1;2,1;a;A]',
		);
	});

	it('inserts a missing element after the ones the engine reads before it', () => {
		expect(edit(multi, 'position', 'position[0,0]')).toBe(
			'formspec_version[6]\nsize[ 8, 6 ]\nposition[0,0]\nanchor[0,0]\nbutton[1,1;2,1;a;A]',
		);
		expect(edit(multi, 'padding', 'padding[0,0]')).toBe(
			'formspec_version[6]\nsize[ 8, 6 ]\nanchor[0,0]\npadding[0,0]\nbutton[1,1;2,1;a;A]',
		);
	});

	it('puts formspec_version first, keeping a one-line source on one line', () => {
		expect(
			edit('  size[8,6]button[1,1;2,1;a;A]', 'version', 'formspec_version[6]'),
		).toBe('  formspec_version[6]size[8,6]button[1,1;2,1;a;A]');
		expect(edit('', 'size', 'size[8,6]')).toBe('size[8,6]');
	});

	it('removes an element with its line', () => {
		expect(edit(multi, 'anchor', null)).toBe(
			'formspec_version[6]\nsize[ 8, 6 ]\nbutton[1,1;2,1;a;A]',
		);
		expect(edit(multi, 'version', null)).toBe(
			'size[ 8, 6 ]\nanchor[0,0]\nbutton[1,1;2,1;a;A]',
		);
		expect(edit(multi, 'position', null)).toBe(multi);
	});

	it('round-trips through the parser', () => {
		const out = edit(multi, 'position', 'position[0.25,1]');
		expect(parseFormspec(out).formspec.header).toMatchObject({
			version: 6,
			size: { w: 8, h: 6 },
			position: { x: 0.25, y: 1 },
			anchor: { x: 0, y: 0 },
		});
	});
});

describe('bgcolor edits', () => {
	const edit = (src: string, text: string | null) => {
		const e = bgcolorEdit(src, parseFormspec(src), text);
		return e ? applyEdit(src, e) : src;
	};

	it('adds one after the header, changes the last one, removes it', () => {
		const src = 'formspec_version[6]\nsize[8,6]\nlabel[1,1;x]';
		const added = edit(src, 'bgcolor[#f00]');
		expect(added).toBe(
			'formspec_version[6]\nsize[8,6]\nbgcolor[#f00]\nlabel[1,1;x]',
		);
		expect(edit(`${added}bgcolor[#0f0]`, 'bgcolor[#00f;true]')).toBe(
			'formspec_version[6]\nsize[8,6]\nbgcolor[#f00]\nlabel[1,1;x]bgcolor[#00f;true]',
		);
		expect(edit(added, null)).toBe(src);
	});
});

describe('mapOffset', () => {
	const src = 'size[8,6]\nlabel[1,1;a]\nbutton[1,2;2,1;b;B]';
	const at = src.indexOf('button');

	it('follows an element when text before it changes', () => {
		expect(
			mapOffset(src, src.replace('label[1,1;a]', 'label[1,1;abc]'), at),
		).toBe(at + 2);
		expect(mapOffset(src, src.replace('size[8,6]', ''), at)).toBe(at - 9);
	});

	it('stays put when text after or inside it changes', () => {
		expect(mapOffset(src, `${src}\nlabel[0,0;z]`, at)).toBe(at);
		expect(mapOffset(src, src.replace('button[1,2', 'button[3,2'), at)).toBe(
			at,
		);
	});

	it('gives null when the change covers it', () => {
		expect(mapOffset(src, src.replace('\nbutton', '\nbutton_exit'), at)).toBe(
			at,
		);
		expect(
			mapOffset(src, src.replace('label[1,1;a]\nbutton', 'x'), at),
		).toBeNull();
	});
});

describe('elementEdit and moveElementEdit', () => {
	const src =
		'formspec_version[6]\nsize[8,6]\nbutton[1,1;2,1;a;A]\nlabel[1,3;Hello]\nbutton_exit[1,4;2,1;q;Quit]';

	it('replaces one element in place or removes it when null', () => {
		const e = elementEdit(
			src,
			parseFormspec(src),
			1,
			'label[1,3;2,1;Area label]',
		);
		if (!e) throw new Error('no edit');
		expect(applyEdit(src, e)).toBe(
			'formspec_version[6]\nsize[8,6]\nbutton[1,1;2,1;a;A]\nlabel[1,3;2,1;Area label]\nbutton_exit[1,4;2,1;q;Quit]',
		);
		const del = elementEdit(src, parseFormspec(src), 1, null);
		if (!del) throw new Error('no delete edit');
		expect(applyEdit(src, del)).toBe(
			'formspec_version[6]\nsize[8,6]\nbutton[1,1;2,1;a;A]\nbutton_exit[1,4;2,1;q;Quit]',
		);
	});

	it('reorders elements while preserving separators', () => {
		const down = moveElementEdit(src, parseFormspec(src), 0, 1);
		if (!down) throw new Error('no edit');
		const afterDown = applyEdit(src, down);
		expect(afterDown).toBe(
			'formspec_version[6]\nsize[8,6]\nlabel[1,3;Hello]\nbutton[1,1;2,1;a;A]\nbutton_exit[1,4;2,1;q;Quit]',
		);
		const up = moveElementEdit(afterDown, parseFormspec(afterDown), 2, 0);
		if (!up) throw new Error('no edit');
		expect(applyEdit(afterDown, up)).toBe(
			'formspec_version[6]\nsize[8,6]\nbutton_exit[1,4;2,1;q;Quit]\nlabel[1,3;Hello]\nbutton[1,1;2,1;a;A]',
		);
	});

	it('appends default elements at the bottom of the formspec', () => {
		const def = ELEMENT_DEFAULTS[0];
		const edit = appendElementEdit(
			src,
			parseFormspec(src),
			serializeElement(def.element),
		);
		expect(applyEdit(src, edit)).toBe(
			`${src}\nbutton[1,1;3,0.8;button;Button]`,
		);
		const emptyHeader = 'formspec_version[6]\nsize[8,6]';
		const labelDef = ELEMENT_DEFAULTS.find((d) => d.key === 'label');
		if (!labelDef) throw new Error('missing label default');
		const firstEdit = appendElementEdit(
			emptyHeader,
			parseFormspec(emptyHeader),
			serializeElement(labelDef.element),
		);
		expect(applyEdit(emptyHeader, firstEdit)).toBe(
			'formspec_version[6]\nsize[8,6]\nlabel[1,1;Label]',
		);
	});
});

describe('ELEMENT_DEFAULTS', () => {
	it('parses back to the element it was serialized from, with no diagnostics', () => {
		for (const def of ELEMENT_DEFAULTS) {
			const src = `formspec_version[6]\nsize[8,6]\n${serializeElement(def.element)}`;
			const { formspec, diagnostics } = parseFormspec(src);
			expect(diagnostics, def.key).toEqual([]);
			expect(formspec.elements, def.key).toEqual([def.element]);
		}
	});
});

describe('duplicateNames', () => {
	it('flags names shared by two or more elements and ignores tooltips and empty names', () => {
		const src = [
			'formspec_version[6]',
			'size[8,6]',
			'button[0,0;2,1;dup;A]',
			'button_url[0,1;2,1;dup;B;https://example.com]',
			'button_exit[0,2;2,1;uniq;E]',
			'button[0,3;2,1;;No name]',
			'button[0,4;2,1;;Also no name]',
			'tooltip[uniq;Does not conflict with button]',
		].join('\n');
		const { formspec } = parseFormspec(src);
		expect([...duplicateNames(formspec.elements)]).toEqual(['dup']);
	});
});

describe('associatedTooltips and mergeEdits', () => {
	it('links name tooltips to named elements, area tooltips to sized unnamed elements, and leaves orphans visible', () => {
		const src = [
			'formspec_version[6]',
			'size[10,8]',
			'button[0.5,0.5;2,1;b1;One]',
			'label[0.5,2;3,1;Area label]',
			'label[0.5,4;Point label]',
			'box[4,2;2,2;#fff4]',
			'checkbox[4,5;cb1;Check;true]',
			'tooltip[b1;Button tip]',
			'tooltip[cb1;Checkbox tip]',
			'tooltip[0.5,2;3,1;Label tip]',
			'tooltip[4,2;2,2;Box tip]',
			'tooltip[0.5,0.5;2,1;Standalone over button]',
			'tooltip[missing;Orphan tip]',
		].join('\n');
		const { formspec } = parseFormspec(src);
		const assoc = associatedTooltips(formspec.elements);
		expect(assoc.byOwner.get(0)).toBe(5);
		expect(assoc.byOwner.get(1)).toBe(7);
		expect(assoc.byOwner.has(2)).toBe(false);
		expect(assoc.byOwner.get(3)).toBe(8);
		expect(assoc.byOwner.get(4)).toBe(6);
		expect([...assoc.hidden].sort((a, b) => a - b)).toEqual([5, 6, 7, 8]);
	});

	it('links tooltips to textareas and textlists, by name or by area when nameless', () => {
		const src = [
			'formspec_version[6]',
			'size[10,8]',
			'textarea[0.5,0.5;3,2;notes;;Text]',
			'textarea[0.5,3;3,2;;;Read only]',
			'textlist[4,0.5;3,2;tl;A,B]',
			'tooltip[notes;Notes tip]',
			'tooltip[0.5,3;3,2;Read only tip]',
			'tooltip[tl;List tip]',
		].join('\n');
		const { formspec } = parseFormspec(src);
		const assoc = associatedTooltips(formspec.elements);
		expect(assoc.byOwner.get(0)).toBe(3);
		expect(assoc.byOwner.get(1)).toBe(4);
		expect(assoc.byOwner.get(2)).toBe(5);
	});

	it('merges non-overlapping edits into one enclosing SourceEdit', () => {
		const src = 'size[8,6]\nlabel[1,1;2,1;Hi]\ntooltip[1,1;2,1;Tip]';
		const parsed = parseFormspec(src);
		const e1 = elementEdit(src, parsed, 0, 'label[2,3;2,1;Hi]');
		const e2 = elementEdit(src, parsed, 1, 'tooltip[2,3;2,1;Tip]');
		if (!e1 || !e2) throw new Error('missing edits');
		const merged = mergeEdits(src, [e2, e1]);
		if (!merged) throw new Error('missing merged');
		expect(applyEdit(src, merged)).toBe(
			'size[8,6]\nlabel[2,3;2,1;Hi]\ntooltip[2,3;2,1;Tip]',
		);
	});
});
