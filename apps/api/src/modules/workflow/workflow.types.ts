import type { Role } from "../auth/auth.types.js";

export const WORKFLOW_STAGE_DEFINITIONS = [
  {
    key: "project_proposal",
    label: "Project proposal",
    requiredRoles: ["land_acquisition_officer", "project_implementing_agency"],
  },
  {
    key: "initial_scrutiny",
    label: "Initial scrutiny",
    requiredRoles: ["district_collector", "state_government_officer"],
  },
  { key: "land_survey", label: "Land survey", requiredRoles: ["land_acquisition_officer", "field_officer"] },
  {
    key: "landowner_verification",
    label: "Landowner verification",
    requiredRoles: ["land_acquisition_officer", "district_collector"],
  },
  {
    key: "social_impact_assessment",
    label: "Social Impact Assessment",
    requiredRoles: ["state_government_officer", "district_collector"],
  },
  {
    key: "preliminary_notification",
    label: "Preliminary notification",
    requiredRoles: ["state_government_officer", "district_collector"],
  },
  {
    key: "objection_management",
    label: "Objection management",
    requiredRoles: ["district_collector", "land_acquisition_officer"],
  },
  {
    key: "compensation_assessment",
    label: "Compensation assessment",
    requiredRoles: ["land_acquisition_officer", "district_collector"],
  },
  {
    key: "compensation_approval",
    label: "Compensation approval",
    requiredRoles: ["district_collector", "state_government_officer"],
  },
  {
    key: "compensation_disbursement",
    label: "Compensation disbursement",
    requiredRoles: ["district_collector", "state_government_officer"],
  },
  {
    key: "land_possession",
    label: "Land possession",
    requiredRoles: ["district_collector", "land_acquisition_officer"],
  },
  {
    key: "rehabilitation_resettlement",
    label: "Rehabilitation and resettlement",
    requiredRoles: ["state_government_officer", "land_acquisition_officer"],
  },
  {
    key: "acquisition_completion",
    label: "Acquisition completion",
    requiredRoles: ["district_collector", "state_government_officer"],
  },
] as const satisfies readonly { key: string; label: string; requiredRoles: readonly Role[] }[];

export type WorkflowStageKey = (typeof WORKFLOW_STAGE_DEFINITIONS)[number]["key"];
export const WORKFLOW_STAGE_KEYS = WORKFLOW_STAGE_DEFINITIONS.map((stage) => stage.key) as [
  WorkflowStageKey,
  ...WorkflowStageKey[],
];
export const WORKFLOW_ELIGIBLE_ROLES = [
  "super_admin",
  "central_government_officer",
  "state_government_officer",
  "district_collector",
  "land_acquisition_officer",
  "field_officer",
  "project_implementing_agency",
] as const satisfies readonly Role[];

export type WorkflowStatus = "in_progress" | "needs_revision" | "completed";
export type WorkflowStageStatus = "locked" | "pending" | "approved" | "rejected";
export type WorkflowHistoryAction =
  | "workflow_initialized"
  | "configuration_updated"
  | "stage_approved"
  | "stage_rejected"
  | "stage_resubmitted"
  | "comment_added";

export function legacyProjectStage(stageKey: WorkflowStageKey) {
  switch (stageKey) {
    case "project_proposal":
    case "initial_scrutiny":
      return "planning";
    case "land_survey":
      return "survey";
    case "landowner_verification":
    case "social_impact_assessment":
    case "preliminary_notification":
    case "objection_management":
      return "notification";
    case "compensation_assessment":
      return "valuation";
    case "compensation_approval":
      return "award";
    case "compensation_disbursement":
      return "compensation";
    case "land_possession":
      return "possession";
    case "rehabilitation_resettlement":
      return "rehabilitation";
    case "acquisition_completion":
      return "completed";
  }
}
