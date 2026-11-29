import { describe, expect, it } from 'vitest';
import { type Diagnostic, parseFormspec } from './parse';
import {
	diagnosticSeverity,
	diagnosticSummary,
	validateFormspec,
} from './validate';

describe('validateFormspec', () => {
	it('returns no diagnostics for a valid formspec', () => {
		const parsed = parseFormspec(
			'formspec_version[6]size[8,6]button[0,0;2,1;ok;OK]tooltip[ok;Confirm]',
		);
		expect(validateFormspec(parsed)).toEqual([]);
	});

	it('warns on duplicate element names', () => {
		const src =
			'formspec_version[6]size[8,6]button[0,0;2,1;dup;A]button[3,0;2,1;dup;B]button[6,0;2,1;dup;C]';
		const parsed = parseFormspec(src);
		const diags = validateFormspec(parsed);
		expect(diags).toHaveLength(1);
		expect(diags[0].level).toBe('warning');
		expect(diags[0].message).toContain('"dup"');
		expect(diags[0].message).toContain('3 times');
		expect(src.slice(diags[0].start, diags[0].end)).toBe(
			'button[3,0;2,1;dup;B]',
		);
	});

	it('errors on empty button and name-tooltip names', () => {
		const parsed = parseFormspec(
			'formspec_version[6]size[8,6]button[0,0;2,1;;A]button_exit[3,0;2,1;;B]tooltip[;Tip]',
		);
		const diags = validateFormspec(parsed);
		expect(diags.map((d) => d.level)).toEqual(['error', 'error', 'error']);
		expect(diags.map((d) => d.message)).toEqual([
			'button: element name is empty',
			'button_exit: element name is empty',
			'tooltip: element name is empty',
		]);
	});

	it('warns on orphaned name tooltips but not matched or area tooltips', () => {
		const parsed = parseFormspec(
			'formspec_version[6]size[8,6]tooltip[before;OK]button[0,0;2,1;before;Btn]tooltip[ghost;Missing]tooltip[0,0;2,1;Area]',
		);
		const diags = validateFormspec(parsed);
		expect(diags).toHaveLength(1);
		expect(diags[0].level).toBe('warning');
		expect(diags[0].message).toBe('tooltip: no element named "ghost"');
	});
});

describe('diagnosticSeverity and diagnosticSummary', () => {
	const d = (level: Diagnostic['level']): Diagnostic => ({
		level,
		message: level,
		start: 0,
		end: 0,
	});

	it('ignores info and prioritizes error over warning', () => {
		expect(diagnosticSeverity([])).toBeNull();
		expect(diagnosticSeverity([d('info')])).toBeNull();
		expect(diagnosticSeverity([d('info'), d('warning')])).toBe('warning');
		expect(diagnosticSeverity([d('warning'), d('error')])).toBe('error');
	});

	it('formats counts for errors and warnings', () => {
		expect(diagnosticSummary([d('info')])).toBe('');
		expect(diagnosticSummary([d('warning')])).toBe('1 warning');
		expect(diagnosticSummary([d('error'), d('warning'), d('warning')])).toBe(
			'1 error, 2 warnings',
		);
		expect(diagnosticSummary([d('error'), d('error')])).toBe('2 errors');
	});
});
