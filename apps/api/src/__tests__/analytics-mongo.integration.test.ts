import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { Compensation } from "../models/compensation.model.js";
import { Parcel } from "../models/parcel.model.js";
import { Project } from "../models/project.model.js";
import { WorkflowCase } from "../models/workflow-case.model.js";
import { analyticsFilterSchema } from "../modules/analytics/analytics.schemas.js";
import { analyticsService } from "../modules/analytics/analytics.service.js";

const mongoUri = process.env.MONGODB_ANALYTICS_TEST_URI;

test(
  "MongoDB analytics aggregates known synthetic metrics and filtered reports",
  {
    skip: !mongoUri
      ? "Set MONGODB_ANALYTICS_TEST_URI to a disposable analytics integration database."
      : false,
  },
  async () => {
    assert.ok(mongoUri);
    const databaseName = new URL(mongoUri).pathname.replace(/^\//, "");
    assert.equal(
      databaseName,
      "land_acquisition_analytics_test",
      "Integration test must use its dedicated database.",
    );
    await mongoose.connect(mongoUri, { autoIndex: true });
    try {
      await mongoose.connection.dropDatabase();
      await Promise.all([
        Project.syncIndexes(),
        Parcel.syncIndexes(),
        Compensation.syncIndexes(),
        WorkflowCase.syncIndexes(),
      ]);

      const actorId = new mongoose.Types.ObjectId();
      const landownerOne = new mongoose.Types.ObjectId();
      const landownerTwo = new mongoose.Types.ObjectId();
      const now = new Date();
      const projectStart = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000);
      const project = await Project.create({
        projectName: "DEMO Analytics Highway",
        projectIdentifier: "DEMO-AN-001",
        projectType: "highway",
        description: "Synthetic analytics integration project.",
        state: "DEMO Odisha",
        district: "DEMO Puri",
        village: "DEMO Village One",
        implementingAgency: "DEMO Agency",
        projectBudget: 1_000_000,
        requiredLandAreaAcres: 10,
        projectStartDate: projectStart(40),
        expectedCompletionDate: projectStart(2),
        currentAcquisitionStage: "survey",
        projectStatus: "in_progress",
        responsibleOfficer: actorId,
        createdBy: actorId,
      });
      const completedProject = await Project.create({
        projectName: "DEMO Completed Irrigation",
        projectIdentifier: "DEMO-AN-002",
        projectType: "irrigation",
        description: "Synthetic completed analytics integration project.",
        state: "DEMO Odisha",
        district: "DEMO Cuttack",
        village: "DEMO Village Two",
        implementingAgency: "DEMO Agency",
        projectBudget: 2_000_000,
        requiredLandAreaAcres: 20,
        projectStartDate: projectStart(90),
        expectedCompletionDate: projectStart(-20),
        currentAcquisitionStage: "completed",
        projectStatus: "completed",
        responsibleOfficer: actorId,
        createdBy: actorId,
      });

      const acquiredParcel = await Parcel.create({
        parcelIdentifier: "DEMO-AN-P01",
        projectId: project._id,
        surveyNumber: "DEMO-S-01",
        village: project.village,
        district: project.district,
        landAreaAcres: 3.5,
        landClassification: "agricultural",
        acquisitionStatus: "acquired",
        createdBy: actorId,
      });
      await Parcel.create({
        parcelIdentifier: "DEMO-AN-P02",
        projectId: project._id,
        surveyNumber: "DEMO-S-02",
        village: project.village,
        district: project.district,
        landAreaAcres: 2.5,
        landClassification: "agricultural",
        acquisitionStatus: "identified",
        createdBy: actorId,
      });
      await Parcel.create({
        parcelIdentifier: "DEMO-AN-P03",
        projectId: completedProject._id,
        surveyNumber: "DEMO-S-03",
        village: completedProject.village,
        district: completedProject.district,
        landAreaAcres: 8,
        landClassification: "agricultural",
        acquisitionStatus: "acquired",
        createdBy: actorId,
      });

      await Compensation.create([
        {
          projectId: project._id,
          parcelId: acquiredParcel._id,
          landownerId: landownerOne,
          assessedAmount: 1_000,
          approvedAmount: 600,
          approvalStatus: "approved",
          paymentStatus: "demo_recorded",
          paymentDate: now,
          createdBy: actorId,
        },
        {
          projectId: project._id,
          parcelId: acquiredParcel._id,
          landownerId: landownerTwo,
          assessedAmount: 500,
          approvalStatus: "submitted",
          paymentStatus: "pending",
          createdBy: actorId,
        },
      ]);

      await WorkflowCase.create([
        {
          projectId: project._id,
          createdBy: actorId,
          currentStageKey: "land_survey",
          status: "in_progress",
          configurationVersion: 1,
          stages: [
            {
              key: "land_survey",
              label: "Land survey",
              sequence: 3,
              status: "pending",
              requiredRoles: ["field_officer"],
            },
            {
              key: "rehabilitation_resettlement",
              label: "Rehabilitation and resettlement",
              sequence: 12,
              status: "approved",
              requiredRoles: ["state_government_officer"],
            },
          ],
        },
        {
          projectId: completedProject._id,
          createdBy: actorId,
          currentStageKey: "rehabilitation_resettlement",
          status: "in_progress",
          configurationVersion: 1,
          stages: [
            {
              key: "rehabilitation_resettlement",
              label: "Rehabilitation and resettlement",
              sequence: 12,
              status: "pending",
              requiredRoles: ["state_government_officer"],
            },
          ],
        },
      ]);

      const dashboard = await analyticsService.dashboard(analyticsFilterSchema.parse({}));
      assert.equal(dashboard.dataClassification, "DEMO");
      assert.equal(dashboard.metrics.totalProjects, 2);
      assert.equal(dashboard.metrics.activeProjects, 1);
      assert.equal(dashboard.metrics.completedProjects, 1);
      assert.equal(dashboard.metrics.delayedProjects, 1);
      assert.equal(dashboard.metrics.totalLandRequiredAcres, 30);
      assert.equal(dashboard.metrics.landAcquiredAcres, 11.5);
      assert.equal(dashboard.metrics.compensationAssessedInr, 1_500);
      assert.equal(dashboard.metrics.compensationApprovedInr, 600);
      assert.equal(dashboard.metrics.demoPaymentRecordedInr, 600);
      assert.equal(dashboard.metrics.pendingApprovals, 3);
      assert.equal(dashboard.metrics.rehabilitationCases, 2);
      assert.equal(dashboard.metrics.rehabilitationProgressPercent, 50);
      assert.equal(dashboard.projectStatus.length, 2);
      assert.equal(dashboard.scheduleRisk.find((item) => item.category === "Overdue")?.count, 1);
      assert.deepEqual(dashboard.districtDistribution.map((item) => item.projects).sort(), [1, 1]);

      const filtered = await analyticsService.dashboard(
        analyticsFilterSchema.parse({
          state: "DEMO Odisha",
          district: "DEMO Puri",
          projectType: "highway",
          projectStatus: "in_progress",
          fromDate: projectStart(60).toISOString().slice(0, 10),
        }),
      );
      assert.equal(filtered.metrics.totalProjects, 1);
      assert.equal(filtered.metrics.landAcquiredAcres, 3.5);
      assert.equal(filtered.metrics.pendingApprovals, 2);
      assert.equal(filtered.filterOptions.states.includes("DEMO Odisha"), true);

      const report = await analyticsService.report(
        analyticsFilterSchema.parse({ district: "DEMO Puri" }),
        "delay-risk",
      );
      assert.equal(report.rows.length, 1);
      assert.equal(report.rows[0]?.scheduleRisk, "overdue");
    } finally {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
