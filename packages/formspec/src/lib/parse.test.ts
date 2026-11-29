import { describe, expect, it } from 'vitest';
import { parseFormspec } from './parse';
import { serializeFormspec } from './serialize';

describe('parseFormspec header', () => {
	it('reads version and header elements in engine order', () => {
		const { formspec, diagnostics } = parseFormspec(
			'formspec_version[6]size[8,6,true]position[0.25,0.75]anchor[0,1]padding[0.1,0.2]no_prepend[]',
		);
		expect(formspec.header).toEqual({
			version: 6,
			size: { w: 8, h: 6, fixed: true },
			position: { x: 0.25, y: 0.75 },
			anchor: { x: 0, y: 1 },
			padding: { x: 0.1, y: 0.2 },
			noPrepend: true,
		});
		expect(formspec.elements).toEqual([]);
		expect(diagnostics).toEqual([]);
	});

	it('only accepts formspec_version first and with an untrimmed number', () => {
		expect(parseFormspec('formspec_version[3]').formspec.header.version).toBe(
			3,
		);
		expect(parseFormspec('formspec_version[ 3]').formspec.header.version).toBe(
			1,
		);
		const late = parseFormspec('size[1,1]formspec_version[3]');
		expect(late.formspec.header.version).toBe(1);
		expect(
			late.diagnostics.some((d) => d.message.includes('first element')),
		).toBe(true);
	});

	it('ignores header elements out of order', () => {
		const { formspec, diagnostics } = parseFormspec(
			'formspec_version[2]position[0,0]size[4,4]',
		);
		expect(formspec.header.position).toEqual({ x: 0, y: 0 });
		expect(formspec.header.size).toBeUndefined();
		expect(formspec.elements).toEqual([
			{ type: 'raw', name: 'size', body: '4,4' },
		]);
		expect(diagnostics[0].message).toContain('header elements must come first');
	});

	it('accepts whitespace between elements and clamps negative sizes', () => {
		const { formspec } = parseFormspec('formspec_version[2]\n  size[-1, 3]\n');
		expect(formspec.header.size).toEqual({ w: 0, h: 3, fixed: false });
	});

	it('warns about formspec_version below 2', () => {
		const { diagnostics } = parseFormspec('size[4,4]');
		expect(diagnostics.map((d) => d.message)).toContain(
			'formspec_version 2 or later is expected; the preview uses real coordinates',
		);
	});
});

describe('parseFormspec elements', () => {
	it('parses buttons with unescaped labels', () => {
		const { formspec, ranges } = parseFormspec(
			'formspec_version[2]size[4,4]button[0.5,1;2,0.8;ok;A\\;B\\]]',
		);
		expect(formspec.elements).toEqual([
			{ type: 'button', x: 0.5, y: 1, w: 2, h: 0.8, name: 'ok', label: 'A;B]' },
		]);
		const src = 'formspec_version[2]size[4,4]button[0.5,1;2,0.8;ok;A\\;B\\]]';
		expect(src.slice(ranges[0].start, ranges[0].end)).toBe(
			'button[0.5,1;2,0.8;ok;A\\;B\\]]',
		);
	});

	it('skips buttons with the wrong argument count but keeps them raw', () => {
		const { formspec, diagnostics } = parseFormspec(
			'formspec_version[2]size[4,4]button[1,1;2,1;ok]',
		);
		expect(formspec.elements).toEqual([
			{ type: 'raw', name: 'button', body: '1,1;2,1;ok' },
		]);
		expect(diagnostics[0].level).toBe('error');
	});

	it('allows extra arguments for formspec versions newer than the engine', () => {
		const { formspec } = parseFormspec(
			'formspec_version[99]size[4,4]button[1,1;2,1;ok;Ok;extra]',
		);
		expect(formspec.elements[0].type).toBe('button');
	});

	it('parses bgcolor and rejects the third argument before version 3', () => {
		expect(
			parseFormspec('formspec_version[3]size[1,1]bgcolor[#000;both;#fff]')
				.formspec.elements,
		).toEqual([
			{ type: 'bgcolor', color: '#000', fullscreen: 'both', fbgcolor: '#fff' },
		]);
		const v2 = parseFormspec(
			'formspec_version[2]size[1,1]bgcolor[#000;both;#fff]',
		);
		expect(v2.formspec.elements[0].type).toBe('raw');
		expect(v2.diagnostics[0].level).toBe('error');
	});

	it('parses button_url, button_url_exit, and button_key', () => {
		const { formspec, diagnostics } = parseFormspec(
			'formspec_version[6]size[8,6]button_url[1,1;3,0.8;docs;Docs;https://luanti.org]button_url_exit[1,2;3,0.8;site;Site;https://example.com]button_key[1,3;2,0.8;jump;KEY_SPACE]',
		);
		expect(diagnostics).toEqual([]);
		expect(formspec.elements).toEqual([
			{
				type: 'button_url',
				x: 1,
				y: 1,
				w: 3,
				h: 0.8,
				name: 'docs',
				label: 'Docs',
				url: 'https://luanti.org',
			},
			{
				type: 'button_url_exit',
				x: 1,
				y: 2,
				w: 3,
				h: 0.8,
				name: 'site',
				label: 'Site',
				url: 'https://example.com',
			},
			{
				type: 'button_key',
				x: 1,
				y: 3,
				w: 2,
				h: 0.8,
				name: 'jump',
				label: 'KEY_SPACE',
			},
		]);
		const missingUrl = parseFormspec(
			'formspec_version[6]size[8,6]button_url[1,1;3,0.8;docs;Docs]',
		);
		expect(missingUrl.formspec.elements[0].type).toBe('raw');
		expect(missingUrl.diagnostics[0].level).toBe('error');
	});

	it('parses name and area tooltips with optional colors and rejects invalid forms', () => {
		const ok = parseFormspec(
			'formspec_version[6]size[8,6]tooltip[b1;Hello\\;world]tooltip[0.5,2;4,2;Area;#304050;#ffd27f]',
		);
		expect(ok.diagnostics).toEqual([]);
		expect(ok.formspec.elements).toEqual([
			{ type: 'tooltip', mode: 'name', name: 'b1', text: 'Hello;world' },
			{
				type: 'tooltip',
				mode: 'area',
				x: 0.5,
				y: 2,
				w: 4,
				h: 2,
				text: 'Area',
				bgcolor: '#304050',
				fontcolor: '#ffd27f',
			},
		]);

		const badCount = parseFormspec(
			'formspec_version[6]size[8,6]tooltip[b1;Only one color;#fff]',
		);
		expect(badCount.formspec.elements[0].type).toBe('raw');
		expect(badCount.diagnostics[0].level).toBe('error');

		const badColor = parseFormspec(
			'formspec_version[6]size[8,6]tooltip[b1;Bad;notacolor;#fff]',
		);
		expect(badColor.formspec.elements[0].type).toBe('raw');
		expect(badColor.diagnostics[0].level).toBe('error');
	});

	it('reports unknown and not yet supported elements', () => {
		const { diagnostics } = parseFormspec(
			'formspec_version[2]size[1,1]box[1,1;1,1;#fff]frobnicate[]',
		);
		expect(diagnostics.map((d) => d.level)).toEqual(['info', 'warning']);
	});
});

describe('serializeFormspec', () => {
	const canonical = [
		'formspec_version[6]',
		'size[10.5,8]',
		'position[0.5,0.25]',
		'no_prepend[]',
		'bgcolor[#0008;true]',
		'button[0.25,0.5;3,0.8;go;Go \\[now\\]\\; ok]',
		'button_exit[4,0.5;3,0.8;quit;Quit]',
		'button_url[0.25,1.5;3,0.8;docs;Docs;https://luanti.org]',
		'button_key[4,1.5;3,0.8;k;KEY_KEY_E]',
		'tooltip[go;Click to go]',
		'tooltip[1,1;2,1;Zone;#304050;#ffd27f]',
		'box[1,2;1,1;#f00]',
	].join('\n');

	it('round-trips a canonical string', () => {
		expect(serializeFormspec(parseFormspec(canonical).formspec)).toBe(
			canonical,
		);
	});

	it('normalizes numbers and element layout', () => {
		const out = serializeFormspec(
			parseFormspec('formspec_version[2]size[4.50,3]button[ 1.0 ,2;1,1;a;b]')
				.formspec,
		);
		expect(out).toBe('formspec_version[2]\nsize[4.5,3]\nbutton[1,2;1,1;a;b]');
	});
});
