import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const configDirectory = dirname(fileURLToPath(import.meta.url));
export const UPLOAD_DIRECTORY = join(configDirectory, '..', 'uploads');

mkdirSync(UPLOAD_DIRECTORY, { recursive: true });

const allowedTypes = new Map([
  ['image/jpeg', new Set(['.jpg', '.jpeg'])],
  ['image/png', new Set(['.png'])],
  ['application/pdf', new Set(['.pdf'])],
]);

const storage = multer.diskStorage({
  destination: UPLOAD_DIRECTORY,
  filename: (_req, file, callback) => {
    callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`);
  },
});

const uploadOptions = {
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const extension = extname(file.originalname).toLowerCase();
    const extensions = allowedTypes.get(file.mimetype);

    if (!extensions || !extensions.has(extension)) {
      const error = new Error('Only JPG, JPEG, PNG, and PDF files are allowed.');
      error.statusCode = 400;
      return callback(error);
    }

    return callback(null, true);
  },
};

export const upload = multer({ ...uploadOptions, storage });
export const taskReportUpload = multer({
  ...uploadOptions,
  storage: multer.memoryStorage(),
});
