// Script to embed screenshots into the presentation HTML
const fs = require('fs');
const path = require('path');

console.log('🖼️  Embedding screenshots into presentation...\n');

// Read the HTML template
const htmlPath = path.join(__dirname, 'presentation.html');
let html = fs.readFileSync(htmlPath, 'utf-8');

// Screenshot files (you need to save your screenshots with these names)
const screenshots = {
    '{SCREENSHOT_1}': 'screenshot1.png',  // Main Orders Dashboard (the big spreadsheet view)
    '{SCREENSHOT_2}': 'screenshot2.png',  // Mechanic Orders Zone 5
    '{SCREENSHOT_3}': 'screenshot3.png',  // Mechanic Orders Zone 3
    '{SCREENSHOT_4}': 'screenshot4.png',  // Create New Order Form
};

let missingFiles = [];
let embeddedCount = 0;

// Embed each screenshot
for (const [placeholder, filename] of Object.entries(screenshots)) {
    const imagePath = path.join(__dirname, 'screenshots', filename);

    if (fs.existsSync(imagePath)) {
        console.log(`✓ Found: ${filename}`);
        const imageBuffer = fs.readFileSync(imagePath);
        const base64Image = imageBuffer.toString('base64');
        html = html.replace(placeholder, base64Image);
        embeddedCount++;
    } else {
        console.log(`✗ Missing: ${filename}`);
        missingFiles.push(filename);
    }
}

// Save the updated HTML
if (embeddedCount > 0) {
    const outputPath = path.join(__dirname, 'presentation-with-images.html');
    fs.writeFileSync(outputPath, html, 'utf-8');
    console.log(`\n✅ Success! Embedded ${embeddedCount} screenshot(s)`);
    console.log(`📄 Saved to: presentation-with-images.html`);
    console.log(`\n📋 Next steps:`);
    console.log(`   1. Open presentation-with-images.html in your browser`);
    console.log(`   2. Press Ctrl+P (or File → Print)`);
    console.log(`   3. Choose "Save as PDF"`);
    console.log(`   4. Enable "Background graphics" in print settings`);
    console.log(`   5. Save and send via email!`);
} else {
    console.log(`\n❌ No screenshots were embedded`);
}

if (missingFiles.length > 0) {
    console.log(`\n⚠️  Missing files: ${missingFiles.join(', ')}`);
    console.log(`\n📁 Please create a "screenshots" folder and save your images as:`);
    missingFiles.forEach(file => console.log(`   - screenshots/${file}`));
}
