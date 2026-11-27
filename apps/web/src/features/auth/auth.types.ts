export const ROLES = [
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
  "field_officer",
  "project_implementing_agency",
  "landowner",
] as const;

export type Role = (typeof ROLES)[number];
export type AccountStatus = "pending" | "active" | "suspended" | "disabled";

export type AuthUser = {
  id: string;
  displayName: string;
  email: string;
  role: Role;
  status: AccountStatus;
  createdAt: string;
  lastLoginAt: string | null;
};

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super Admin",
  central_government_officer: "Central Government Officer",
  state_government_officer: "State Government Officer",
  district_collector: "District Collector",
  land_acquisition_officer: "Land Acquisition Officer",
  field_officer: "Field Officer",
  project_implementing_agency: "Project Implementing Agency",
  landowner: "Landowner",
};

export const ROLE_ADMIN = ["super_admin", "central_government_officer"] as const;
