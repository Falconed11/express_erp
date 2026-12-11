import { Router } from "express";
import { createJenisLemburController } from "./jenis-lembur.controller.js";
import model from "./jenis-lembur.model.js";
import { createJenisLemburService } from "./jenis-lembur.service.js";
import { requireLemburManager } from "./lembur.auth.js";

const controller = createJenisLemburController(createJenisLemburService(model));
const router = Router();
router.use(requireLemburManager);
router.get("/", controller.getAll);
router.post("/", controller.create);
router.get("/:id", controller.getById);
router.patch("/:id", controller.patch);
router.delete("/:id", controller.destroy);

export default router;
