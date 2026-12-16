import { Router } from "express";
import Controller from "./produk-stock.controller.js";

const router = Router();

router.post("/entries", Controller.createEntry);
router.post("/entries/:id/claim", Controller.claimEntry);
router.post(
  "/products/:id/recalculate-company-stock",
  Controller.recalculateCompanyStock,
);
router.get("/loans", Controller.listLoans);
router.post("/loans/:id/returns", Controller.returnLoan);
router.delete("/loans/:id", Controller.cancelOrphanLoan);
router.delete("/returns/:id", Controller.revertReturn);
router.get("/unclaimed-entries", Controller.listUnclaimedEntries);

export default router;
