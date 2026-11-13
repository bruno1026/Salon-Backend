import { connectRedis, redis } from '../config/redis';

async function clearRateLimit() {
  await connectRedis();
  const keys = await redis.keys('*rate_limit*');
  for (const k of keys) {
    await redis.del(k);
  }
  console.log('Cleared rate limit keys from Redis:', keys.length);
  process.exit(0);
}

clearRateLimit().catch(console.error);
