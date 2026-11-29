// Irrlicht CGUISkin colors after Luanti's overrides in clientlauncher.cpp config_guienv().
import type { Color } from './color';

const argb = (a: number, r: number, g: number, b: number): Color => ({
	r,
	g,
	b,
	a,
});

export const SKIN = {
	DARK_SHADOW_3D: argb(101, 50, 50, 50),
	SHADOW_3D: argb(255, 0, 0, 0),
	FACE_3D: argb(185, 85, 85, 85),
	HIGH_LIGHT_3D: argb(255, 30, 30, 30),
	BUTTON_TEXT: argb(255, 255, 255, 255),
	HIGH_LIGHT: argb(255, 70, 120, 50),
	/** Irrlicht default for EGDC_WINDOW, which Luanti does not override */
	WINDOW: argb(101, 255, 255, 255),
	/** Irrlicht default for EGDC_SCROLLBAR */
	SCROLLBAR: argb(101, 230, 230, 230),
	WINDOW_SYMBOL: argb(255, 255, 255, 255),
	EDITABLE: argb(255, 128, 128, 128),
	FOCUSED_EDITABLE: argb(255, 96, 134, 49),
} as const;

/** Skin colors 0..3 in EGUI_DEFAULT_COLOR order, as GUIButton copies them */
export const BUTTON_COLORS: readonly Color[] = [
	SKIN.DARK_SHADOW_3D,
	SKIN.SHADOW_3D,
	SKIN.FACE_3D,
	SKIN.HIGH_LIGHT_3D,
];

export const COLOR_HOVERED_MOD = 1.25;
export const COLOR_PRESSED_MOD = 0.85;

/** GUIFormSpecMenu defaults */
export const FORM_BGCOLOR = argb(140, 0, 0, 0);
/** addLabel() default textcolor */
export const LABEL_TEXT = argb(255, 255, 255, 255);
/** m_default_tooltip_bgcolor / _color */
export const TOOLTIP_BGCOLOR = argb(255, 110, 130, 60);
export const TOOLTIP_TEXT = argb(255, 255, 255, 255);
/** EGDS_TEXT_DISTANCE_X */
export const TEXT_DISTANCE_X = 2;
export const FONT_SHADOW_OFFSET = 1;
export const FONT_SHADOW_ALPHA = 127;
export const DEFAULT_FONT_SIZE = 16;

/** multiplyColorValue() in util/numeric.h */
export function multiplyColor(c: Color, mod: number): Color {
	const f = Math.fround;
	const ch = (v: number) =>
		Math.min(255, Math.max(0, Math.trunc(f(v * f(mod)))));
	return { r: ch(c.r), g: ch(c.g), b: ch(c.b), a: c.a };
}

export type ButtonState = 'default' | 'hovered' | 'pressed';

export function buttonColors(state: ButtonState): Color[] {
	if (state === 'default') return [...BUTTON_COLORS];
	const mod = state === 'pressed' ? COLOR_PRESSED_MOD : COLOR_HOVERED_MOD;
	return BUTTON_COLORS.map((c) => multiplyColor(c, mod));
}
