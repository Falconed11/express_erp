import { Router } from "express";
import { createAttendanceController } from "./attendance.controller.js";
import { createAttendanceModel } from "./attendance.model.js";
import { createAttendanceService } from "./attendance.service.js";

export const createAttendanceRouter = () => {
  const router = Router();
  const model = createAttendanceModel();
  const service = createAttendanceService(model);
  const controller = createAttendanceController(service);

  router.get("/me", controller.me);
  router.post("/check-in", controller.checkIn);
  router.post("/check-out", controller.checkOut);
  router.get("/settings", controller.settings);
  router.put("/settings", controller.updateSchedule);
  router.get("/holidays", controller.listHolidays);
  router.post("/holidays/import", controller.importHolidays);
  router.post("/holidays", controller.createHoliday);
  router.patch("/holidays/:id", controller.updateHoliday);
  router.delete("/holidays/:id", controller.removeHoliday);
  router.get("/report", controller.monthlyReport);
  router.get("/records", controller.listRecords);
  router.post("/records", controller.createRecord);
  router.patch("/records/:id/active", controller.setRecordActive);
  router.patch("/records/:id", controller.correctRecord);
  router.get("/records/:id/audit", controller.correctionHistory);

  return router;
};

export default createAttendanceRouter;
