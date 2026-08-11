# Barcode Scanner Guide

This guide explains how to use the barcode/QR code scanner (Eyoyo 1D/2D HID keyboard-wedge) across the POS system to efficiently populate inventory data and process sales.

## Overview

The barcode scanner integrates with three main areas of the app:

1. **Register/Checkout** — Scan products to add to cart (existing feature, now refactored)
2. **Product Creation** — Scan to auto-fill barcode field when adding new products
3. **Inventory Management** — Scan to quickly receive stock or create new products

## Hardware Setup

The app supports any HID (human interface device) barcode scanner that emulates keyboard input, such as:
- **Eyoyo 1D/2D Barcode Scanner** (tested with Eyoyo 2.4G wireless + USB wired models)
- Other USB or wireless scanners that output keystrokes

### Connecting the Scanner

1. Plug in or pair the wireless scanner (usually enters "keyboard mode" automatically)
2. No special driver installation required — OS treats it as a keyboard
3. Open any text input field and test: scan a barcode, it should type the code

## How It Works

The app listens for rapid keystrokes from the scanner (80ms idle threshold). When you:
- Scan a barcode without a text field focused
- The app captures the full code and triggers a lookup or auto-fill

**Key behavior:**
- Scans are buffered until 80ms passes with no new keystrokes, then the complete code is processed
- If any text input (field) has focus, the scanner input goes directly to that field (normal keyboard typing)
- Scan code is terminated when you press **Enter** or **Tab** on the scanner

## Feature 1: Register/Checkout (Home Page)

**Goal:** Add items to the cart quickly during sales

**Steps:**
1. Open the app (lands on Register/Checkout page)
2. Click away from any text field (search box, etc.) to clear focus
3. Scan a product's barcode
4. Item is instantly added to cart with quantity 1
5. Scan the same barcode again → quantity increments (no duplicate line)

**Tips:**
- The search box (top left) has normal keyboard input; typing there won't trigger scanner logic
- If you click into the search box, scans go into the search field instead
- Use this to search for products manually if the scanner isn't available

## Feature 2: Product Creation Form

**Goal:** Create new products faster by pre-filling the barcode field

### Method A: Direct Scan on Form

1. Navigate to **Catalog → + New Product** (or go to `/products/new`)
2. Click away from any input field
3. Scan a barcode → the **Barcode** field auto-fills with a success toast
4. Type the product **Name** and **Price** (required fields)
5. Optionally add category, cost, stock threshold, image
6. **Save** the product

### Method B: Scan Unknown Barcode in Inventory (see Feature 3)

- Scan an unknown barcode on the Inventory page
- App automatically opens the Product Creation form with the barcode pre-filled
- Same workflow as Method A from here

**Tips:**
- The barcode field is optional; you can create products without a barcode
- Barcode must be unique per variant (the system doesn't prevent duplicates at data-entry time, but queries expect uniqueness)
- Both the **Create** and **Edit** product pages support live barcode scanning

## Feature 3: Inventory Management (Quick Stock Receiving)

**Goal:** Rapidly increase stock levels and handle incoming shipments

### Scanning Existing Products

1. Navigate to **Inventory** page
2. You'll see a "Scanner ready" indicator near the search bar
3. Click away from any input to clear focus
4. **Scan a barcode for a product already in the system**

**What happens:**
- App finds the product
- Clears the current search filter (so the product is visible)
- Jumps to the correct page (if product is on page 2+, pagination updates)
- Auto-expands the product's **Adjust** row
- Focuses the **Receive Qty** input field and scrolls it into view
- Shows a success toast: "Found [Product Name]"

5. **Enter the quantity** you received (e.g., 50)
6. **Click Receive** button
7. Stock is updated immediately
8. Input is blurred → scanner is ready for the next scan without extra clicking
9. Repeat for the next item in the shipment

### Scanning Unknown Barcodes

1. On the **Inventory** page, scan a barcode that doesn't match any product
2. App shows "Barcode not found" toast
3. Automatically navigates to **Create New Product** form with barcode pre-filled
4. Fill in **Name**, **Price**, and other details
5. Click **Save**
6. Return to Inventory
7. Scan the new product's barcode → now it uses the "Existing Products" flow above

**Typical workflow:**
```
Scan box of 20 unknown items
↓
For each scan:
  - App shows "not found" and opens product form
  - Type name, price, save
  - Return to inventory (via back button or navigation)
  - Scan same barcode again → enters quantity and receives
```

Or, faster for bulk new products:
```
Create all products first (type details in form)
↓
Then scan all barcodes in inventory to receive quantities
```

## Search Still Works

- Click the **Search** input field to type manually
- Search works by product name, SKU, or category
- Scans do NOT interfere with the search box when it's focused
- Clearing search happens automatically when a scan finds a match (to show the matched item)

## Troubleshooting

### Scan doesn't work / characters appear in a field instead

**Cause:** A text input has focus.

**Fix:** Click an empty area of the page (gray background, button, title bar) to deselect the input, then scan again.

### Scan works but takes a long time / multiple scans register at once

**Cause:** Scanner is set to low baud rate or has a delay between characters.

**Fix:** 
- Check scanner settings (often a configuration button on the device)
- Set to high baud rate (9600+)
- Test with a barcode that has 10+ digits; if it works, the scanner is fine
- If very slow, the 80ms idle timeout may need adjustment (contact developer)

### Barcode field is empty after navigating to create form

**Cause:** The barcode was not captured or the URL search param wasn't passed correctly.

**Fix:** Manually type the barcode in the field, or re-scan and check for errors in the address bar (`?barcode=<code>`).

### Inventory page doesn't jump to the found product

**Cause:** Product exists but is on a different page due to pagination.

**Possible fix:** The app should auto-paginate. If it doesn't, try:
1. Clear the search filter manually (click the X or clear the search box)
2. Scan again

### Scanner input works in other apps but not in POS

**Cause:** The POS app may not have focus, or the browser/Tauri window isn't active.

**Fix:** 
- Click anywhere in the POS app window to ensure focus
- If using the web version, make sure the browser tab is active
- Try scanning again

## Best Practices

1. **Batch receiving:** Keep the shipment box nearby and scan each barcode in order
2. **Pre-create products:** If receiving many new items, create all products first (with manual entry), then scan barcodes to receive quantities
3. **Verify quantities:** Physically count each batch before confirming in the app
4. **Use a flat scanner:** Barcode readers are faster and more reliable than handheld cameras for this workflow
5. **Test first:** Scan a few known barcodes before a large batch to confirm setup is working

## Technical Details

### Scan Buffering

- Barcode codes are accumulated from individual keystrokes
- A gap of **80ms** with no input resets the buffer
- Most scanners output all digits rapidly (< 80ms per digit), so the entire code is captured as one scan
- When you press **Enter** or **Tab**, the scanner outputs that key and we trigger the lookup/auto-fill immediately

### Keyboard Handling

- The `useBarcodeScanner` hook monitors `window` keydown events
- It ignores keystrokes when any `<input>`, `<textarea>`, or contentEditable element has focus
- Allows normal typing in forms without accidental scanner triggers
- Scan handler has priority when no field is focused

### API Integration

- Scans are looked up via `catalogApi.findByBarcode(storeId, code)`
- This queries the `barcodes` and `product_variants` tables
- Returns the matched variant's ID, product name, price, and SKU
- If no match, returns null (no error)

## Related Features

- **Cost Lots (FIFO):** When receiving stock, historical cost per unit can be tracked (see cost-lots-user-guide.md)
- **Low Stock Alerts:** Set thresholds per product; Inventory page shows status
- **Product Search:** Manual search by name, SKU, or category (no barcode needed)
- **CSV Export:** Export product or inventory data for external tracking

## Support

If you encounter issues or have feature requests for the barcode scanner:
- Check this guide first
- Verify hardware is set to keyboard mode
- Test scanner in another app to confirm it works
- Contact the development team with specific error messages or screenshots
