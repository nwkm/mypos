# Roles, Permissions & Configuration Guide

This guide explains what each role can see and do, and how to use the new
admin Configuration page to customize which fields show up on Products,
Terminal, and Customers.

## Roles

### Cashier

- **Terminal**: full access — ring up sales, open/close your shift, record
  cash pay-ins/pay-outs.
- **Orders**: view-only. You can look up any order and see its details, but
  you can't refund it, edit a line's quantity/price, toggle its status, or
  record a payment against it.
- **Products & Inventory**: view-only. You can browse the product catalog
  and check stock levels, but you can't create/edit a product or receive
  stock/make an inventory adjustment.
- Everything else (Categories, Suppliers, Purchases, Customers, Employees,
  Reports, Analytics, Configuration) isn't shown in your sidebar, and typing
  the URL directly will just send you back to the terminal.

### Manager

Full access to everything a Cashier has, plus:

- Create/edit products and categories.
- Manage suppliers and purchase orders.
- Manage customers.
- Refund orders, edit order lines, toggle order status, record payments.
- Adjust inventory (receive stock, make adjustments).
- Manage employee accounts (create/edit users, assign roles).
- View Reports and Analytics.

Managers have every feature Admins have **except** Configuration.

### Admin

Everything a Manager has, plus the **Configuration** page (see below).

## Configuration Page (Admin Only)

Found in the sidebar under a new "Admin" group. It has three sections, each
with a handful of show/hide toggles:

### Products

| Toggle | What it hides when off |
|---|---|
| Show tax rate | The tax rate field on the product create/edit form |
| Show description | The description field on the product create/edit form |
| Show active column | The active/inactive status column on the Products list |

### Terminal

| Toggle | What it hides when off |
|---|---|
| Show card payment | The Card button on the register, and the card amount field on the tender screen |
| Show tax | The tax line in the cart summary on the register |

### Customers

| Toggle | What it hides when off |
|---|---|
| Show loyalty | The loyalty points column on the Customers list |
| Show email | The email field on the customer form, and the email column/export on the Customers list |

### How it works

- Toggle any switch and it saves immediately — you'll see a confirmation
  message, or an error message if the save failed (e.g. you lost
  connection).
- **Changes apply to every user at your store**, not just you — a cashier
  or manager who's already logged in will see the change the next time that
  screen refreshes.
- Turning a toggle back on restores the field/column immediately; nothing is
  deleted when you hide something (e.g. hiding "Show tax rate" doesn't clear
  any product's tax rate, it just stops showing the field).
- Hiding "Show tax" on the terminal only hides the line-item display — tax
  is still calculated and charged as normal, it's a display preference, not
  a tax setting.

## Permissions Reference

| Action | Permission required |
|---|---|
| Ring up a sale, open/close shift, cash pay-in/pay-out | `sale.create` / `shift.manage` (Cashier+) |
| Create/edit products, categories | `catalog.manage` (Manager+) |
| Manage suppliers/purchase orders | `purchasing.manage` (Manager+) |
| Manage customers | `customers.manage` (Manager+) |
| Refund an order, edit a line, toggle status, add a payment | `refund.create` (Manager+) |
| Adjust inventory | `inventory.adjust` (Manager+) |
| Manage employee accounts | `users.manage` (Manager+) |
| View Reports/Analytics | `reports.view` (Manager+) |
| Change Configuration toggles | `config.manage` (Admin only) |

If you don't see an action you expect, check with an admin about your
assigned role — this table shows the minimum tier for each action.

## Error Handling

### "You don't have permission" / getting redirected to the terminal

**Cause:** You navigated (directly via URL, or a stale bookmark) to a page
your role doesn't have access to.

**Fix:** This is expected — ask a manager or admin if you believe you should
have access, and have them adjust your role from the Employees page.

### Configuration toggle doesn't save

**Cause:** Only Admin accounts can change Configuration; a network/database
hiccup can also cause a save to fail transiently.

**Fix:** Confirm you're logged in as Admin. If it still fails, retry — the
toggle reverts to its last saved state if the save didn't go through.

## Limitations & Future Improvements

**Current Limitations:**
- Configuration is store-wide only — there's no way to set different
  defaults per terminal or per role.
- The "Show tax" terminal toggle doesn't extend to the printed
  invoice/receipt, which always shows tax.

**Future Enhancements:**
- Per-role or per-terminal configuration overrides.
