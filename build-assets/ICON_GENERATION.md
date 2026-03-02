
# Icon Generation Instructions

## Required Files:
- icon-16.png (16x16)
- icon-32.png (32x32)
- icon-48.png (48x48)
- icon-64.png (64x64)
- icon-128.png (128x128)
- icon-192.png (192x192)
- icon-256.png (256x256)
- icon-512.png (512x512)

## Generation Commands:
Using ImageMagick (if available):
convert icon.svg -resize 16x16 icon-16.png
convert icon.svg -resize 32x32 icon-32.png
convert icon.svg -resize 48x48 icon-48.png
convert icon.svg -resize 64x64 icon-64.png
convert icon.svg -resize 128x128 icon-128.png
convert icon.svg -resize 192x192 icon-192.png
convert icon.svg -resize 256x256 icon-256.png
convert icon.svg -resize 512x512 icon-512.png

## Platform Specific:
- favicon.ico: Combine 16x16, 32x32, 48x48 into ICO format
- icon.icns: macOS icon bundle (multiple sizes)
- icon.png: 512x512 for Linux
