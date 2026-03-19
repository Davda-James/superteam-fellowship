import { Router } from "express";
import {
  createLaunch,
  listLaunches,
  getLaunch,
  updateLaunch,
  addWhitelist,
  getWhitelist,
  removeWhitelist,
  createReferral,
  listReferrals,
  purchaseTokens,
  listPurchases,
  vestingInfo,
} from "../controllers/launches";
import { authenticate, ensureCreator } from "../middleware";

const router = Router();


router.get("/", listLaunches);
router.get("/:id", getLaunch);

router.post("/", authenticate, createLaunch);
router.put("/:id", authenticate, ensureCreator, updateLaunch);

router.post("/:id/whitelist", authenticate, ensureCreator, addWhitelist);
router.get("/:id/whitelist", authenticate, ensureCreator, getWhitelist);
router.delete("/:id/whitelist/:address", authenticate, ensureCreator, removeWhitelist);

router.post("/:id/referrals", authenticate, ensureCreator, createReferral);
router.get("/:id/referrals", authenticate, ensureCreator, listReferrals);

router.post("/:id/purchase", authenticate, purchaseTokens);
router.get("/:id/purchases", authenticate, listPurchases);

router.get("/:id/vesting", authenticate, vestingInfo);

export default router;
