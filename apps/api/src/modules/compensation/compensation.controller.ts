import type { Request, Response } from "express";
import {
  compensationCreateSchema,
  compensationDecisionSchema,
  demoPaymentSchema,
} from "./compensation.schemas.js";
import { compensationService } from "./compensation.service.js";
import { ApiError } from "../../shared/api-error.js";

function param(value: string | string[] | undefined) {
  if (typeof value !== "string")
    throw new ApiError(404, "COMPENSATION_NOT_FOUND", "Compensation record was not found.");
  return value;
}
export const compensationController = {
  async list(request: Request, response: Response) {
    response.status(200).json({ data: await compensationService.list(request.auth!.user) });
  },
  async create(request: Request, response: Response) {
    response.status(201).json({
      data: {
        item: await compensationService.create(
          compensationCreateSchema.parse(request.body),
          request.auth!.user,
        ),
      },
    });
  },
  async submit(request: Request, response: Response) {
    response.status(200).json({
      data: {
        item: await compensationService.submit(param(request.params.compensationId), request.auth!.user),
      },
    });
  },
  async decide(request: Request, response: Response) {
    response.status(200).json({
      data: {
        item: await compensationService.decide(
          param(request.params.compensationId),
          compensationDecisionSchema.parse(request.body),
          request.auth!.user,
        ),
      },
    });
  },
  async recordDemoPayment(request: Request, response: Response) {
    const input = demoPaymentSchema.parse(request.body);
    response.status(200).json({
      data: {
        item: await compensationService.recordDemoPayment(
          param(request.params.compensationId),
          new Date(`${input.paymentDate}T00:00:00.000Z`),
          input.demoReference,
          request.auth!.user,
        ),
      },
    });
  },
};
