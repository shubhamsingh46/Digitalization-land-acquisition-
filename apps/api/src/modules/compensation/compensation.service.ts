import mongoose from "mongoose";
import { Compensation, CompensationAudit } from "../../models/compensation.model.js";
import { Landowner } from "../../models/landowner.model.js";
import { Parcel } from "../../models/parcel.model.js";
import { Project } from "../../models/project.model.js";
import type { PublicUser } from "../auth/auth.types.js";
import { ApiError } from "../../shared/api-error.js";
import { createNotifications } from "../notifications/notification.service.js";

function id(value: unknown) {
  return String(value);
}
function dto(item: Record<string, unknown>) {
  const project = item.projectId;
  const parcel = item.parcelId;
  const projectRecord = project && typeof project === "object" ? (project as Record<string, unknown>) : null;
  const parcelRecord = parcel && typeof parcel === "object" ? (parcel as Record<string, unknown>) : null;
  return {
    id: id(item._id),
    project:
      projectRecord && "_id" in projectRecord
        ? {
            id: id(projectRecord._id),
            name: projectRecord.projectName,
            identifier: projectRecord.projectIdentifier,
          }
        : { id: id(project) },
    parcel:
      parcelRecord && "_id" in parcelRecord
        ? {
            id: id(parcelRecord._id),
            identifier: parcelRecord.parcelIdentifier,
            surveyNumber: parcelRecord.surveyNumber,
          }
        : { id: id(parcel) },
    landownerId: id(item.landownerId),
    assessedAmount: Number(item.assessedAmount),
    approvedAmount:
      item.approvedAmount === null || item.approvedAmount === undefined ? null : Number(item.approvedAmount),
    currency: String(item.currency),
    assessmentNotes: String(item.assessmentNotes ?? ""),
    approvalStatus: String(item.approvalStatus),
    rejectionReason: String(item.rejectionReason ?? ""),
    paymentStatus: String(item.paymentStatus),
    paymentDate: (item.paymentDate as Date | null | undefined) ?? null,
    paymentReference: (item.paymentReference as string | null | undefined) ?? null,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}
function checkId(value: string, label: string) {
  if (!mongoose.isValidObjectId(value))
    throw new ApiError(404, `${label}_NOT_FOUND`, "The requested record was not found.");
}

export const compensationService = {
  async list(actor: PublicUser) {
    const filter: Record<string, unknown> = {};
    if (actor.role === "landowner") {
      const owner = await Landowner.findOne({ userId: actor.id }).select("_id").lean();
      if (!owner)
        return {
          items: [],
          summary: { assessed: 0, approved: 0, pendingPayment: 0, demoRecorded: 0, records: 0 },
        };
      filter.landownerId = owner._id;
    }
    const records = await Compensation.find(filter)
      .sort({ updatedAt: -1 })
      .limit(500)
      .populate("projectId", "projectName projectIdentifier")
      .populate("parcelId", "parcelIdentifier surveyNumber")
      .lean();
    const summary = records.reduce(
      (sum, item) => {
        sum.assessed += item.assessedAmount;
        if (item.approvedAmount !== null) sum.approved += item.approvedAmount ?? 0;
        if (item.approvalStatus === "approved" && item.paymentStatus === "pending")
          sum.pendingPayment += item.approvedAmount ?? 0;
        if (item.paymentStatus === "demo_recorded") sum.demoRecorded += item.approvedAmount ?? 0;
        return sum;
      },
      { assessed: 0, approved: 0, pendingPayment: 0, demoRecorded: 0 },
    );
    return {
      items: records.map((item) => dto(item as unknown as Record<string, unknown>)),
      summary: { ...summary, records: records.length },
    };
  },
  async create(
    input: {
      projectId: string;
      parcelId: string;
      landownerId: string;
      assessedAmount: number;
      assessmentNotes: string;
    },
    actor: PublicUser,
  ) {
    for (const [key, value] of Object.entries({
      project: input.projectId,
      parcel: input.parcelId,
      landowner: input.landownerId,
    }))
      checkId(value, key.toUpperCase());
    const [project, parcel, landowner] = await Promise.all([
      Project.findById(input.projectId),
      Parcel.findOne({ _id: input.parcelId, projectId: input.projectId }),
      Landowner.findOne({ _id: input.landownerId, relatedParcelIds: input.parcelId }),
    ]);
    if (!project || !parcel || !landowner)
      throw new ApiError(
        400,
        "COMPENSATION_LINK_INVALID",
        "Select a project, parcel, and landowner with matching records.",
      );
    const record = await Compensation.create({ ...input, createdBy: actor.id });
    await CompensationAudit.create({
      compensationId: record._id,
      actorId: actor.id,
      action: "created",
      note: input.assessmentNotes,
    });
    return dto(record.toObject() as unknown as Record<string, unknown>);
  },
  async submit(compensationId: string, actor: PublicUser) {
    checkId(compensationId, "COMPENSATION");
    const record = await Compensation.findById(compensationId).populate("projectId", "projectName");
    if (!record) throw new ApiError(404, "COMPENSATION_NOT_FOUND", "Compensation record was not found.");
    if (!(["draft", "rejected"] as string[]).includes(record.approvalStatus))
      throw new ApiError(
        409,
        "COMPENSATION_NOT_SUBMITTABLE",
        "Only draft or returned assessment records can be submitted.",
      );
    record.approvalStatus = "submitted";
    record.rejectionReason = "";
    await record.save();
    await CompensationAudit.create({ compensationId: record._id, actorId: actor.id, action: "submitted" });
    const approvers = await (
      await import("../../models/user.model.js")
    ).User.find({
      status: "active",
      role: {
        $in: ["super_admin", "central_government_officer", "state_government_officer", "district_collector"],
      },
    })
      .select("_id")
      .limit(500)
      .lean();
    const projectId = id(record.projectId);
    await createNotifications(
      approvers.map((user) => id(user._id)),
      {
        projectId,
        category: "compensation",
        kind: "compensation_updated",
        title: "Compensation assessment pending",
        message: "A compensation assessment is awaiting an officer decision.",
      },
    );
    return dto(record.toObject() as unknown as Record<string, unknown>);
  },
  async decide(
    compensationId: string,
    input: { decision: "approve" | "reject"; approvedAmount?: number; note?: string; reason?: string },
    actor: PublicUser,
  ) {
    checkId(compensationId, "COMPENSATION");
    const record = await Compensation.findById(compensationId);
    if (!record) throw new ApiError(404, "COMPENSATION_NOT_FOUND", "Compensation record was not found.");
    if (record.approvalStatus !== "submitted")
      throw new ApiError(
        409,
        "COMPENSATION_NOT_PENDING",
        "Only submitted assessments can receive an approval decision.",
      );
    if (input.decision === "approve") {
      record.approvalStatus = "approved";
      record.approvedAmount = input.approvedAmount!;
      record.approvedBy = new mongoose.Types.ObjectId(actor.id);
      record.approvedAt = new Date();
      record.rejectionReason = "";
    } else {
      record.approvalStatus = "rejected";
      record.rejectionReason = input.reason!;
    }
    await record.save();
    await CompensationAudit.create({
      compensationId: record._id,
      actorId: actor.id,
      action: input.decision === "approve" ? "approved" : "rejected",
      note: input.decision === "approve" ? input.note : input.reason,
    });
    const landowner = await Landowner.findById(record.landownerId).select("userId").lean();
    if (landowner?.userId)
      await createNotifications([id(landowner.userId)], {
        projectId: id(record.projectId),
        category: "compensation",
        kind: "compensation_updated",
        title:
          input.decision === "approve"
            ? "Compensation assessment approved"
            : "Compensation assessment returned",
        message:
          input.decision === "approve"
            ? "An officer approved the compensation assessment. This is not a payment confirmation."
            : "An officer returned the compensation assessment for review.",
      });
    return dto(record.toObject() as unknown as Record<string, unknown>);
  },
  async recordDemoPayment(
    compensationId: string,
    paymentDate: Date,
    demoReference: string,
    actor: PublicUser,
  ) {
    checkId(compensationId, "COMPENSATION");
    const record = await Compensation.findById(compensationId);
    if (!record) throw new ApiError(404, "COMPENSATION_NOT_FOUND", "Compensation record was not found.");
    if (record.approvalStatus !== "approved" || record.paymentStatus !== "pending")
      throw new ApiError(
        409,
        "COMPENSATION_PAYMENT_NOT_ELIGIBLE",
        "Only an approved assessment without a demo payment record is eligible.",
      );
    record.paymentStatus = "demo_recorded";
    record.paymentDate = paymentDate;
    record.paymentReference = `DEMO-${demoReference}`;
    await record.save();
    await CompensationAudit.create({
      compensationId: record._id,
      actorId: actor.id,
      action: "demo_payment_recorded",
      note: "Synthetic record only; no money transfer was performed.",
    });
    const owner = await Landowner.findById(record.landownerId).select("userId").lean();
    if (owner?.userId)
      await createNotifications([id(owner.userId)], {
        projectId: id(record.projectId),
        category: "compensation",
        kind: "compensation_updated",
        title: "Demo payment record updated",
        message: "A synthetic payment record was added for demonstration. No funds were transferred.",
      });
    return dto(record.toObject() as unknown as Record<string, unknown>);
  },
};
