import fp from 'fastify-plugin';
import Redis from 'ioredis';
import { FastifyPluginAsync } from 'fastify';

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis;
  }
}

const redisPlugin: FastifyPluginAsync = fp(async (server) => {
  const redis = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000);
      return delay;
    }
  });
  
  redis.on('error', (err) => {
    server.log.error('Redis connection error:', err);
  });
  
  redis.on('connect', () => {
    server.log.info('Connected to Redis');
  });
  
  server.decorate('redis', redis);
  
  server.addHook('onClose', async () => {
    await redis.quit();
  });
});

export { redisPlugin };