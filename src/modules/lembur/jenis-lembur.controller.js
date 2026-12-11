import { defaultAsyncController } from "../../helpers/default.js";
import { generateDefaultCRUDController } from "../default/default.controller.js";

const parseQueryValue = (value) => {
  if (typeof value !== "string") return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : value;
  } catch {
    return value;
  }
};

export const createJenisLemburController = (service) => {
  const controller = generateDefaultCRUDController(service);
  return {
    ...controller,

    getAll(req, res, next) {
      const filters = Object.fromEntries(
        Object.entries(req.query).map(([key, value]) => [
          key,
          Array.isArray(value) ? value.map(parseQueryValue) : parseQueryValue(value),
        ]),
      );
      return defaultAsyncController(
        async () => service.getAll({ ...filters, user: req.user }),
        { req, res, next },
      );
    },

    create(req, res, next) {
      defaultAsyncController(
        async () =>
          service.create({
            ...req.body,
            created_by: req.user?.id_karyawan ?? null,
            updated_by: req.user?.id_karyawan ?? null,
          }),
        { req, res, next },
      );
    },

    patch(req, res, next) {
      defaultAsyncController(
        async () =>
          service.patch(req.params.id, {
            ...req.body,
            updated_by: req.user?.id_karyawan ?? null,
          }),
        { req, res, next },
      );
    },

    destroy(req, res, next) {
      defaultAsyncController(
        async () => service.destroy(req.params.id),
        { req, res, next },
      );
    },
  };
};
