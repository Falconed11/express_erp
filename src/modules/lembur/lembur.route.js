import { Router } from "express";
import { createLemburController } from "./lembur.controller.js";
import model from "./lembur.model.js";
import { createLemburService } from "./lembur.service.js";
import { requireLemburManager } from "./lembur.auth.js";

const router = Router();
const controller = createLemburController(createLemburService(model));

router.use(requireLemburManager);
router.get("/", controller.list);
router.post("/", controller.create);
router.patch("/:id", controller.update);
router.delete("/:id", controller.remove);

export default router;
