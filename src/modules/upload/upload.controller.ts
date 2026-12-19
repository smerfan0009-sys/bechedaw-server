import { Request, Response, NextFunction } from "express";
import { uploadService } from "./upload.service";

export class UploadController {
  uploadAvatar = async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: {
            code: "FILE_REQUIRED",
            message: "Please attach an image file under field 'image'",
          },
        });
      }

      const uploaded = await uploadService.uploadSingleImage(req.file);

      return res.status(200).json({
        success: true,
        data: {
          url: uploaded.url,
          displayUrl: uploaded.displayUrl,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  uploadListingImages = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const files = req.files as Express.Multer.File[] | undefined;

      if (!files || files.length === 0) {
        return res.status(400).json({
          success: false,
          error: {
            code: "FILES_REQUIRED",
            message: "Please attach at least one image under field 'images'",
          },
        });
      }

      const uploadedList = await uploadService.uploadMultipleImages(files);

      return res.status(200).json({
        success: true,
        data: uploadedList.map((item) => ({
          url: item.url,
          displayUrl: item.displayUrl,
        })),
      });
    } catch (error) {
      next(error);
    }
  };
}

export const uploadController = new UploadController();
