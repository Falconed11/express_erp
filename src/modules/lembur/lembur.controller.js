import { defaultAsyncController } from "../../helpers/default.js";

export const createLemburController = (service) => ({
  list(req, res, next) {
    defaultAsyncController(
      async () => service.list({ ...req.query, user: req.user }),
      { req, res, next },
    );
  },

  create(req, res, next) {
    defaultAsyncController(
      async () => service.create(req.body ?? {}, req.user ?? {}),
      { req, res, next },
    );
  },

  update(req, res, next) {
    defaultAsyncController(
      async () =>
        service.update(req.params.id, req.body ?? {}, req.user ?? {}),
      { req, res, next },
    );
  },

  remove(req, res, next) {
    defaultAsyncController(
      async () => service.remove(req.params.id, req.user ?? {}),
      { req, res, next },
    );
  },
});
