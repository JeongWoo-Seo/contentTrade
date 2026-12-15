import { Router } from "express";
import { novelController } from "../controllers/novel.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/", authMiddleware, novelController.create);
router.get("/", authMiddleware, novelController.list);
router.get("/mine", authMiddleware, novelController.listMine);
router.get("/purchaseList", authMiddleware, novelController.listPurchases);
router.get("/purchaseList/:purchaseId", authMiddleware, novelController.getContentView);
router.post("/purchaseList/:purchaseId/cancel", authMiddleware, novelController.cancelPurchase);
router.get("/:id/trade", authMiddleware, novelController.getTradeInfo);
router.post("/:id/purchase", authMiddleware, novelController.purchase);

export default router;
