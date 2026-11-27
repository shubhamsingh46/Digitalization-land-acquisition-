import assert from "node:assert/strict";
import { test } from "node:test";
import { buildParcelMapFilter } from "../modules/projects/gis.service.js";
import { parcelMapQuerySchema } from "../modules/projects/project.schemas.js";

test("map endpoint query validates filters, complete viewport bounds, and a bounded feature limit", () => {
  const valid = parcelMapQuerySchema.parse({
    projectId: "507f1f77bcf86cd799439011",
    district: "Demo District",
    village: "Sample Village",
    acquisitionStatus: "acquired",
    west: "84.5",
    south: "19.5",
    east: "86.5",
    north: "21.5",
    limit: "250",
  });
  assert.equal(valid.limit, 250);
  assert.equal(parcelMapQuerySchema.safeParse({ west: "84", east: "86" }).success, false);
  assert.equal(
    parcelMapQuerySchema.safeParse({ west: "86", south: "19", east: "84", north: "21" }).success,
    false,
  );
  assert.equal(
    parcelMapQuerySchema.safeParse({ west: "84", south: "22", east: "86", north: "21" }).success,
    false,
  );
  assert.equal(parcelMapQuerySchema.safeParse({ limit: "1001" }).success, false);
});

test("map query compiles filters into exact location, project, status, and indexed GeoJSON intersection constraints", () => {
  const input = parcelMapQuerySchema.parse({
    projectId: "507f1f77bcf86cd799439011",
    district: "North (Sample)+",
    village: "Village.1",
    acquisitionStatus: "acquired",
    west: "84",
    south: "19",
    east: "86",
    north: "21",
  });
  const filter = buildParcelMapFilter(input);
  assert.equal(String(filter.projectId), "507f1f77bcf86cd799439011");
  assert.equal((filter.district as RegExp).test("North (Sample)+"), true);
  assert.equal((filter.district as RegExp).test("North Sample"), false);
  assert.equal((filter.village as RegExp).test("Village.1"), true);
  assert.equal(filter.acquisitionStatus, "acquired");
  const geo = filter.geometry as {
    $geoIntersects: { $geometry: { type: string; coordinates: number[][][] } };
  };
  assert.equal(geo.$geoIntersects.$geometry.type, "Polygon");
  assert.deepEqual(geo.$geoIntersects.$geometry.coordinates[0], [
    [84, 19],
    [86, 19],
    [86, 21],
    [84, 21],
    [84, 19],
  ]);
});

test("map query without viewport includes only parcels with stored geometry", () => {
  const filter = buildParcelMapFilter(parcelMapQuerySchema.parse({ district: "D1" }));
  assert.deepEqual(filter.geometry, { $exists: true, $ne: null });
  assert.equal((filter.district as RegExp).test("d1"), true);
});
