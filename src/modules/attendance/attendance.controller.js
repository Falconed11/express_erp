import { defaultAsyncController } from "../../helpers/default.js";

export const createAttendanceController = (service) => ({
  me(req, res, next) {
    defaultAsyncController(() => service.me(req.user), { req, res, next });
  },

  checkIn(req, res, next) {
    defaultAsyncController(
      () => service.checkIn(req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  checkOut(req, res, next) {
    defaultAsyncController(
      () => service.checkOut(req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  createRecord(req, res, next) {
    defaultAsyncController(
      () => service.createRecord(req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  settings(req, res, next) {
    defaultAsyncController(() => service.settings(req.user), { req, res, next });
  },

  listHolidays(req, res, next) {
    defaultAsyncController(() => service.listHolidays(req.user), {
      req,
      res,
      next,
    });
  },

  updateSchedule(req, res, next) {
    defaultAsyncController(
      () => service.updateSchedule(req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  createHoliday(req, res, next) {
    defaultAsyncController(
      () => service.createHoliday(req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  importHolidays(req, res, next) {
    defaultAsyncController(
      () => service.importHolidays(req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  updateHoliday(req, res, next) {
    defaultAsyncController(
      () => service.updateHoliday(req.params.id, req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  removeHoliday(req, res, next) {
    defaultAsyncController(
      () => service.removeHoliday(req.params.id, req.user),
      { req, res, next },
    );
  },

  listRecords(req, res, next) {
    defaultAsyncController(
      () => service.listRecords(req.query, req.user),
      { req, res, next },
    );
  },

  monthlyReport(req, res, next) {
    defaultAsyncController(
      () => service.monthlyReport(req.query, req.user),
      { req, res, next },
    );
  },

  correctRecord(req, res, next) {
    defaultAsyncController(
      () => service.correctRecord(req.params.id, req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  setRecordActive(req, res, next) {
    defaultAsyncController(
      () => service.setRecordActive(req.params.id, req.body ?? {}, req.user),
      { req, res, next },
    );
  },

  correctionHistory(req, res, next) {
    defaultAsyncController(
      () => service.correctionHistory(req.params.id, req.user),
      { req, res, next },
    );
  },
});
