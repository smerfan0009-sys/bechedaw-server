import { imgbbClient } from "../../infrastructure/imgbb/client";
import { ImgBBImageResponse } from "../../infrastructure/imgbb/types";

export class UploadService {
  async uploadSingleImage(
    file: Express.Multer.File,
  ): Promise<ImgBBImageResponse> {
    return await imgbbClient.uploadImage(file.buffer, file.originalname);
  }

  async uploadMultipleImages(
    files: Express.Multer.File[],
  ): Promise<ImgBBImageResponse[]> {
    const uploadPromises = files.map((file) =>
      imgbbClient.uploadImage(file.buffer, file.originalname),
    );
    return await Promise.all(uploadPromises);
  }
}

export const uploadService = new UploadService();
