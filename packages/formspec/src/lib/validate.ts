import { elementName } from './edit';
import { type Diagnostic, isButtonElement, type ParseResult } from './parse';

export type DiagnosticSeverity = 'error' | 'warning' | null;

export function validateFormspec(result: ParseResult): Diagnostic[] {
	const diagnostics: Diagnostic[] = [];
	const { elements } = result.formspec;
	const { ranges } = result;
	const nameCounts = new Map<string, { count: number; dupIndex: number }>();

	for (let i = 0; i < elements.length; i++) {
		const el = elements[i];
		const range = ranges[i] ?? { start: 0, end: 0 };

		if (isButtonElement(el)) {
			if (!el.name) {
				diagnostics.push({
					level: 'error',
					message: `${el.type}: element name is empty`,
					start: range.start,
					end: range.end,
				});
			}
		} else if (el.type === 'tooltip' && el.mode === 'name' && !el.name) {
			diagnostics.push({
				level: 'error',
				message: 'tooltip: element name is empty',
				start: range.start,
				end: range.end,
			});
		}

		const name = elementName(el);
		if (name) {
			const entry = nameCounts.get(name);
			if (entry) {
				entry.count++;
				if (entry.dupIndex === -1) entry.dupIndex = i;
			} else {
				nameCounts.set(name, { count: 1, dupIndex: -1 });
			}
		}
	}

	for (const [name, { count, dupIndex }] of nameCounts) {
		if (count < 2) continue;
		const range = ranges[dupIndex] ?? { start: 0, end: 0 };
		diagnostics.push({
			level: 'warning',
			message: `duplicate element name "${name}" (used ${count} times)`,
			start: range.start,
			end: range.end,
		});
	}

	for (let i = 0; i < elements.length; i++) {
		const el = elements[i];
		if (el.type !== 'tooltip' || el.mode !== 'name' || !el.name) continue;
		if (!nameCounts.has(el.name)) {
			const range = ranges[i] ?? { start: 0, end: 0 };
			diagnostics.push({
				level: 'warning',
				message: `tooltip: no element named "${el.name}"`,
				start: range.start,
				end: range.end,
			});
		}
	}

	return diagnostics;
}

export function diagnosticSeverity(
	list: readonly Diagnostic[],
): DiagnosticSeverity {
	let hasWarning = false;
	for (const d of list) {
		if (d.level === 'error') return 'error';
		if (d.level === 'warning') hasWarning = true;
	}
	return hasWarning ? 'warning' : null;
}

export function diagnosticSummary(list: readonly Diagnostic[]): string {
	let errors = 0;
	let warnings = 0;
	for (const d of list) {
		if (d.level === 'error') errors++;
		else if (d.level === 'warning') warnings++;
	}
	const parts: string[] = [];
	if (errors > 0) parts.push(`${errors} ${errors === 1 ? 'error' : 'errors'}`);
	if (warnings > 0)
		parts.push(`${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`);
	return parts.join(', ');
}
