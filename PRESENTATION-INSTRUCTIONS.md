# How to Create Your PDF Presentation

## Quick Steps:

### 1. Save Your Screenshots

Save your 4 screenshots in the `screenshots` folder with these exact names:

- **screenshot1.png** - Main Orders Dashboard (the big spreadsheet with all orders)
- **screenshot2.png** - Mechanic Orders Zone 5 view
- **screenshot3.png** - Mechanic Orders Zone 3 view
- **screenshot4.png** - Create New Order Form (modal dialog)

You can use PNG or JPG format (if using JPG, change the extensions in the script).

### 2. Run the Embedding Script

Open PowerShell or Command Prompt in this folder and run:

```bash
node embed-screenshots.js
```

This will create `presentation-with-images.html` with all your screenshots embedded.

### 3. Convert to PDF

1. Open `presentation-with-images.html` in Chrome or Edge
2. Press `Ctrl+P` (or File → Print)
3. Choose **"Save as PDF"** as the printer
4. **IMPORTANT:** Click "More settings" and enable **"Background graphics"**
5. Click Save
6. Done! Your professional PDF is ready to email

---

## What Each Screenshot Should Show:

**Screenshot 1 (Main Dashboard):**
- The full Orders page with the complete spreadsheet view
- Shows ORDER # column, Part No, NRC Number, etc.
- Color-coded rows (red, yellow, green)
- Top menu with Export to Excel, Print, Delete buttons
- Highlights: Consistent ORDER #, Alt PN field, Status dropdowns

**Screenshot 2 (Zone 5 - Mechanic View):**
- Mechanic Orders page filtered to Zone 5
- Shows zone buttons (1, 2, 3, 4, **5**)
- Search bar visible
- Cleaner view than main dashboard
- Shows ORDER # consistency (#4, #11, #18, #20, etc.)

**Screenshot 3 (Zone 3 - Mechanic View):**
- Mechanic Orders page filtered to Zone 3
- Different orders than Zone 5
- Status badges (Ready to Pick Up, Issued, Confirmed)
- Shows mechanic notes column
- Demonstrates zone-based filtering

**Screenshot 4 (Create Order Form):**
- The modal dialog for creating a new order
- Shows all required fields with red asterisks
- Plane Registration, NRC Number, Part Number inputs
- Zone dropdown
- Quantity field
- Mechanic Notes textarea
- Create Order and Cancel buttons

---

## Tips:

- Use high-resolution screenshots (at least 1920x1080 for clarity)
- Capture the full browser window including the top menu bars
- Make sure color-coded rows are visible (red, yellow, green backgrounds)
- The Create Order form should be captured with the form open (modal visible)

---

## Troubleshooting:

**"Cannot find module"** → Run `npm install` first (not needed if you have Node.js)

**Images not showing** → Check that filenames match exactly (screenshot1.png, screenshot2.png, etc.)

**PDF looks wrong** → Make sure "Background graphics" is enabled in print settings

**Colors missing in PDF** → Use Chrome or Edge browser, not Firefox (better PDF rendering)
