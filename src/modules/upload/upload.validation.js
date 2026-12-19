import multer from "multer";
const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/jpg",
];
const MAX_AVATAR_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_LISTING_IMAGE_SIZE = 8 * 1024 * 1024; // 8 MB
const createMulterUploader = (maxSize) => multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxSize },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error("Invalid file type. Only JPEG, PNG, and WebP images are allowed."));
        }
    },
});
const avatarMulter = createMulterUploader(MAX_AVATAR_SIZE).single("image");
const listingMulter = createMulterUploader(MAX_LISTING_IMAGE_SIZE).array("images", 5);
export const validateAvatarUpload = (req, res, next) => {
    avatarMulter(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({
                    success: false,
                    error: {
                        code: "FILE_TOO_LARGE",
                        message: "Avatar size must be less than 5MB",
                    },
                });
            }
            return res.status(400).json({
                success: false,
                error: { code: "UPLOAD_ERROR", message: err.message },
            });
        }
        if (err instanceof Error) {
            return res.status(400).json({
                success: false,
                error: { code: "INVALID_FILE", message: err.message },
            });
        }
        next();
    });
};
export const validateListingImagesUpload = (req, res, next) => {
    listingMulter(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            return res.status(400).json({
                success: false,
                error: { code: "UPLOAD_ERROR", message: err.message },
            });
        }
        if (err instanceof Error) {
            return res.status(400).json({
                success: false,
                error: { code: "INVALID_FILE", message: err.message },
            });
        }
        next();
    });
};
