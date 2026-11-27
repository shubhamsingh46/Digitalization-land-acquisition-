import assert from "node:assert/strict";
import { test } from "node:test";
import { canAccessDocument } from "../modules/documents/document-access.js";
import { enabledNotificationRecipients } from "../modules/notifications/notification-rules.js";
import { hasPermission } from "../modules/auth/auth.types.js";
import { DocumentRecordModel } from "../models/document.model.js";

const userA = "65d4c52bce1728b4a1258e01";
const userB = "65d4c52bce1728b4a1258e02";

test("document access is restricted to the linked landowner while government access remains role-gated", () => {
  assert.equal(canAccessDocument({ id: userA, role: "landowner" }, userA), true);
  assert.equal(canAccessDocument({ id: userA, role: "landowner" }, userB), false);
  assert.equal(canAccessDocument({ id: userA, role: "landowner" }, null), false);
  assert.equal(canAccessDocument({ id: userA, role: "land_acquisition_officer" }, null), true);
  assert.equal(canAccessDocument({ id: userA, role: "field_officer" }, null), false);
  assert.equal(canAccessDocument({ id: userA, role: "project_implementing_agency" }, null), false);
  assert.equal(hasPermission("landowner", "documents:review"), false);
  assert.equal(hasPermission("landowner", "documents:read"), true);
});

test("document serialization never exposes its private storage key", () => {
  const record = new DocumentRecordModel({
    projectId: userA,
    category: "title_deed",
    title: "Synthetic title record",
    status: "uploaded",
    documentGroupId: userB,
    version: 1,
    originalName: "title.pdf",
    storageKey: "65d4c52b-ce17-28b4-a125-8e0123456789.upload",
    mimeType: "application/pdf",
    sizeBytes: 20,
    sha256: "a".repeat(64),
    uploadedBy: userA,
  });
  assert.equal(record.toObject().storageKey, undefined);
  assert.equal(record.toJSON().storageKey, undefined);
});

test("notification category preferences filter only opted-out recipients and respect actor exclusion", () => {
  const recipients = [userA, userA, userB, "invalid"];
  const preferences = [
    { userId: userA, compensation: false },
    { userId: userB, compensation: true },
  ];
  assert.deepEqual(enabledNotificationRecipients(recipients, "compensation", preferences), [userB]);
  assert.deepEqual(enabledNotificationRecipients(recipients, "workflow", preferences, userB), [userA]);
});

test("compensation controls separate reading, assessment, approval, and demo payment roles", () => {
  assert.equal(hasPermission("field_officer", "compensation:read"), false);
  assert.equal(hasPermission("field_officer", "compensation:create"), false);
  assert.equal(hasPermission("field_officer", "documents:read"), false);
  assert.equal(hasPermission("field_officer", "documents:upload"), false);
  assert.equal(hasPermission("project_implementing_agency", "compensation:read"), false);
  assert.equal(hasPermission("project_implementing_agency", "documents:read"), false);
  assert.equal(hasPermission("land_acquisition_officer", "compensation:create"), true);
  assert.equal(hasPermission("land_acquisition_officer", "compensation:approve"), true);
  assert.equal(hasPermission("district_collector", "compensation:approve"), true);
  assert.equal(hasPermission("landowner", "compensation:payment:record-demo"), false);
});
