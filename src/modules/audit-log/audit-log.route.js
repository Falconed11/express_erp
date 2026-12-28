import { Router } from "express";
import { createAuditLogController } from "./audit-log.controller.js";
import { createAuditLogRepository } from "./audit-log.repository.js";
import { createAuditLogService } from "./audit-log.service.js";

export const createAuditLogRouter = () => {
  const router = Router();
  const repository = createAuditLogRepository();
  const service = createAuditLogService(repository);
  const controller = createAuditLogController(service);

  router.get("/", controller.list);
  return router;
};

export default createAuditLogRouter;
