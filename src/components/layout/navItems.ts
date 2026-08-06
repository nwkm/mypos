import type { LucideIcon } from "lucide-react";
import {
  Boxes,
  ClipboardList,
  LayoutGrid,
  LineChart,
  PackageSearch,
  ReceiptText,
  ShoppingCart,
  Tags,
  Truck,
  Users,
  UserSquare2,
} from "lucide-react";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Hidden from the sidebar (and should reject server-side) unless the
   * session's role carries this permission. */
  permission?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Main",
    items: [
      { label: "Terminal", to: "/", icon: LayoutGrid },
      { label: "Orders", to: "/orders", icon: ReceiptText },
    ],
  },
  {
    label: "Catalog",
    items: [
      { label: "Products", to: "/products", icon: PackageSearch, permission: "catalog.manage" },
      { label: "Categories", to: "/categories", icon: Tags, permission: "catalog.manage" },
      { label: "Inventory", to: "/inventory", icon: Boxes },
    ],
  },
  {
    label: "Purchasing",
    items: [
      { label: "Suppliers", to: "/suppliers", icon: Truck, permission: "purchasing.manage" },
      { label: "Purchases", to: "/purchases", icon: ShoppingCart, permission: "purchasing.manage" },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Customers", to: "/customers", icon: Users, permission: "customers.manage" },
      { label: "Employees", to: "/employees", icon: UserSquare2, permission: "users.manage" },
    ],
  },
  {
    label: "Insights",
    items: [
      { label: "Reports", to: "/reports", icon: ClipboardList, permission: "reports.view" },
      { label: "Analytics", to: "/analytics", icon: LineChart, permission: "reports.view" },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
