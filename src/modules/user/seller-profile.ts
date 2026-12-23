import type { Request, Response } from "express";
import { z } from "zod";
import { connectDB } from "../../config/db.js";
import { getUserProfile, updateUserProfile } from "./user.service.js";
import type { SellerApplicationDoc } from "../seller-application/sa.service.js";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(60),
  phone: z.string().trim().max(20),
  address: z.string().trim().max(200),
  image: z.string().trim().max(2048).refine(value => {
    if (!value) return true;
    try { return ["https:", "http:"].includes(new URL(value).protocol); }
    catch { return false; }
  }, "Invalid image URL"),
  businessName: z.string().trim().min(2).max(100),
  businessDescription: z.string().trim().min(15).max(1000),
});

async function loadProfile(userId: string) {
  const db = await connectDB();
  const [user, application] = await Promise.all([
    getUserProfile(userId),
    db.collection<SellerApplicationDoc>("sellerApplications").findOne(
      { userId, status: "approved" },
      { sort: { createdAt: -1 }, projection: { businessName: 1, businessDescription: 1 } },
    ),
  ]);
  if (!user || !application) return null;
  return {
    name: user.name, email: user.email, image: user.image ?? "",
    phone: user.phone ?? "", address: user.address ?? "",
    sellerStatus: user.sellerStatus, businessName: application.businessName,
    businessDescription: application.businessDescription,
  };
}

export async function getSellerProfile(req: Request, res: Response) {
  const profile = await loadProfile(req.user!.id);
  if (!profile) return res.status(404).json({ success: false, error: { message: "Seller profile not found." } });
  return res.json({ success: true, data: profile });
}

export async function updateSellerProfile(req: Request, res: Response) {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({
    success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid profile." },
  });
  const userId = req.user!.id;
  if (!await loadProfile(userId)) return res.status(404).json({
    success: false, error: { message: "Seller profile not found." },
  });
  const { name, phone, address, image, businessName, businessDescription } = parsed.data;
  const db = await connectDB();
  await db.collection<SellerApplicationDoc>("sellerApplications").updateOne(
    { userId, status: "approved" },
    { $set: { businessName, businessDescription, updatedAt: new Date() } },
    { sort: { createdAt: -1 } },
  );
  await updateUserProfile(userId, { name, phone, address, image });
  return res.json({ success: true, data: await loadProfile(userId) });
}
