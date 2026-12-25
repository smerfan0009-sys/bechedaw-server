import { env } from "../../config/env.js";
import type { ImgBBApiRawResponse, ImgBBImageResponse } from "./types.js";

export class ImgBBClient {
  private readonly apiKey: string;
  private readonly endpoint = "https://api.imgbb.com/1/upload";

  constructor(apiKey?: string) {
    const key = apiKey ?? env.IMGBB_API_KEY;
    if (!key) {
      throw new Error("IMGBB_API_KEY is not defined in environment variables");
    }
    this.apiKey = key;
  }

  async uploadImage(
    fileBuffer: Buffer,
    fileName?: string,
    timeoutMs = 15000,
  ): Promise<ImgBBImageResponse> {
    const formData = new FormData();
    formData.append("image", fileBuffer.toString("base64"));

    if (fileName) {
      const cleanName = fileName.replace(/\.[^/.]+$/, "");
      formData.append("name", cleanName);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const url = new URL(this.endpoint);
      url.searchParams.set("key", this.apiKey);

      const response = await fetch(url.toString(), {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const result = (await response.json()) as ImgBBApiRawResponse;

      if (!response.ok || !result.success || !result.data) {
        throw new Error(
          result.error?.message || "Failed to upload image to ImgBB",
        );
      }

      return {
        url: result.data.url,
        displayUrl: result.data.display_url,
        deleteUrl: result.data.delete_url,
        width: Number(result.data.width),
        height: Number(result.data.height),
        size: Number(result.data.size),
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const imgbbClient = new ImgBBClient();
