import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPermission, ROLE_PERMISSIONS } from "../modules/auth/auth.types.js";
import { canActOnWorkflowStage, nextWorkflowStageKey } from "../modules/workflow/workflow-rules.js";
import {
  workflowConfigurationSchema,
  workflowRejectionSchema,
} from "../modules/workflow/workflow.schemas.js";
import { WORKFLOW_STAGE_DEFINITIONS, WORKFLOW_STAGE_KEYS } from "../modules/workflow/workflow.types.js";

const actor = (
  id: string,
  role: "super_admin" | "district_collector" | "land_acquisition_officer" | "field_officer" | "landowner",
) => ({ id, role });

test("workflow contains all thirteen required illustrative stages in the configured order", () => {
  assert.equal(WORKFLOW_STAGE_DEFINITIONS.length, 13);
  assert.deepEqual(
    WORKFLOW_STAGE_KEYS,
    WORKFLOW_STAGE_DEFINITIONS.map((stage) => stage.key),
  );
  for (let index = 0; index < WORKFLOW_STAGE_KEYS.length - 1; index += 1) {
    assert.equal(
      nextWorkflowStageKey(WORKFLOW_STAGE_KEYS, WORKFLOW_STAGE_KEYS[index]!),
      WORKFLOW_STAGE_KEYS[index + 1],
    );
  }
  assert.equal(nextWorkflowStageKey(WORKFLOW_STAGE_KEYS, "acquisition_completion"), null);
  assert.equal(nextWorkflowStageKey([], "project_proposal"), null);
});

test("approval and rejection require permission, current pending status, and eligible or explicitly assigned officer", () => {
  const pending = {
    key: "initial_scrutiny" as const,
    status: "pending" as const,
    requiredRoles: ["district_collector" as const],
  };
  assert.equal(canActOnWorkflowStage(pending, actor("collector-1", "district_collector"), "approve"), true);
  assert.equal(canActOnWorkflowStage(pending, actor("admin-1", "super_admin"), "approve"), true);
  assert.equal(canActOnWorkflowStage(pending, actor("field-1", "field_officer"), "approve"), false);
  assert.equal(
    canActOnWorkflowStage(
      { ...pending, status: "approved" },
      actor("collector-1", "district_collector"),
      "approve",
    ),
    false,
  );
  assert.equal(
    canActOnWorkflowStage(
      { ...pending, status: "rejected" },
      actor("collector-1", "district_collector"),
      "reject",
    ),
    false,
  );

  const assigned = { ...pending, assignedOfficerId: "collector-2" };
  assert.equal(canActOnWorkflowStage(assigned, actor("collector-2", "district_collector"), "approve"), true);
  assert.equal(canActOnWorkflowStage(assigned, actor("collector-1", "district_collector"), "approve"), false);
  assert.equal(canActOnWorkflowStage(assigned, actor("admin-1", "super_admin"), "approve"), false);
});

test("rejected stage can only be resubmitted by an authorized eligible role", () => {
  const rejected = {
    key: "land_survey" as const,
    status: "rejected" as const,
    requiredRoles: ["land_acquisition_officer" as const],
  };
  assert.equal(canActOnWorkflowStage(rejected, actor("lao-1", "land_acquisition_officer"), "resubmit"), true);
  assert.equal(
    canActOnWorkflowStage(rejected, actor("collector-1", "district_collector"), "resubmit"),
    false,
  );
  assert.equal(canActOnWorkflowStage(rejected, actor("owner-1", "landowner"), "resubmit"), false);
  assert.equal(
    canActOnWorkflowStage(
      { ...rejected, status: "pending" },
      actor("lao-1", "land_acquisition_officer"),
      "resubmit",
    ),
    false,
  );
});

test("role permissions keep landowners read-only and reserve configuration for central/state administrators", () => {
  assert.equal(hasPermission("landowner", "workflow:read"), false);
  assert.equal(hasPermission("landowner", "workflow:approve"), false);
  assert.equal(hasPermission("field_officer", "workflow:configure"), false);
  assert.equal(hasPermission("district_collector", "workflow:approve"), true);
  assert.equal(hasPermission("field_officer", "workflow:resubmit"), true);
  assert.equal(hasPermission("state_government_officer", "workflow:configure"), true);
  assert.equal(ROLE_PERMISSIONS.landowner.includes("notifications:read"), true);
});

test("configuration requires each workflow stage exactly once, valid roles, and bounded labels", () => {
  const stages = WORKFLOW_STAGE_DEFINITIONS.map((stage) => ({
    key: stage.key,
    label: stage.label,
    requiredRoles: [...stage.requiredRoles],
  }));
  assert.equal(workflowConfigurationSchema.safeParse({ stages }).success, true);
  assert.equal(workflowConfigurationSchema.safeParse({ stages: stages.slice(1) }).success, false);
  assert.equal(
    workflowConfigurationSchema.safeParse({ stages: [...stages.slice(1), stages[1]] }).success,
    false,
  );
  assert.equal(
    workflowConfigurationSchema.safeParse({
      stages: stages.map((stage, index) => (index ? stage : { ...stage, requiredRoles: ["landowner"] })),
    }).success,
    false,
  );
  assert.equal(
    workflowConfigurationSchema.safeParse({
      stages: stages.map((stage, index) => (index ? stage : { ...stage, label: "no" })),
    }).success,
    false,
  );
});

test("workflow rejection requires an actionable reason", () => {
  assert.equal(workflowRejectionSchema.safeParse({ reason: "Insufficient survey detail." }).success, true);
  assert.equal(workflowRejectionSchema.safeParse({ reason: "no" }).success, false);
  assert.equal(workflowRejectionSchema.safeParse({ reason: "a".repeat(1001) }).success, false);
  assert.equal(workflowRejectionSchema.safeParse({ reason: "Reason", approve: true }).success, false);
});
