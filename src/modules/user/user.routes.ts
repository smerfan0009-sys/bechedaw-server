import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import { getMyProfile, updateMyProfile } from "./user.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/me", getMyProfile);
router.patch("/me", updateMyProfile);

export const userRouter = router;
