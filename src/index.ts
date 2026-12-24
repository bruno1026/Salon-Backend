import express, { Request, Response, Application } from 'express';
import http from 'http';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config/env';
import { logger } from './config/logger';
import { connectDB } from './config/db';
import { connectRedis } from './config/redis';
import authRoutes from './routes/authRoutes';
import appointmentRoutes from './routes/appointmentRoutes';
import userRoutes from './routes/userRoutes';
import auditLogRoutes from './routes/auditLogRoutes';
import categoryRoutes from './routes/categoryRoutes';
import serviceRoutes from './routes/serviceRoutes';
import productRoutes from './routes/productRoutes';
import cartRoutes from './routes/cartRoutes';
import orderRoutes from './routes/orderRoutes';
import uploadRoutes from './routes/uploadRoutes';
import landingRoutes from './routes/landingRoutes';
import './jobs/depositTimeoutWorker';
import './jobs/reminderWorker';
import './jobs/cartItemExpirationWorker';

const app: Application = express();
app.set('trust proxy', 'loopback');
const server = http.createServer(app);

const isAllowedOrigin = (origin?: string): boolean => {
  if (!origin) return true;

  if (config.env === 'development') {
    return (
      origin === config.frontendUrl ||
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
    );
  }

  return origin === new URL(config.frontendUrl).origin;
};

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    callback(null, isAllowedOrigin(origin));
  },
  credentials: true,
};

// Socket.io initialization
export const io = new SocketIOServer(server, {
  cors: corsOptions,
  allowRequest: (req, callback) => {
    callback(null, isAllowedOrigin(req.headers.origin));
  },
});

// Middlewares
app.use(cors(corsOptions));
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Custom Express 5 NoSQL injection sanitizer (cleans $ and . keys from req.body, req.params, req.query)
const sanitizeObject = (obj: any) => {
  if (obj && typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      if (key.startsWith('$') || key.includes('.')) {
        delete obj[key];
      } else {
        sanitizeObject(obj[key]);
      }
    }
  }
};

app.use((req: Request, _res: Response, next) => {
  if (req.body) sanitizeObject(req.body);
  if (req.params) sanitizeObject(req.params);
  if (req.query) sanitizeObject(req.query);
  next();
});

// Request logger middleware
app.use((req: Request, _res: Response, next) => {
  logger.http(`${req.method} ${req.url}`);
  next();
});

// Auth Routes
app.use('/api/auth', authRoutes);

// Appointment Routes
app.use('/api/appointments', appointmentRoutes);

// User and Staff Routes
app.use('/api/users', userRoutes);

// Audit Log Routes
app.use('/api/audit-logs', auditLogRoutes);

// Category and Service Catalog Routes
app.use('/api/categories', categoryRoutes);
app.use('/api/services', serviceRoutes);

// E-Commerce Product, Cart, Order and Upload Routes
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/landing', landingRoutes);

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    environment: config.env,
    timestamp: new Date().toISOString(),
  });
});

// Monolithic SPA static serving in staging / production
if (config.isMonolithic) {
  const publicPath = path.join(process.cwd(), 'public');
  app.use(express.static(publicPath));

  app.get(/^(?!\/api).*/, (_req: Request, res: Response) => {
    res.sendFile(path.join(publicPath, 'index.html'));
  });
}

// Start Server
const startServer = async () => {
  try {
    await connectDB();

    const redisConnected = await connectRedis();

    if (!redisConnected && config.env === 'production') {
      throw new Error('Redis is required in production');
    }

    server.listen(config.port, () => {
      logger.info(`Server running in [${config.env}] mode on port ${config.port}`);
    });
  } catch (error) {
    logger.error('Error starting backend server:', error);
    process.exit(1);
  }
};

startServer();

export { app, server };
