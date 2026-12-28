import { defaultAsyncController } from "../../helpers/default.js";

const AUDIT_VIEW_ROLES = new Set(["owner", "super"]);

export const createAuditLogController = (service) => ({
  list(req, res, next) {
    if (!AUDIT_VIEW_ROLES.has(req.user?.peran)) {
      return res.status(403).json({
        success: false,
        message: "Hanya owner atau super yang dapat melihat log aktivitas.",
      });
    }

    return defaultAsyncController(() => service.list(req.query), {
      req,
      res,
      next,
    });
  },
});
