import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import type { ZodSchema } from "zod";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { sellerApplicationController } from "./sa.controller.js";
import {
  applicationIdParamSchema,
  createSellerApplicationSchema,
  listSellerApplicationsQuerySchema,
  rejectSellerApplicationSchema,
} from "./sa.validation.js";

function validateRequest(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const parsed = schema.safeParse({
      body: req.body,
      query: req.query,
      params: req.params,
    });

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request data",
          details: parsed.error.flatten(),
        },
      });
    }

    const data = parsed.data as {
      body?: Request["body"];
      query?: Request["query"];
      params?: Request["params"];
    };
    if (data.body !== undefined) req.body = data.body;
    if (data.query !== undefined) req.query = data.query;
    if (data.params !== undefined) req.params = data.params;

    return next();
  };
}

export const sellerApplicationRouter = Router();

sellerApplicationRouter.post(
  "/",
  requireAuth,
  requireRole("user", "seller"),
  validateRequest(createSellerApplicationSchema),
  (req, res, next) => sellerApplicationController.create(req, res, next),
);

sellerApplicationRouter.get("/me", requireAuth, (req, res, next) =>
  sellerApplicationController.mine(req, res, next),
);

sellerApplicationRouter.get(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest(listSellerApplicationsQuerySchema),
  (req, res, next) => sellerApplicationController.list(req, res, next),
);

sellerApplicationRouter.patch(
  "/:id/approve",
  requireAuth,
  requireRole("admin"),
  validateRequest(applicationIdParamSchema),
  (req, res, next) => sellerApplicationController.approve(req, res, next),
);

sellerApplicationRouter.patch(
  "/:id/reject",
  requireAuth,
  requireRole("admin"),
  validateRequest(rejectSellerApplicationSchema),
  (req, res, next) => sellerApplicationController.reject(req, res, next),
);

export default sellerApplicationRouter;
