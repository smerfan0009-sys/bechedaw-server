import { sellerApplicationService, ServiceError, } from "./sa.service.js";
function handleControllerError(err, res, next) {
    if (err instanceof ServiceError) {
        return res.status(err.statusCode).json({
            success: false,
            data: null,
            error: {
                code: err.code,
                message: err.message,
            },
        });
    }
    return next(err);
}
export class SellerApplicationController {
    async create(req, res, next) {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    data: null,
                    error: { code: "UNAUTHORIZED", message: "Authentication required" },
                });
            }
            const application = await sellerApplicationService.createApplication(req.user, req.body);
            return res.status(201).json({
                success: true,
                data: application,
                error: null,
            });
        }
        catch (err) {
            return handleControllerError(err, res, next);
        }
    }
    async mine(req, res, next) {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    data: null,
                    error: { code: "UNAUTHORIZED", message: "Authentication required" },
                });
            }
            const applications = await sellerApplicationService.getMyApplication(req.user.id);
            return res.status(200).json({
                success: true,
                data: applications,
                error: null,
            });
        }
        catch (err) {
            return handleControllerError(err, res, next);
        }
    }
    async list(req, res, next) {
        try {
            const rawStatus = req.query.status;
            const validStatuses = [
                "pending",
                "approved",
                "rejected",
            ];
            const status = typeof rawStatus === "string" &&
                validStatuses.includes(rawStatus)
                ? rawStatus
                : undefined;
            const applications = await sellerApplicationService.listApplications(status);
            return res.status(200).json({
                success: true,
                data: applications,
                error: null,
            });
        }
        catch (err) {
            return handleControllerError(err, res, next);
        }
    }
    async approve(req, res, next) {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    data: null,
                    error: { code: "UNAUTHORIZED", message: "Authentication required" },
                });
            }
            const application = await sellerApplicationService.approveApplication(String(req.params.id), req.user);
            return res.status(200).json({
                success: true,
                data: application,
                error: null,
            });
        }
        catch (err) {
            return handleControllerError(err, res, next);
        }
    }
    async reject(req, res, next) {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    data: null,
                    error: { code: "UNAUTHORIZED", message: "Authentication required" },
                });
            }
            const reason = typeof req.body?.reason === "string" ? req.body.reason : undefined;
            const application = await sellerApplicationService.rejectApplication(String(req.params.id), req.user, reason);
            return res.status(200).json({
                success: true,
                data: application,
                error: null,
            });
        }
        catch (err) {
            return handleControllerError(err, res, next);
        }
    }
}
export const sellerApplicationController = new SellerApplicationController();
