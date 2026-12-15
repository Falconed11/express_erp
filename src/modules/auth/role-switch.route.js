import { Router } from "express";
import {
  listAssignedRoles,
  selectAssignedRole,
  listSwitchableCompanies,
  switchCompany,
  switchRole,
} from "./role-switch.controller.js";

const router = Router();

router.get("/assigned", listAssignedRoles);
router.post("/assigned", selectAssignedRole);
router.get("/companies", listSwitchableCompanies);
router.post("/company", switchCompany);
router.post("/", switchRole);

export default router;
