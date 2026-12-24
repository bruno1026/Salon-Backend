import dotenv from 'dotenv';
import path from 'path';

const envName = process.env.NODE_ENV || 'development';

dotenv.config({
  path: path.resolve(process.cwd(), `.env.${envName}`),
});

process.env.NODE_ENV = envName;

if (envName === 'production') {
  const requiredVars = [
    'MONGO_URI',
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
    'FRONTEND_URL',
    'CLOUDINARY_CLOUD_NAME',
    'CLOUDINARY_API_KEY',
    'CLOUDINARY_API_SECRET',
  ];

  for (const variable of requiredVars) {
    if (!process.env[variable]?.trim()) {
      throw new Error(`Missing environment variable: ${variable}`);
    }
  }
}

export const config = {
  env: envName,
  port: parseInt(process.env.PORT || '3005', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/appsalon_dev',
  redisHost: process.env.REDIS_HOST || '127.0.0.1',
  redisPort: parseInt(process.env.REDIS_PORT || '6379', 10),
  jwtSecret:
    process.env.JWT_SECRET ||
    (envName === 'production' ? '' : 'dev_jwt_secret_local_only'),
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET ||
    (envName === 'production' ? '' : 'dev_jwt_refresh_secret_local_only'),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  cloudinaryUploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || 'appsalon2026',
  isMonolithic: process.env.SERVE_FRONTEND === 'true',
};
