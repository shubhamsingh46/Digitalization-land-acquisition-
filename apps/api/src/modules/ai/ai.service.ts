import { Compensation } from "../../models/compensation.model.js";
import { DocumentRecordModel } from "../../models/document.model.js";
import { Parcel } from "../../models/parcel.model.js";
import { Project } from "../../models/project.model.js";
import { WorkflowCase } from "../../models/workflow-case.model.js";
import { ApiError } from "../../shared/api-error.js";
import type { PublicUser } from "../auth/auth.types.js";
import { documentService } from "../documents/document.service.js";
import { aiServiceClient } from "./ai-client.js";
import type { z } from "zod";
import type { delayPredictionSchema } from "./ai.schemas.js";

type DelayInput = z.infer<typeof delayPredictionSchema>;

export const aiService = {
  predictDelay(input: DelayInput, requestId: string) {
    return aiServiceClient.predictDelay(input, requestId);
  },
  async analyzeDocument(documentId: string, actor: PublicUser, requestId: string) {
    const document = await documentService.readForAnalysis(documentId, actor);
    if (document.bytes.byteLength > 10 * 1024 * 1024)
      throw new ApiError(413, "DOCUMENT_TOO_LARGE", "The document exceeds the AI analysis size limit.");
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(document.bytes)], { type: document.mimeType }),
      document.filename,
    );
    return aiServiceClient.analyzeDocument(form, requestId);
  },
  async projectDecisionSupport(projectId: string, requestId: string) {
    const project = await Project.findById(projectId).select(
      "projectIdentifier projectName state district currentAcquisitionStage projectStatus projectType requiredLandAreaAcres projectStartDate",
    );
    if (!project) throw new ApiError(404, "PROJECT_NOT_FOUND", "Project was not found.");

    const [affectedParcels, workflow, compensationRecords, documentCounts] = await Promise.all([
      Parcel.countDocuments({ projectId }),
      WorkflowCase.findOne({ projectId }).select("stages"),
      Compensation.find({ projectId }).select("approvalStatus"),
      DocumentRecordModel.aggregate<{ _id: string; count: number }>([
        { $match: { projectId: project._id } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);
    const assessmentComplete = compensationRecords.length
      ? (compensationRecords.filter((record) => record.approvalStatus === "approved").length /
          compensationRecords.length) *
        100
      : 0;
    const totalDocuments = documentCounts.reduce((sum, item) => sum + item.count, 0);
    const verifiedDocuments = documentCounts.find((item) => item._id === "verified")?.count ?? 0;
    const documentCompletion = totalDocuments ? (verifiedDocuments / totalDocuments) * 100 : 0;
    const pendingStages = workflow?.stages.filter((stage) => stage.status === "pending").length ?? 0;
    const projectAge = Math.max(
      0,
      Math.floor((Date.now() - project.projectStartDate.getTime()) / 86_400_000),
    );

    return aiServiceClient.decisionSupport(
      {
        project_identifier: project.projectIdentifier,
        project_name: project.projectName,
        state: project.state,
        district: project.district,
        current_stage: project.currentAcquisitionStage,
        project_status: project.projectStatus,
        delay_features: {
          project_type: project.projectType,
          required_land_area_acres: project.requiredLandAreaAcres,
          affected_parcels: affectedParcels,
          pending_approvals: pendingStages,
          compensation_completion_percent: assessmentComplete,
          documentation_completion_percent: documentCompletion,
          workflow_stages_pending: pendingStages,
          historical_processing_duration_days: projectAge,
        },
      },
      requestId,
    );
  },
};
