# Editable Order Lines Guide

This guide explains how to edit quantity and price on completed orders using the inline editing interface.

## Overview

After an order is completed and saved to the system, managers can adjust the quantity or unit price of individual line items. This is useful for:

- **Correcting data entry errors** — noticed a wrong qty/price but already completed the sale
- **Issuing manual adjustments** — customer got a discount that wasn't captured at checkout
- **Voiding partial items** — reduce quantity if an item was refused or damaged
- **Price corrections** — adjust for manual negotiated discounts

## Important Behavior

✅ **When editing is enabled:**
- The order is NOT voided (status remains "complete")
- Line tax and total are recalculated automatically
- Inventory quantities are adjusted (qty down → stock increases, qty up → stock decreases)
- FIFO cost lots are reconciled (qty changes consume or return cost layers)
- All changes are audited (recorded with the editing user's ID)
- Order summary totals (subtotal, tax, grand total) update automatically

❌ **When editing is NOT allowed:**
- Orders with status "voided" cannot be edited (you must refund instead)
- Only users with `refund.create` permission can edit lines
- Fields are read-only; pencil icons are disabled

## How to Use

### Opening an Order

1. Navigate to **Orders** page
2. Find and click the order you want to edit (search by order number or date)
3. You'll see the **Order Detail** page with all line items in a table

### Editing Quantity

1. Locate the **Qty** column for the line item you want to adjust
2. **Click the pencil icon** next to the quantity
3. The quantity field becomes editable
4. Type the new quantity (must be 1 or greater)
5. Press **Enter** to save, or **Escape** to cancel
6. After saving, the line total auto-updates based on the new quantity

**What happens to inventory:**
- **Quantity decreased** (e.g., 10 → 8) — Stock for that product increases by 2
- **Quantity increased** (e.g., 8 → 10) — Stock for that product decreases by 2
- **Cost lots adjusted** — FIFO layers are automatically returned or consumed as needed

### Editing Unit Price

1. Locate the **Price** column for the line item
2. **Click the pencil icon** next to the price
3. The price field becomes editable (shows dollars, e.g., "5.00")
4. Type the new price (must be 0 or greater; use decimal format)
5. Press **Enter** to save, or **Escape** to cancel
6. After saving, the line total updates with the new price

**Note:** Price changes do NOT affect inventory; only quantity changes do.

### Reverting Changes

If you edit a value and then change your mind:

1. While still in edit mode (field is highlighted blue), press **Escape** to cancel the edit
2. Or, click the **undo icon** (↶) next to the field to revert to the original value
3. The field returns to its original value before your edit

**Visual cues:**
- 🎨 **Blue border** on the input = edit in progress
- 🔙 **Undo icon** appears after a value has been edited
- 🟠 **Orange text** on the cell = value has been modified from original

### Saving and Confirmation

- Edits are saved immediately when you press **Enter** (no additional "Save" button)
- A brief loading state shows while the change is being sent to the server
- If an error occurs, a red error message appears below the table with details
- The page auto-refreshes the order detail to show updated totals

## Workflow Examples

### Correcting a Wrong Quantity

**Scenario:** You sold 5 items but typed 50 by mistake.

1. Open the order
2. Click the pencil next to the qty (50)
3. Change to 5
4. Press Enter
5. Stock automatically increases by 45; order total recalculates
6. Audit log records the adjustment

### Applying a Discount

**Scenario:** Customer negotiated a $10 discount on a $50 item after sale.

1. Open the order
2. Click the pencil next to the **Price** ($50)
3. Change to $40
4. Press Enter
5. Line total updates to reflect new price
6. Order summary recalculates (tax, grand total)

### Reducing Quantity (Item Refused)

**Scenario:** Customer bought 10 units but only accepted 8; you refunded for 2.

1. Open the order
2. Click the pencil next to the qty (10)
3. Change to 8
4. Press Enter
5. Stock increases by 2 (reflects return to inventory)
6. FIFO cost lots are returned (the last 2 units' costs are released)

### Multiple Edits to One Order

You can edit multiple lines in the same order:

1. Edit line 1 qty → save
2. Edit line 1 price → save
3. Edit line 2 qty → save
4. etc.

Each edit is saved individually and order totals update cumulatively.

## Permissions & Access

Only users with the **refund.create** permission can edit order lines. This is the same permission required to **refund an order**. 

If you see read-only values and no pencil icons, you do not have this permission — contact your manager.

## Error Handling

### "Invalid Quantity"

**Cause:** You entered a quantity < 1 (zero, negative, or non-numeric)

**Fix:** Enter a positive whole number (1, 2, 10, etc.)

### "Price Cannot Be Negative"

**Cause:** You entered a negative price

**Fix:** Enter 0 or a positive dollar amount (0.00, 5.99, 100.00, etc.)

### "Sale Line Not Found"

**Cause:** The line you're trying to edit no longer exists (rare; could happen if another user deleted the order concurrently)

**Fix:** Refresh the page or navigate away and back to the order

### "Order Has Been Voided"

**Cause:** The order was refunded/voided while you were editing

**Fix:** You cannot edit a voided order. If you need to undo the void, contact support.

### Server Error (generic)

**Cause:** Backend issue (database, permissions, unexpected state)

**Fix:** 
- Try refreshing the page
- Check that you still have `refund.create` permission
- Try editing a different line or different order to confirm the feature works
- Contact support with the error message

## Technical Details

### Inventory Reconciliation

When you increase quantity:
1. The system calculates how much additional stock is needed
2. It consumes FIFO cost lots from inventory (oldest cost first)
3. The consumed cost is recorded against this sale line
4. Inventory count decreases

When you decrease quantity:
1. The system calculates how much stock is being returned
2. It returns the most recently consumed cost lots for this line
3. Inventory count increases

This ensures your cost accounting (COGS) stays accurate via FIFO method.

### Order Totals

The order detail page recalculates all totals after each line edit:

- **Line Total** = Qty × Unit Price × (1 + Tax Rate) - Discount
- **Subtotal** = Sum of (Qty × Unit Price) for all lines, minus discount
- **Tax** = Subtotal × applicable tax rate (per line's product)
- **Grand Total** = Subtotal + Tax

All calculations use the current line values; no manual updating needed.

### Audit & History

Each edit is recorded with:
- Which user made the edit (actor_id)
- What changed (qty or price)
- Timestamp
- Inventory movement entries for qty changes

This audit trail is visible in inventory movement logs and order history (if available).

## Limitations & Future Improvements

**Current Limitations:**
- Cannot edit line discounts (only quantity and unit price)
- Cannot delete individual lines (use order refund for full order void)
- Cannot add new lines to a completed order

**Future Enhancements:**
- Edit per-line discounts
- Delete individual line items
- Bulk edit multiple lines at once
- Order adjustment notes/reason field
