import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { Parcel } from "../models/parcel.model.js";
import { Project } from "../models/project.model.js";
import { gisService } from "../modules/projects/gis.service.js";
import { parcelMapQuerySchema } from "../modules/projects/project.schemas.js";

const mongoUri = process.env.MONGODB_GIS_TEST_URI;

test(
  "MongoDB 2dsphere map query returns only matching GeoJSON and project boundary",
  { skip: !mongoUri ? "Set MONGODB_GIS_TEST_URI to a disposable GIS integration database." : false },
  async () => {
    assert.ok(mongoUri);
    const databaseName = new URL(mongoUri).pathname.replace(/^\//, "");
    assert.equal(
      databaseName,
      "land_acquisition_gis_test",
      "Integration test must use its dedicated database.",
    );

    await mongoose.connect(mongoUri, { autoIndex: true });
    try {
      await mongoose.connection.dropDatabase();
      await Project.syncIndexes();
      await Parcel.syncIndexes();

      const project = await Project.create({
        projectName: "Synthetic GIS Spatial Test",
        projectIdentifier: "GIS-TEST-001",
        projectType: "other",
        description: "Synthetic geometry used only by the GIS integration test.",
        state: "Synthetic State",
        district: "Demo District",
        village: "Demo Village",
        implementingAgency: "Demo Test Agency",
        projectBudget: 1,
        requiredLandAreaAcres: 2,
        projectStartDate: new Date("2026-01-01"),
        expectedCompletionDate: new Date("2027-01-01"),
        boundary: {
          type: "Polygon",
          coordinates: [
            [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
              [-1, -1],
            ],
          ],
        },
        currentAcquisitionStage: "planning",
        projectStatus: "planned",
        responsibleOfficer: new mongoose.Types.ObjectId(),
        createdBy: new mongoose.Types.ObjectId(),
      });
      const createdBy = new mongoose.Types.ObjectId();
      await Parcel.insertMany([
        {
          parcelIdentifier: "GIS-IN-POINT",
          projectId: project._id,
          surveyNumber: "SYN-POINT",
          village: "Demo Village",
          district: "Demo District",
          landAreaAcres: 0.5,
          landClassification: "agricultural",
          acquisitionStatus: "acquired",
          compensationStatus: "paid",
          geometry: { type: "Point", coordinates: [0.5, 0.5] },
          createdBy,
        },
        {
          parcelIdentifier: "GIS-IN-POLYGON",
          projectId: project._id,
          surveyNumber: "SYN-POLYGON",
          village: "Demo Village",
          district: "Demo District",
          landAreaAcres: 0.75,
          landClassification: "agricultural",
          acquisitionStatus: "identified",
          compensationStatus: "not_assessed",
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [0.2, 0.2],
                [0.8, 0.2],
                [0.8, 0.8],
                [0.2, 0.8],
                [0.2, 0.2],
              ],
            ],
          },
          createdBy,
        },
        {
          parcelIdentifier: "GIS-OUTSIDE",
          projectId: project._id,
          surveyNumber: "SYN-OUTSIDE",
          village: "Demo Village",
          district: "Demo District",
          landAreaAcres: 0.25,
          landClassification: "agricultural",
          acquisitionStatus: "identified",
          compensationStatus: "not_assessed",
          geometry: { type: "Point", coordinates: [10, 10] },
          createdBy,
        },
        {
          parcelIdentifier: "GIS-NO-GEOMETRY",
          projectId: project._id,
          surveyNumber: "SYN-NONE",
          village: "Demo Village",
          district: "Demo District",
          landAreaAcres: 0.1,
          landClassification: "agricultural",
          acquisitionStatus: "identified",
          compensationStatus: "not_assessed",
          geometry: null,
          createdBy,
        },
      ]);

      const result = await gisService.getParcelFeatureCollection(
        parcelMapQuerySchema.parse({
          projectId: String(project._id),
          district: "demo district",
          village: "DEMO VILLAGE",
          west: "-1",
          south: "-1",
          east: "1",
          north: "1",
        }),
      );

      assert.deepEqual(result.features.map((feature) => feature.properties.parcelIdentifier).sort(), [
        "GIS-IN-POINT",
        "GIS-IN-POLYGON",
      ]);
      assert.equal(
        result.projectBoundary && "type" in result.projectBoundary ? result.projectBoundary.type : null,
        "Polygon",
      );
      assert.equal(
        result.features.every(
          (feature) => !("ownerName" in feature.properties) && !("phone" in feature.properties),
        ),
        true,
      );
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
