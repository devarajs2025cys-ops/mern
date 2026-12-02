import { extname } from 'node:path';
import multer from 'multer';

export const PROFILE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Map([
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
  ['image/png', new Set(['.png'])],
  ['image/webp', new Set(['.webp'])],
]);

export const profileImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: PROFILE_IMAGE_MAX_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const extension = extname(file.originalname || '').toLowerCase();
    const validExtensions = ALLOWED_IMAGE_TYPES.get(file.mimetype);

    if (!validExtensions || !validExtensions.has(extension)) {
      const error = new Error('Only JPG, JPEG, PNG, and WEBP images are allowed.');
      error.statusCode = 400;
      return callback(error);
    }

    return callback(null, true);
  },
});

export function uploadProfileImageField(req, res, next) {
  req.uploadMaxSizeMb = 2;
  const middleware = profileImageUpload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'file', maxCount: 1 },
  ]);

  middleware(req, res, (err) => {
    if (err) return next(err);
    const uploaded = req.files?.image?.[0] || req.files?.file?.[0] || null;
    req.file = uploaded;
    return next();
  });
}
