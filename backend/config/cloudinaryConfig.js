import './loadEnv.js';
import { v2 as cloudinary } from 'cloudinary';
import { env } from 'node:process';

const cloudinaryConfig = {
  cloud_name: env.CLOUDINARY_CLOUD_NAME?.trim(),
  api_key: env.CLOUDINARY_API_KEY?.trim(),
  api_secret: env.CLOUDINARY_API_SECRET?.trim(),
};

cloudinary.config({
  ...cloudinaryConfig,
});

export function isCloudinaryConfigured() {
  return Object.values(cloudinaryConfig).every(Boolean);
}

export default cloudinary;
