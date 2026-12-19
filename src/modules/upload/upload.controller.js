import { getUserProfile, updateUserProfile } from "./upload.service.js";
import { imgbbClient } from "../../infrastructure/imgbb/client.js";
export async function getMyProfile(req, res, next) {
    try {
        const user = await getUserProfile(req.user.id);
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
    }
    catch (error) {
        next(error);
    }
}
export async function updateMyProfile(req, res, next) {
    try {
        const { name, phone, address, image } = req.body ?? {};
        if (typeof name !== "string" ||
            name.trim().length < 2 ||
            name.trim().length > 60) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_NAME",
                    message: "Name must be between 2 and 60 characters.",
                },
            });
        }
        if (typeof phone !== "string" || phone.trim().length > 20) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_PHONE",
                    message: "Invalid phone number.",
                },
            });
        }
        if (typeof address !== "string" || address.trim().length > 200) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_ADDRESS",
                    message: "Address must be 200 characters or fewer.",
                },
            });
        }
        if (typeof image !== "string" ||
            image.length > 2048 ||
            (image !== "" && !/^https:\/\/\S+$/i.test(image))) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "INVALID_IMAGE",
                    message: "A valid HTTPS image URL is required.",
                },
            });
        }
        const user = await updateUserProfile(req.user.id, {
            name: name.trim(),
            phone: phone.trim(),
            address: address.trim(),
            image: image.trim(),
        });
        if (!user) {
            return res.status(404).json({
                success: false,
                error: {
                    code: "USER_NOT_FOUND",
                    message: "User profile not found.",
                },
            });
        }
        return res.json({
            success: true,
            message: "Profile updated successfully.",
            data: { user },
        });
    }
    catch (error) {
        next(error);
    }
}
export async function uploadAvatar(req, res, next) {
    try {
        const file = req.file;
        if (!file) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "FILE_REQUIRED",
                    message: "Avatar image file is required.",
                },
            });
        }
        const uploaded = await imgbbClient.uploadImage(file.buffer, file.originalname);
        return res.status(201).json({
            success: true,
            message: "Avatar uploaded successfully.",
            data: {
                url: uploaded.url,
                displayUrl: uploaded.displayUrl,
                deleteUrl: uploaded.deleteUrl,
                width: uploaded.width,
                height: uploaded.height,
                size: uploaded.size,
            },
        });
    }
    catch (error) {
        next(error);
    }
}
export async function uploadListingImages(req, res, next) {
    try {
        const files = req.files;
        if (!files || files.length === 0) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "FILES_REQUIRED",
                    message: "At least one listing image is required.",
                },
            });
        }
        const uploadedImages = await Promise.all(files.map((file) => imgbbClient.uploadImage(file.buffer, file.originalname)));
        return res.status(201).json({
            success: true,
            message: "Listing images uploaded successfully.",
            data: {
                files: uploadedImages,
            },
        });
    }
    catch (error) {
        next(error);
    }
}
export const uploadController = {
    getMyProfile,
    updateMyProfile,
    uploadAvatar,
    uploadListingImages,
};
