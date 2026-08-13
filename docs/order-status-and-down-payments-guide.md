# Order Status & Down Payments Guide

This guide explains how to accept a down payment — either at the register or on an
existing order — and how order status works once a balance is outstanding.

## Overview

Not every sale gets paid in full up front. This feature lets you:

- **Collect a partial payment at checkout** instead of requiring the full total.
- **Collect additional payments later** on an order that still has a balance.
- **See at a glance** which orders are fully paid (`Completed`) and which still
  have money owed (`Incomplete`).
- **Manually flag** an order's status if you need to override the automatic
  behavior.

## Taking a Down Payment at the Register

1. Ring up the sale as usual and open the tender screen (**Charge**).
2. At the top of the tender screen, choose **Down Payment** instead of **Full
   Payment**.
3. A single cash field appears, pre-filled with the full total.
4. Edit the amount down to whatever the customer is paying now (must be more
   than $0 and no more than the total).
5. Press **Confirm**.

**What happens:**
- If the amount is less than the total, the sale is created with status
  **Incomplete** and the amount you entered is recorded as its first payment.
- If you enter the full total, the sale is created as **Completed**, same as a
  normal full-payment sale.
- Stock is deducted immediately either way — a down payment sale is a real sale,
  not a hold.

## Managing an Incomplete Order

Open the order from the **Orders** page — order detail shows the current status,
what's been paid, and (if incomplete) what's still owed.

### Recording Another Payment

1. On the Order Detail page, click **Payment** (only shown while the order is
   Incomplete and has a balance).
2. A modal opens with an amount field, pre-filled with the full remaining
   balance.
3. Edit the amount down if the customer is paying part of what's left (must be
   more than $0 and can't exceed the remaining balance).
4. Click **Add Payment**.

The payment is timestamped automatically — there's no date field to fill in.

### Payment History

The Details panel lists every payment made on the order, in the order they were
made, with amount and date/time.

### Automatic Completion

Once payments add up to the full total, the order automatically switches to
**Completed** and the **Payment** button disappears — there's nothing left to do.

### Manually Toggling Status

The **Mark Incomplete** / **Mark Completed** button lets you override the status
directly, independent of the payment math:

- Marking a fully-paid order **Incomplete** is allowed (e.g. to flag it for
  review) — since there's no balance left, the Payment button stays hidden.
- Marking an order **Completed** while a balance is still owed is allowed too
  (e.g. writing off the remainder) — the order will no longer show as owing
  money, and it will now count toward reports.

## What Counts as a "Sale" in Reports

Reports only count orders with status **Completed**. An **Incomplete** order
doesn't show up in sales totals until it's fully paid (or manually marked
Completed) — an unpaid balance isn't revenue yet.

## Permissions & Access

Toggling status and recording payments on Order Detail both require the
**refund.create** permission — the same permission needed to refund an order or
edit a line's quantity/price. If you don't see the toggle or Payment button,
you likely don't have this permission; contact your manager. Taking a down
payment at the register only requires the normal permission to ring up a sale.

## Error Handling

### "This order has been voided and can no longer accept payments"

**Cause:** The order was refunded/voided.

**Fix:** A voided order can't take payments or have its status toggled — its
lifecycle ended when it was refunded.

### "This order is already fully paid"

**Cause:** You tried to add a payment to an order with no remaining balance.

**Fix:** Nothing to do — if the status still shows Incomplete, use **Mark
Completed** instead.

### "Payment amount cannot exceed the remaining balance"

**Cause:** You entered more than what's still owed.

**Fix:** Enter an amount at or below the remaining balance shown in the modal.

### "Down payment must be greater than zero" / "cannot exceed the total"

**Cause:** At the register, the down payment amount entered was $0 or more than
the sale total.

**Fix:** Enter an amount between $0.01 and the full total. If the customer is
paying in full, switch to the **Full Payment** tab instead.

## Limitations & Future Improvements

**Current Limitations:**
- Down payments are always recorded as cash — there's no method selector.
- Refunding a partially-paid Incomplete order voids the whole thing; there's no
  partial refund.

**Future Enhancements:**
- Card/split-method down payments.
- Reminders for orders that have sat Incomplete for a while.
