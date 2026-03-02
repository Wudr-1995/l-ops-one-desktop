#!/bin/bash
# Batch convert SVG to PNG using any available tool

# If you have ImageMagick:
# convert favicon-16.svg favicon-16.png
# convert favicon-32.svg favicon-32.png
# convert favicon-48.svg favicon-48.png
# convert logo192.svg logo192.png
# convert logo512.svg logo512.png

# If you have Inkscape:
# inkscape --export-type=png --export-width=16 favicon-16.svg
# inkscape --export-type=png --export-width=32 favicon-32.svg
# inkscape --export-type=png --export-width=48 favicon-48.svg
# inkscape --export-type=png --export-width=192 logo192.svg
# inkscape --export-type=png --export-width=512 logo512.svg

echo "Please use an online SVG to PNG converter or install ImageMagick/Inkscape"
echo "Or use the icon-generator.html file in a web browser"
