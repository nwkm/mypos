import type { LucideIcon } from "lucide-react";
import {
  Boxes,
  ClipboardList,
  LayoutGrid,
  LineChart,
  PackageSearch,
  ReceiptText,
  Settings,
  ShoppingCart,
  Tags,
  Truck,
  Users,
  UserSquare2,
} from "lucide-react";
import type { TKey } from "../../i18n/useT";

export interface NavItem {
  label: TKey;
  to: string;
  icon: LucideIcon;
  /** Hidden from the sidebar (and should reject server-side) unless the
   * session's role carries this permission. */
  permission?: string;
}

export interface NavGroup {
  label: TKey;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "nav.group.main",
    items: [
      { label: "nav.terminal", to: "/", icon: LayoutGrid },
      { label: "nav.orders", to: "/orders", icon: ReceiptText },
    ],
  },
  {
    label: "nav.group.catalog",
    items: [
      { label: "nav.products", to: "/products", icon: PackageSearch },
      { label: "nav.categories", to: "/categories", icon: Tags, permission: "catalog.manage" },
      { label: "nav.inventory", to: "/inventory", icon: Boxes },
    ],
  },
  {
    label: "nav.group.purchasing",
    items: [
      { label: "nav.suppliers", to: "/suppliers", icon: Truck, permission: "purchasing.manage" },
      { label: "nav.purchases", to: "/purchases", icon: ShoppingCart, permission: "purchasing.manage" },
    ],
  },
  {
    label: "nav.group.people",
    items: [
      { label: "nav.customers", to: "/customers", icon: Users, permission: "customers.manage" },
      { label: "nav.employees", to: "/employees", icon: UserSquare2, permission: "users.manage" },
    ],
  },
  {
    label: "nav.group.insights",
    items: [
      { label: "nav.reports", to: "/reports", icon: ClipboardList, permission: "reports.view" },
      { label: "nav.analytics", to: "/analytics", icon: LineChart, permission: "reports.view" },
    ],
  },
  {
    label: "nav.group.admin",
    items: [
      { label: "nav.configuration", to: "/configuration", icon: Settings, permission: "config.manage" },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
