import { Router } from "express";
import PerusahaanController from "../controllers/perusahaan.controller.js";

const router = Router();
const publicRouter = Router();

// router.post("/", PembayaranProyekController.create);
router.get("/", PerusahaanController.get);
router.get("/:idPerusahaan/reports", PerusahaanController.getMonthlyReport);
router.patch("/:id/main", PerusahaanController.updateMain);
// router.patch("/:id", PembayaranProyekController.patch);
// router.delete("/:id", PembayaranProyekController.delete);

publicRouter.get("/login-options", PerusahaanController.getLoginOptions);

export const publicPerusahaanRoutes = publicRouter;
export default router;
