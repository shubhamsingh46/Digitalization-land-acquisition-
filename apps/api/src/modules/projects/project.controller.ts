import type { Request, Response } from "express";
import { ApiError } from "../../shared/api-error.js";
import {
  landownerInputSchema,
  landownerListQuerySchema,
  parcelInputSchema,
  parcelListQuerySchema,
  projectListQuerySchema,
  parcelMapQuerySchema,
} from "./project.schemas.js";
import { gisService } from "./gis.service.js";
import { landownerService } from "./landowner.service.js";
import { parcelService, projectService } from "./project.service.js";

function requiredParam(value: string | string[] | undefined, label: string) {
  if (typeof value !== "string")
    throw new ApiError(404, `${label.toUpperCase()}_NOT_FOUND`, `${label} was not found.`);
  return value;
}

export const projectController = {
  async listLandownerAccounts(_request: Request, response: Response) {
    response.status(200).json({ data: await landownerService.listLinkableAccounts() });
  },

  async getMyLandowner(request: Request, response: Response) {
    response.status(200).json({ data: await landownerService.getForUser(request.auth!.user.id) });
  },

  async listProjects(request: Request, response: Response) {
    const query = projectListQuerySchema.parse(request.query);
    response.status(200).json({ data: await projectService.list(query) });
  },
  async getProject(request: Request, response: Response) {
    response.status(200).json({
      data: { project: await projectService.get(requiredParam(request.params.projectId, "Project")) },
    });
  },
  async createProject(request: Request, response: Response) {
    const project = await projectService.create(request.body, request.auth!.user, String(request.id));
    response.status(201).json({ data: { project } });
  },
  async updateProject(request: Request, response: Response) {
    const project = await projectService.update(
      requiredParam(request.params.projectId, "Project"),
      request.body,
      request.auth!.user,
    );
    response.status(200).json({ data: { project } });
  },
  async archiveProject(request: Request, response: Response) {
    const project = await projectService.archive(requiredParam(request.params.projectId, "Project"));
    response.status(200).json({ data: { project } });
  },
  async listProjectParcels(request: Request, response: Response) {
    const projectId = requiredParam(request.params.projectId, "Project");
    const query = parcelListQuerySchema.parse({ ...request.query, projectId });
    response.status(200).json({ data: await projectService.listProjectParcels(projectId, query) });
  },
  async listParcels(request: Request, response: Response) {
    const query = parcelListQuerySchema.parse(request.query);
    response.status(200).json({ data: await parcelService.list(query) });
  },
  async getParcelMap(request: Request, response: Response) {
    const query = parcelMapQuerySchema.parse({
      ...request.query,
      ...(request.params.projectId ? { projectId: request.params.projectId } : {}),
    });
    response.status(200).json({ data: await gisService.getParcelFeatureCollection(query) });
  },
  async getParcel(request: Request, response: Response) {
    const parcel = await parcelService.get(requiredParam(request.params.parcelId, "Parcel"));
    response.status(200).json({ data: { parcel } });
  },
  async createParcel(request: Request, response: Response) {
    const projectId = requiredParam(request.params.projectId, "Project");
    const parcel = await parcelService.create(
      projectId,
      parcelInputSchema.parse(request.body),
      request.auth!.user.id,
    );
    response.status(201).json({ data: { parcel } });
  },
  async updateParcel(request: Request, response: Response) {
    const parcel = await parcelService.update(
      requiredParam(request.params.parcelId, "Parcel"),
      parcelInputSchema.parse(request.body),
    );
    response.status(200).json({ data: { parcel } });
  },
  async listLandowners(request: Request, response: Response) {
    const query = landownerListQuerySchema.parse(request.query);
    response.status(200).json({ data: await landownerService.list(query) });
  },
  async getLandowner(request: Request, response: Response) {
    const owner = await landownerService.get(requiredParam(request.params.landownerId, "Landowner"));
    response.status(200).json({ data: { landowner: owner } });
  },
  async createLandowner(request: Request, response: Response) {
    const input = landownerInputSchema.parse(request.body);
    const owner = await landownerService.create(input, request.auth!.user.id);
    response.status(201).json({ data: { landowner: owner } });
  },
  async updateLandowner(request: Request, response: Response) {
    const input = landownerInputSchema.parse(request.body);
    const owner = await landownerService.update(
      requiredParam(request.params.landownerId, "Landowner"),
      input,
    );
    response.status(200).json({ data: { landowner: owner } });
  },
};
