import {
  Activity,
  BarChart3,
  Bell,
  ClipboardList,
  FileText,
  House,
  Layers3,
  Map,
  Settings2,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import type { Role } from "@/features/auth/auth.types";

const allRoles: readonly Role[] = [
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
  "field_officer",
  "project_implementing_agency",
  "landowner",
];
const governmentRoles = allRoles.filter((role) => role !== "landowner");
const oversightRoles: readonly Role[] = [
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
];
const acquisitionOfficeRoles: readonly Role[] = [
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
];
const compensationRoles: readonly Role[] = [...acquisitionOfficeRoles, "landowner"];

const navGroups: {
  label: string;
  items: { label: string; to: string; icon: typeof House; roles: readonly Role[] }[];
}[] = [
  {
    label: "WORKSPACE",
    items: [
      { label: "Dashboard", to: "/", icon: House, roles: allRoles },
      { label: "Acquisition projects", to: "/projects", icon: ClipboardList, roles: governmentRoles },
      { label: "Land parcels", to: "/parcels", icon: Layers3, roles: governmentRoles },
      { label: "GIS land map", to: "/map", icon: Map, roles: governmentRoles },
      { label: "Landowners", to: "/landowners", icon: Users, roles: acquisitionOfficeRoles },
      { label: "My land", to: "/my-land", icon: Map, roles: ["landowner"] },
      { label: "Pending approvals", to: "/workflow/pending", icon: ClipboardList, roles: governmentRoles },
      { label: "Notifications", to: "/notifications", icon: Bell, roles: allRoles },
    ],
  },
  {
    label: "OPERATIONS",
    items: [
      { label: "Compensation", to: "/compensation", icon: Wallet, roles: compensationRoles },
      { label: "Rehabilitation & R&R", to: "/resettlement", icon: ShieldCheck, roles: governmentRoles },
      {
        label: "Documents",
        to: "/documents",
        icon: FileText,
        roles: [...acquisitionOfficeRoles, "landowner"],
      },
      { label: "Analytics & reports", to: "/analytics", icon: BarChart3, roles: oversightRoles },
    ],
  },
  {
    label: "ADMINISTRATION",
    items: [
      {
        label: "Users & roles",
        to: "/admin/users",
        icon: Users,
        roles: ["super_admin", "central_government_officer"],
      },
      { label: "Role permissions", to: "/admin/roles", icon: ShieldCheck, roles: ["super_admin"] },
      { label: "Workflow audit", to: "/admin/audit", icon: Activity, roles: ["super_admin"] },
      { label: "System settings", to: "/admin/settings", icon: Settings2, roles: ["super_admin"] },
    ],
  },
];

export function navigationItemsForRole(role: Role) {
  return navGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.roles.includes(role)) }))
    .filter((group) => group.items.length > 0);
}
