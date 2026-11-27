import assert from "node:assert/strict";
import { test } from "node:test";
import { Landowner } from "../models/landowner.model.js";
import { requirePermission } from "../modules/auth/authorization.middleware.js";
import {
  landownerInputSchema,
  parcelInputSchema,
  createProjectSchema,
} from "../modules/projects/project.schemas.js";
import { decryptPii, encryptPii } from "../modules/projects/pii-crypto.js";
import { hasPermission } from "../modules/auth/auth.types.js";

const validProject = {
  projectName: "Demo Road Corridor",
  projectIdentifier: "OD-HWY-001",
  projectType: "highway",
  description: "Synthetic demonstration project used for local feature validation.",
  state: "Odisha",
  district: "Demo District",
  village: "Sample Village",
  implementingAgency: "Demo Public Works Unit",
  projectBudget: 1500000,
  requiredLandAreaAcres: 28.5,
  projectStartDate: "2026-01-01",
  expectedCompletionDate: "2027-03-01",
  currentAcquisitionStage: "survey",
  projectStatus: "in_progress",
};

test("project schema normalizes identifiers and rejects invalid schedules and money", () => {
  assert.equal(
    createProjectSchema.parse({ ...validProject, projectIdentifier: "od-hwy-001" }).projectIdentifier,
    "OD-HWY-001",
  );
  assert.equal(
    createProjectSchema.safeParse({ ...validProject, expectedCompletionDate: "2025-01-01" }).success,
    false,
  );
  assert.equal(
    createProjectSchema.safeParse({ ...validProject, projectStartDate: "2026-02-30" }).success,
    false,
  );
  assert.equal(createProjectSchema.safeParse({ ...validProject, projectBudget: Number.NaN }).success, false);
  assert.equal(createProjectSchema.safeParse({ ...validProject, unrelated: true }).success, false);
  const boundary = {
    type: "Polygon",
    coordinates: [
      [
        [85, 20],
        [86, 20],
        [86, 21],
        [85, 21],
        [85, 20],
      ],
    ],
  };
  assert.equal(createProjectSchema.safeParse({ ...validProject, boundary }).success, true);
  assert.equal(
    createProjectSchema.safeParse({ ...validProject, boundary: { type: "Point", coordinates: [85, 20] } })
      .success,
    false,
  );
});

test("parcel schema validates location and rejects out-of-range coordinates", () => {
  const input = {
    parcelIdentifier: "PCL-001",
    surveyNumber: "12/4A",
    village: "Sample Village",
    district: "Demo District",
    landAreaAcres: 1.25,
    landClassification: "agricultural",
    acquisitionStatus: "identified",
    compensationStatus: "not_assessed",
    geometry: { type: "Point", coordinates: [0, 0] },
  };
  assert.equal(parcelInputSchema.safeParse(input).success, true);
  assert.equal(
    parcelInputSchema.safeParse({ ...input, geometry: { type: "Point", coordinates: [240, 20] } }).success,
    false,
  );
  const polygon = {
    type: "Polygon" as const,
    coordinates: [
      [
        [85, 20],
        [86, 20],
        [86, 21],
        [85, 21],
        [85, 20],
      ],
    ],
  };
  assert.equal(parcelInputSchema.safeParse({ ...input, geometry: polygon }).success, true);
  assert.equal(
    parcelInputSchema.safeParse({
      ...input,
      geometry: {
        ...polygon,
        coordinates: [
          [
            [85, 20],
            [86, 20],
            [86, 21],
            [85, 21],
          ],
        ],
      },
    }).success,
    false,
  );
  assert.equal(
    parcelInputSchema.safeParse({
      ...input,
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [181, 20],
            [86, 20],
            [86, 21],
            [181, 20],
          ],
        ],
      },
    }).success,
    false,
  );
});

test("landowner schema requires valid contact details and bounded relationship lists", () => {
  const input = {
    name: "Synthetic Demo Owner",
    email: "owner@example.test",
    phone: "+91 98765 43210",
    address: "Sample address, Demo District",
    verificationStatus: "pending_review",
    relatedParcelIds: [],
    documents: [{ documentType: "title_deed", status: "received" }],
  };
  assert.equal(landownerInputSchema.safeParse(input).success, true);
  assert.equal(landownerInputSchema.safeParse({ ...input, phone: "x" }).success, false);
  assert.equal(
    landownerInputSchema.safeParse({
      ...input,
      relatedParcelIds: ["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439011"],
    }).success,
    false,
  );
});

test("landowner PII is encrypted using AES-GCM and tampering is rejected", () => {
  process.env.PII_ENCRYPTION_KEY = "a5".repeat(32);
  const encrypted = encryptPii("+91 98765 43210");
  assert.notEqual(encrypted, "+91 98765 43210");
  assert.equal(decryptPii(encrypted), "+91 98765 43210");
  const [iv, tag, ciphertext] = encrypted.split(".");
  assert.ok(iv && tag && ciphertext);
  const changedFirstByte = ciphertext[0] === "A" ? "B" : "A";
  assert.throws(() => decryptPii(`${iv}.${tag}.${changedFirstByte}${ciphertext.slice(1)}`));
});

test("landowner model serialization omits encrypted PII fields", () => {
  const owner = new Landowner({
    nameEncrypted: "encrypted-name",
    emailEncrypted: "encrypted-email",
    phoneEncrypted: "encrypted-phone",
    addressEncrypted: "encrypted-address",
    verificationStatus: "unverified",
    createdBy: "507f1f77bcf86cd799439011",
  });
  const serialized = owner.toJSON() as Record<string, unknown>;
  assert.equal("nameEncrypted" in serialized, false);
  assert.equal("emailEncrypted" in serialized, false);
  assert.equal("phoneEncrypted" in serialized, false);
  assert.equal("addressEncrypted" in serialized, false);
});

test("landowner PII permissions are restricted to approved land administration roles", () => {
  assert.equal(hasPermission("landowner", "landowners:read"), false);
  assert.equal(hasPermission("field_officer", "landowners:read"), false);
  assert.equal(hasPermission("project_implementing_agency", "landowners:read"), false);
  assert.equal(hasPermission("land_acquisition_officer", "landowners:read"), true);
  assert.equal(hasPermission("district_collector", "landowners:update"), true);

  const request = { auth: { user: { role: "field_officer" } } } as never;
  let middlewareError: unknown;
  requirePermission("landowners:read")(request, {} as never, (error?: unknown) => {
    middlewareError = error;
  });
  assert.equal((middlewareError as { statusCode: number }).statusCode, 403);
});
