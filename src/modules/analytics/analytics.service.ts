import { adminPipeline } from "./pipelines/admin.pipeline.js";
import { sellerPipeline } from "./pipelines/seller.pipeline.js";
import { userPipeline } from "./pipelines/user.pipeline.js";

export async function getAdminMetrics() {
  return adminPipeline();
}

export async function getSellerMetrics(userId: string) {
  return sellerPipeline(userId);
}

export async function getUserMetrics(userId: string) {
  return userPipeline(userId);
}
