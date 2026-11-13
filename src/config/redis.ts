import Redis from 'ioredis';
import { config } from './env';
import { logger } from './logger';

export const redis = new Redis({
  host: config.redisHost,
  port: config.redisPort,
  lazyConnect: true,
  maxRetriesPerRequest: null, // Requerido por BullMQ
  retryStrategy: (times) => Math.min(times * 100, 3000),
});

export const connectRedis = async (): Promise<boolean> => {
  try {
    if (redis.status === 'wait') {
      await Promise.race([
        redis.connect(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Redis connection timeout')), 2000)),
      ]);
    }
    const pong = await Promise.race([
      redis.ping(),
      new Promise<string>((_, reject) => setTimeout(() => reject(new Error('Redis ping timeout')), 2000)),
    ]);
    logger.info(`Redis Connected successfully! PING response: ${pong}`);
    return true;
  } catch (error) {
    logger.warn(`Redis Connection Warning (proceeding without Redis): ${(error as Error).message}`);
    return false;
  }
};
