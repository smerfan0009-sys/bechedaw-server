import type { Request, Response, NextFunction } from "express";
import { getUserProfile, updateUserProfile } from "./user.service.js";

export async function getMyProfile(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = await getUserProfile(req.user!.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: "USER_NOT_FOUND",
          message: "User profile not found",
        },
      });
    }

    return res.json({
      success: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMyProfile(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { name, phone, image } = req.body ?? {};

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 60
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_NAME",
          message: "Name must be between 2 and 60 characters",
        },
      });
    }

    if (typeof phone !== "string" || phone.length > 20) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_PHONE",
          message: "Invalid phone number",
        },
      });
    }

    if (
      typeof image !== "string" ||
      image.length > 2048 ||
      (image !== "" && !/^https?:\/\/\S+$/i.test(image))
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_IMAGE",
          message: "A valid image URL is required",
        },
      });
    }

    const user = await updateUserProfile(req.user!.id, {
      name: name.trim(),
      phone: phone.trim(),
      image: image.trim(),
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: "USER_NOT_FOUND",
          message: "User profile not found",
        },
      });
    }

    return res.json({
      success: true,
      message: "Profile updated successfully",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}
