# Cost Lots User Guide

## What Are Cost Lots?

**Cost lots** track the cost price of inventory grouped by receipt. Instead of all stock of a product having one global cost, each time you receive stock from a supplier, that batch becomes its own "lot" with a specific unit cost and received date.

When you sell stock, the oldest lot(s) are consumed first (FIFO: first-in, first-out). The system remembers which lot each sale came from and records the true cost at that time, so profit reports are always accurate.

## Why This Matters

**Example scenario without cost lots:**
- Jan 1: Receive 50 widgets @ $2.00 each. Manual cost = $2.00.
- Jan 15: Receive 30 widgets @ $2.20 each. You edit cost to $2.20.
- Feb 1: Sell 60 widgets @ $5.00 each.
- Feb 15: Check profit report. **It shows profit based on all 60 units @ $2.20**, even though 50 of them actually cost $2.00. Your profit report is wrong.

**With cost lots:**
- Jan 1: Receive 50 widgets @ $2.00 each → Lot 1 created.
- Jan 15: Receive 30 widgets @ $2.20 each → Lot 2 created.
- Feb 1: Sell 60 widgets @ $5.00 each.
  - 50 units drawn from Lot 1 @ $2.00 = $100 cost.
  - 10 units drawn from Lot 2 @ $2.20 = $22 cost.
  - **Total cost: $122** (blended: $2.03/unit).
- Feb 15: Check profit report. **It correctly shows profit = 60×$5 − $122 = $178**. Accurate.

## How to Use

### Viewing Cost Lots

1. Go to **Products → (click a product to edit)**.
2. Scroll down to **Cost lots** section (only visible when editing an existing product).
3. You'll see a table showing:
   - **Received**: Date the stock arrived.
   - **Remaining / Received**: How many units are still in this lot / how many total.
   - **Unit cost**: The cost per unit for this lot (in USD).

**Example:**

| Received | Remaining / Received | Unit cost |
|----------|----------------------|-----------|
| 15 Aug 2026 | 20 / 50 | $2.00 |
| 22 Aug 2026 | 30 / 30 | $2.20 |

This means:
- Lot from Aug 15: Originally 50 units, 20 left, cost $2 each.
- Lot from Aug 22: 30 units (all remaining), cost $2.20 each.
- 30 units have already been sold from the Aug 15 lot.

### When Are Lots Created?

**Automatically:** When you receive a purchase order.
1. Go to **Purchases**.
2. Click a draft PO and **Receive** it.
3. For each line in that PO, a new cost lot is created with the unit cost you entered.

**Fallback:** If stock is added without a PO (manual adjustment), the system falls back to the product's **Cost price** field when calculating sale cost.

### Profit Reports

When you check **Reports → Sales summary** or a daily/monthly sales report:
- Profit is calculated as: **Revenue − (Quantity Sold × Unit Cost at Sale Time)**.
- Unit cost comes from the lot(s) that sale drew from.
- This means profit is accurate, even if you later change the cost field or receive new stock at a different price.

### Editing Cost Price

The **Cost price** field on the product form is still editable. It now serves as a **fallback** for:
- Stock added outside of a PO (manual adjustments).
- Future cost estimates if all current lots are depleted.

Changing it **does not** retroactively alter past sales' costs. Only new sales (or stock without a lot) use the new cost price.

## Common Questions

**Q: I received stock at $2/unit, but I later changed the product cost to $3/unit. Will past sales be more profitable?**
A: No. Past sales used the $2 snapshot cost. Changing the field only affects new sales that draw from stock without a lot (e.g., manually added inventory).

**Q: Why do I see "Remaining / Received" instead of just "Remaining"?**
A: It shows both so you can see consumption patterns. If a lot shows 0 / 50, all 50 units have been sold. If it shows 30 / 50, 20 have been sold.

**Q: Can I manually add a cost lot?**
A: Not yet. Lots are created automatically when you receive a PO. If you want to adjust cost, either:
  - Use a PO (recommended), or
  - Edit the product's **Cost price** field (affects fallback only).

**Q: What if I return stock?**
A: Currently, refunds void the sale but do not return stock or "un-consume" the lot. If this is a problem, contact support. It's a known limitation.

**Q: Why doesn't the cost lot show a line total?**
A: The unit cost is what matters for FIFO. Line totals vary by usage, so we show remaining qty instead.

## Best Practices

1. **Use Purchase Orders**: This creates accurate cost lots. Avoid manual stock adjustments if possible.
2. **Keep cost price up-to-date**: Even though lots are the source of truth, a reasonable cost price is good as a fallback.
3. **Review cost lots periodically**: If you see very old lots with remaining qty, they've been in stock a long time—consider a promotion or stock take.
4. **Trust profit reports**: Now that costs are historical, your P&L is accurate. Use it for pricing decisions.

## Troubleshooting

**I see "No receipts yet — using manual cost price."**
- This product has no PO-based lots. It was either added manually or never received via a PO.
- The system will use the **Cost price** field for all sales of this product.
- To track it via lots, create and receive a PO.

**A lot shows "Remaining: 0"**
- All units from that lot have been sold. It's displayed for history/audit.
- New sales draw from the next-oldest lot.

**Profit changed after I edited Cost price**
- Likely you edited it, then sold new stock, which used the new cost as a fallback.
- Past sales still use their snapshot costs (unchanged).
- Check the date of the sale: if after your edit, that's why.
