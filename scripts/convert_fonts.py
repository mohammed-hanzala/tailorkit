"""Convert Latin Modern OTF (CFF) fonts to TrueType, renaming them as modified versions.

Chromium embeds CFF fonts in PDFs as Type 3, which some PDF tools handle poorly.
TrueType fonts are embedded as normal, selectable fonts.

Usage: python scripts/convert_fonts.py <output-dir> <font.otf>...   (requires fonttools)
"""

import sys
from pathlib import Path

from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable

MAX_CURVE_ERROR = 0.5  # font units, out of 1000 per em

# Resizes the Latin Modern Roman bullet to match the one LaTeX lists use (cmsy10).
BULLET_FONT = "lmroman10-bullet"
BULLET_TRANSFORM = (1.35, 0, 0, 1.35, -276, -61)
BULLET_ADVANCE = 500


def convert(source: Path, target: Path) -> None:
    font = TTFont(source)
    glyph_order = font.getGlyphOrder()
    glyph_set = font.getGlyphSet()

    is_bullet_font = source.stem == BULLET_FONT
    if is_bullet_font:
        bullet = font.getBestCmap()[0x2022]
        font["hmtx"][bullet] = (BULLET_ADVANCE, 0)

    glyphs = {}
    for name in glyph_order:
        pen = TTGlyphPen(glyph_set)
        outline_pen = Cu2QuPen(pen, MAX_CURVE_ERROR, reverse_direction=True)
        if is_bullet_font:
            outline_pen = TransformPen(outline_pen, BULLET_TRANSFORM)
        glyph_set[name].draw(outline_pen)
        glyphs[name] = pen.glyph()

    font["loca"] = newTable("loca")
    font["glyf"] = glyf = newTable("glyf")
    glyf.glyphOrder = glyph_order
    glyf.glyphs = glyphs
    for name in glyph_order:
        glyphs[name].recalcBounds(glyf)
        advance, _ = font["hmtx"][name]
        font["hmtx"][name] = (advance, getattr(glyphs[name], "xMin", 0))

    maxp = font["maxp"]
    maxp.tableVersion = 0x00010000
    for field in (
        "maxTwilightPoints maxStorage maxFunctionDefs maxInstructionDefs "
        "maxStackElements maxSizeOfInstructions"
    ).split():
        setattr(maxp, field, 0)
    maxp.maxZones = 1
    maxp.maxComponentElements = 0

    font["post"].formatType = 2.0
    font["post"].extraNames = []
    font["post"].mapping = {}
    del font["CFF "]
    if "VORG" in font:
        del font["VORG"]
    font.sfntVersion = "\000\001\000\000"

    rename(font)
    font.save(target)


def rename(font: TTFont) -> None:
    """The font licence asks that modified versions don't reuse the original names."""
    for record in font["name"].names:
        text = record.toUnicode()
        if record.nameID in (1, 3, 4, 6, 16, 18, 20, 21):
            text = text.replace("Latin Modern", "TailorKit").replace("LM", "TailorKit")
            record.string = text


if __name__ == "__main__":
    output_dir = Path(sys.argv[1])
    for argument in sys.argv[2:]:
        source_path = Path(argument)
        name = source_path.stem.replace("lm", "tailorkit-", 1)
        convert(source_path, output_dir / f"{name}.ttf")
