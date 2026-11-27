import mongoose from "mongoose";
import { Landowner } from "../../models/landowner.model.js";
import { Parcel } from "../../models/parcel.model.js";
import { User } from "../../models/user.model.js";
import { ApiError } from "../../shared/api-error.js";
import type { LandownerInput } from "./project.schemas.js";
import { decryptPii, encryptPii } from "./pii-crypto.js";

function ownerDto(owner: Record<string, unknown>) {
  const documents = Array.isArray(owner.documents) ? owner.documents : [];
  return {
    id: String(owner._id ?? owner.id),
    userId: owner.userId ? String(owner.userId) : null,
    name: decryptPii(String(owner.nameEncrypted)),
    email: owner.emailEncrypted ? decryptPii(String(owner.emailEncrypted)) : "",
    phone: decryptPii(String(owner.phoneEncrypted)),
    address: owner.addressEncrypted ? decryptPii(String(owner.addressEncrypted)) : "",
    verificationStatus: owner.verificationStatus,
    documents: documents.map((item) => {
      const document = item as Record<string, unknown>;
      return {
        documentType: document.documentType,
        status: document.status,
        receivedAt: document.receivedAt ?? null,
      };
    }),
    relatedParcelIds: Array.isArray(owner.relatedParcelIds) ? owner.relatedParcelIds.map(String) : [],
    createdAt: owner.createdAt,
    updatedAt: owner.updatedAt,
  };
}

function encryptedFields(input: LandownerInput) {
  return {
    nameEncrypted: encryptPii(input.name),
    emailEncrypted: input.email ? encryptPii(input.email.toLowerCase()) : null,
    phoneEncrypted: encryptPii(input.phone),
    addressEncrypted: input.address ? encryptPii(input.address) : null,
  };
}

export const landownerService = {
  async listLinkableAccounts() {
    const accounts = await User.find({ role: "landowner", status: { $in: ["pending", "active"] } })
      .select("displayName email status")
      .sort({ displayName: 1, email: 1 })
      .limit(500)
      .lean();
    const ownerLinks = await Landowner.find({ userId: { $in: accounts.map((account) => account._id) } })
      .select("_id userId")
      .lean();
    const linkedByUserId = new Map(ownerLinks.map((owner) => [String(owner.userId), String(owner._id)]));
    return {
      items: accounts.map((account) => ({
        id: String(account._id),
        displayName: account.displayName,
        email: account.email,
        status: account.status,
        linkedLandownerId: linkedByUserId.get(String(account._id)) ?? null,
      })),
    };
  },

  async getForUser(userId: string) {
    const owner = await Landowner.findOne({ userId })
      .select("+nameEncrypted +emailEncrypted +phoneEncrypted +addressEncrypted")
      .lean();
    if (!owner) return { landowner: null, parcels: [] };

    const parcels = await Parcel.find({ _id: { $in: owner.relatedParcelIds } })
      .populate("projectId", "projectName projectIdentifier")
      .sort({ district: 1, village: 1, parcelIdentifier: 1 })
      .lean();
    return {
      landowner: ownerDto(owner as unknown as Record<string, unknown>),
      parcels: parcels.map((parcel) => {
        const project = parcel.projectId as unknown as Record<string, unknown>;
        return {
          id: String(parcel._id),
          parcelIdentifier: parcel.parcelIdentifier,
          surveyNumber: parcel.surveyNumber,
          village: parcel.village,
          district: parcel.district,
          landAreaAcres: parcel.landAreaAcres,
          acquisitionStatus: parcel.acquisitionStatus,
          compensationStatus: parcel.compensationStatus,
          project:
            project && project._id
              ? {
                  id: String(project._id),
                  name: String(project.projectName),
                  identifier: String(project.projectIdentifier),
                }
              : null,
        };
      }),
    };
  },

  async list(input: { verificationStatus?: string; page: number; pageSize: number }) {
    const filter: Record<string, unknown> = {};
    if (input.verificationStatus) filter.verificationStatus = input.verificationStatus;
    const [owners, total] = await Promise.all([
      Landowner.find(filter)
        .select("+nameEncrypted +emailEncrypted +phoneEncrypted +addressEncrypted")
        .sort({ createdAt: -1, _id: 1 })
        .skip((input.page - 1) * input.pageSize)
        .limit(input.pageSize)
        .lean(),
      Landowner.countDocuments(filter),
    ]);
    const items = owners.map((owner) => ownerDto(owner as unknown as Record<string, unknown>));
    return {
      items,
      page: input.page,
      pageSize: input.pageSize,
      total,
      totalPages: Math.ceil(total / input.pageSize),
    };
  },

  async get(landownerId: string) {
    if (!mongoose.isValidObjectId(landownerId))
      throw new ApiError(404, "LANDOWNER_NOT_FOUND", "Landowner was not found.");
    const owner = await Landowner.findById(landownerId).select(
      "+nameEncrypted +emailEncrypted +phoneEncrypted +addressEncrypted",
    );
    if (!owner) throw new ApiError(404, "LANDOWNER_NOT_FOUND", "Landowner was not found.");
    return ownerDto(owner as unknown as Record<string, unknown>);
  },

  async create(input: LandownerInput, actorId: string) {
    await validateParcelIds(input.relatedParcelIds);
    await validateLandownerAccount(input.userId);
    const owner = await Landowner.create({
      ...encryptedFields(input),
      ...(input.userId ? { userId: input.userId } : {}),
      verificationStatus: input.verificationStatus,
      relatedParcelIds: input.relatedParcelIds,
      documents: input.documents.map((document) => ({
        ...document,
        receivedAt: document.status === "not_received" ? null : new Date(),
      })),
      createdBy: actorId,
    });
    return this.get(owner.id);
  },

  async update(landownerId: string, input: LandownerInput) {
    if (!mongoose.isValidObjectId(landownerId))
      throw new ApiError(404, "LANDOWNER_NOT_FOUND", "Landowner was not found.");
    await validateParcelIds(input.relatedParcelIds);
    await validateLandownerAccount(input.userId, landownerId);
    const owner = await Landowner.findByIdAndUpdate(
      landownerId,
      {
        $set: {
          ...encryptedFields(input),
          ...(input.userId ? { userId: input.userId } : {}),
          verificationStatus: input.verificationStatus,
          relatedParcelIds: input.relatedParcelIds,
          documents: input.documents.map((document) => ({
            ...document,
            receivedAt: document.status === "not_received" ? null : new Date(),
          })),
        },
        ...(input.userId ? {} : { $unset: { userId: 1 } }),
      },
      { new: true, runValidators: true },
    );
    if (!owner) throw new ApiError(404, "LANDOWNER_NOT_FOUND", "Landowner was not found.");
    return this.get(landownerId);
  },
};

async function validateLandownerAccount(userId: string | null | undefined, currentLandownerId?: string) {
  if (!userId) return;
  if (!mongoose.isValidObjectId(userId))
    throw new ApiError(400, "LANDOWNER_ACCOUNT_INVALID", "Select a valid landowner account.");
  const user = await User.findOne({ _id: userId, role: "landowner" }).select("status").lean();
  if (!user) throw new ApiError(400, "LANDOWNER_ACCOUNT_INVALID", "Select a valid Landowner account.");
  const linkedOwner = await Landowner.findOne({
    userId,
    ...(currentLandownerId ? { _id: { $ne: currentLandownerId } } : {}),
  })
    .select("_id")
    .lean();
  if (linkedOwner)
    throw new ApiError(
      409,
      "LANDOWNER_ACCOUNT_ALREADY_LINKED",
      "That account is already linked to another landowner record.",
    );
  if (!(["pending", "active"] as string[]).includes(user.status)) {
    const retainedLink = currentLandownerId
      ? await Landowner.exists({ _id: currentLandownerId, userId })
      : null;
    if (!retainedLink)
      throw new ApiError(
        400,
        "LANDOWNER_ACCOUNT_INVALID",
        "Only active or pending Landowner accounts can be linked.",
      );
  }
}

async function validateParcelIds(parcelIds: string[]) {
  const uniqueIds = [...new Set(parcelIds)];
  if (uniqueIds.length && (await Parcel.countDocuments({ _id: { $in: uniqueIds } })) !== uniqueIds.length) {
    throw new ApiError(400, "PARCEL_INVALID", "One or more related parcels were not found.");
  }
}
