import { common } from "../dictionaries/common";
import { sidebar } from "../dictionaries/sidebar";
import { nav } from "../dictionaries/nav";
import { auth } from "../dictionaries/auth";
import { checkout } from "../dictionaries/checkout";
import { shifts } from "../dictionaries/shifts";
import { catalog } from "../dictionaries/catalog";
import { inventory } from "../dictionaries/inventory";
import { customers } from "../dictionaries/customers";
import { orders } from "../dictionaries/orders";
import { purchases } from "../dictionaries/purchases";
import { suppliers } from "../dictionaries/suppliers";
import { reports } from "../dictionaries/reports";
import { analytics } from "../dictionaries/analytics";
import { settings } from "../dictionaries/settings";

export const km = {
  ...common.km,
  ...sidebar.km,
  ...nav.km,
  ...auth.km,
  ...checkout.km,
  ...shifts.km,
  ...catalog.km,
  ...inventory.km,
  ...customers.km,
  ...orders.km,
  ...purchases.km,
  ...suppliers.km,
  ...reports.km,
  ...analytics.km,
  ...settings.km,
};
