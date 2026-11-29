// Dumps hinted FreeType metrics for a font as JSON, loaded the way Luanti's CGUITTFont does.
// Usage: font_metrics <font.ttf> <min size> <max size>
#include <ft2build.h>
#include FT_FREETYPE_H
#include <stdio.h>
#include <stdlib.h>

#define FIRST_CP 32
#define LAST_CP 255

static int in_table(int cp)
{
	return cp <= 126 || cp >= 160;
}

int main(int argc, char **argv)
{
	if (argc != 4) {
		fprintf(stderr, "usage: %s <font.ttf> <min size> <max size>\n", argv[0]);
		return 2;
	}
	FT_Library lib;
	FT_Face face;
	if (FT_Init_FreeType(&lib) || FT_New_Face(lib, argv[1], 0, &face)) {
		fprintf(stderr, "cannot load %s\n", argv[1]);
		return 1;
	}
	int min_size = atoi(argv[2]), max_size = atoi(argv[3]);
	int major, minor, patch;
	FT_Library_Version(lib, &major, &minor, &patch);

	FT_UInt glyphs[LAST_CP + 1];
	for (int cp = FIRST_CP; cp <= LAST_CP; cp++)
		glyphs[cp] = in_table(cp) ? FT_Get_Char_Index(face, cp) : 0;

	printf("{\"family\":\"%s\",\"style\":\"%s\",\"freetype\":\"%d.%d.%d\",\"firstCodepoint\":%d,\"sizes\":{",
			face->family_name, face->style_name, major, minor, patch, FIRST_CP);
	for (int size = min_size; size <= max_size; size++) {
		FT_Set_Pixel_Sizes(face, size, 0);
		FT_Size_Metrics m = face->size->metrics;
		printf("%s\"%d\":{\"ascender\":%ld,\"height\":%ld,\"advances\":[",
				size == min_size ? "" : ",", size, m.ascender / 64, m.height / 64);
		// Same flags as CGUITTFont::update_load_flags with hinting, auto-hinting and antialiasing on
		const FT_Int32 flags = FT_LOAD_DEFAULT | FT_LOAD_RENDER | FT_LOAD_TARGET_NORMAL;
		for (int cp = FIRST_CP; cp <= LAST_CP; cp++) {
			long adv = -1;
			if (glyphs[cp] && !FT_Load_Glyph(face, glyphs[cp], flags))
				adv = face->glyph->advance.x / 64;
			printf("%s%ld", cp == FIRST_CP ? "" : ",", adv);
		}
		printf("],\"kerning\":[");
		int first = 1;
		if (FT_HAS_KERNING(face)) {
			// CGUITTFont::getKerning sets the size this way before FT_Get_Kerning
			FT_Set_Pixel_Sizes(face, 0, size);
			for (int a = FIRST_CP; a <= LAST_CP; a++) {
				if (!glyphs[a])
					continue;
				for (int b = FIRST_CP; b <= LAST_CP; b++) {
					if (!glyphs[b])
						continue;
					FT_Vector v;
					if (FT_Get_Kerning(face, glyphs[a], glyphs[b], FT_KERNING_DEFAULT, &v) || v.x / 64 == 0)
						continue;
					printf("%s%d,%d,%ld", first ? "" : ",", a, b, v.x / 64);
					first = 0;
				}
			}
		}
		printf("]}");
	}
	printf("}}\n");
	FT_Done_Face(face);
	FT_Done_FreeType(lib);
	return 0;
}
