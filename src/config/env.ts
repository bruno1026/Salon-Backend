import dotenv from 'dotenv';
import path from 'path';

const envName = process.env.NODE_ENV || 'production';
dotenv.config({ path: path.resolve(process.cwd(), `.env.${envName}`) });
dotenv.config({ path: path.resolve(process.cwd(), '.env.production') });

export const config = {
  env: envName,
  port: parseInt(process.env.PORT || '3005', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/appsalon_dev',
  redisHost: process.env.REDIS_HOST || 'localhost',
  redisPort: parseInt(process.env.REDIS_PORT || '6379', 10),
  jwtSecret: process.env.JWT_SECRET || 'default_jwt_secret',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'default_jwt_refresh_secret',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || 't0fuh1i2',
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '624145477832182',
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
  cloudinaryUploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || 'appsalon2026',
  isMonolithic: envName !== 'development',
};
