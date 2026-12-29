# Fonts

These are modified versions of the Latin Modern fonts (version shipped with MiKTeX, `fonts/opentype/public/lm`),
converted to TrueType and renamed with `scripts/convert_fonts.py`. Shapes and widths are otherwise unchanged,
except for the bullet described below.

Latin Modern is by B. Jackowski and J. M. Nowacki, under the GUST Font License (see `GUST-FONT-LICENSE.TXT`).

`tailorkit-roman10-bullet.ttf` contains only the round bullet from Latin Modern Roman, resized to match
the LaTeX list bullet. It is extracted before conversion with:

```sh
pyftsubset lmroman10-regular.otf --unicodes=2022 --name-IDs="*" --output-file=lmroman10-bullet.otf
```
