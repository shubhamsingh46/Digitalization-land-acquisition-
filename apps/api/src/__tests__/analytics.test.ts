import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPermission } from "../modules/auth/auth.types.js";
import { analyticsFilterSchema } from "../modules/analytics/analytics.schemas.js";
import { csvCell, projectMatch, toCsv } from "../modules/analytics/analytics.service.js";

test("analytics permissions are limited to designated administration and acquisition oversight roles", () => {
  for (const role of [
    "super_admin",
    "central_government_officer",
    "state_government_officer",
    "district_collector",
    "land_acquisition_officer",
  ] as const) {
    assert.equal(hasPermission(role, "analytics:read"), true);
    assert.equal(hasPermission(role, "reports:export"), true);
  }
  assert.equal(hasPermission("field_officer", "analytics:read"), false);
  assert.equal(hasPermission("project_implementing_agency", "reports:export"), false);
  assert.equal(hasPermission("landowner", "analytics:read"), false);
});

test("analytics filters validate dimensions and inclusive date bounds", () => {
  const filters = analyticsFilterSchema.parse({
    state: "Odisha",
    district: "Puri",
    projectType: "highway",
    projectStatus: "in_progress",
    fromDate: "2026-01-01",
    toDate: "2026-12-31",
  });
  const match = projectMatch(filters);
  assert.equal(match.state, "Odisha");
  assert.equal(match.district, "Puri");
  assert.equal(match.projectType, "highway");
  assert.equal(match.projectStatus, "in_progress");
  assert.equal((match.projectStartDate as { $gte: Date }).$gte.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal((match.projectStartDate as { $lte: Date }).$lte.toISOString(), "2026-12-31T23:59:59.999Z");
  assert.throws(() => analyticsFilterSchema.parse({ fromDate: "2026-12-31", toDate: "2026-01-01" }));
  assert.throws(() => analyticsFilterSchema.parse({ projectStatus: "unknown" }));
});

test("CSV output includes demo classification, quotes cells, and blocks spreadsheet formulas", () => {
  assert.equal(csvCell('sample,"row"'), '"sample,""row"""');
  assert.equal(
    csvCell('=HYPERLINK("https://example.invalid")'),
    '"\'=HYPERLINK(""https://example.invalid"")"',
  );
  const csv = toCsv(
    [{ projectIdentifier: "DEMO-001", projectName: "Sample, project" }],
    { dataClassification: "DEMO", generatedAt: "2026-01-01T00:00:00.000Z" },
    ["projectIdentifier", "projectName"],
  );
  assert.match(csv, /^"dataClassification","generatedAt","projectIdentifier","projectName"/);
  assert.match(csv, /"DEMO","2026-01-01T00:00:00.000Z","DEMO-001","Sample, project"/);
});
