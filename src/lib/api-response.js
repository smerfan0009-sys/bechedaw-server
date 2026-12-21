export function sendSuccess(res, data, statusCode = 200) {
    return res.status(statusCode).json({
        success: true,
        data,
        error: null,
    });
}
export function sendError(res, statusCode, code, message) {
    return res.status(statusCode).json({
        success: false,
        data: null,
        error: {
            code,
            message,
        },
    });
}
