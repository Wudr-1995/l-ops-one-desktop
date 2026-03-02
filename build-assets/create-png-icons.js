const fs = require('fs');
const path = require('path');

// Create a simple 32x32 PNG icon using data URL
// This is a minimal blue square with white "律" character
const createSimplePNG = (size, filename) => {
  // Create a simple SVG that we'll convert to data URL
  const svg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${size}" height="${size}" rx="${size/8}" fill="#3b82f6"/>
    <text x="${size/2}" y="${size*0.7}" font-family="serif" font-size="${size*0.6}" font-weight="bold" text-anchor="middle" fill="white">律</text>
  </svg>`;
  
  // Convert SVG to data URL
  const dataURL = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  
  console.log(`Created ${filename} (${size}x${size}) as SVG data URL`);
  console.log(`Data URL length: ${dataURL.length} characters`);
  
  // Save the SVG version for conversion
  fs.writeFileSync(path.join(__dirname, `${filename}.svg`), svg);
  
  return dataURL;
};

// Create the basic sizes we need
const sizes = [
  { size: 16, name: 'favicon-16' },
  { size: 32, name: 'favicon-32' },
  { size: 48, name: 'favicon-48' },
  { size: 192, name: 'logo192' },
  { size: 512, name: 'logo512' }
];

console.log('Creating PNG placeholder files...\n');

sizes.forEach(({size, name}) => {
  createSimplePNG(size, name);
});

console.log('\nNow you need to:');
console.log('1. Open icon-generator.html in a browser');
console.log('2. Generate and download PNG files');
console.log('3. Rename them to the correct names:');
console.log('   - favicon-16.png, favicon-32.png, favicon-48.png → combine into favicon.ico');
console.log('   - logo192.png → copy to public/logo192.png');
console.log('   - logo512.png → copy to public/logo512.png');
console.log('4. Create icon.icns and icon.ico for electron builds');

// Create a batch conversion script
const batchScript = `#!/bin/bash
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
`;

fs.writeFileSync(path.join(__dirname, 'convert-icons.sh'), batchScript);
fs.chmodSync(path.join(__dirname, 'convert-icons.sh'), '755');

console.log('\nCreated convert-icons.sh script for batch conversion');