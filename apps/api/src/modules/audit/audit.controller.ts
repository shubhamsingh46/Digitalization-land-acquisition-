import type { Request, Response } from "express";
import { auditService } from "./audit.service.js";

export const auditController = {
  async listRecent(_request: Request, response: Response) {
    response.setHeader("Cache-Control", "private, no-store");
    response.status(200).json({ data: await auditService.listRecent() });
  },
};
