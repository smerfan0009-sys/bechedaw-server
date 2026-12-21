import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import { adminPipeline } from "../analytics/pipelines/admin.pipeline.js";
import { sellerPipeline } from "../analytics/pipelines/seller.pipeline.js";
import { userPipeline } from "../analytics/pipelines/user.pipeline.js";

export async function getAdminMetrics() {
  return adminPipeline();
}

export async function getSellerMetrics(userId: string) {
  return sellerPipeline(userId);
}

export async function getUserMetrics(userId: string) {
  return userPipeline(userId);
}
