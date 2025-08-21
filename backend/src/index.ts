import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import sensible from '@fastify/sensible';
import swagger from '@fastify/swagger';
import swaggerUI from '@fastify/swagger-ui';

import { authPlugin } from './plugins/auth';
import { prismaPlugin } from './plugins/prisma';
import { redisPlugin } from './plugins/redis';
import { queuePlugin } from './plugins/queue';

import authRoutes from './api/auth';
import requestRoutes from './api/requests';
import recordRoutes from './api/records';
import redactionRoutes from './api/redactions';
import responseRoutes from './api/responses';
import searchRoutes from './api/search';
import auditRoutes from './api/audit';
import adminRoutes from './api/admin';

const server = Fastify({
  logger: {
    level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
    transport: process.env.NODE_ENV === 'development' 
      ? { target: 'pino-pretty' }
      : undefined
  }
});

async function main() {
  try {
    // Security plugins
    await server.register(helmet, {
      contentSecurityPolicy: false
    });
    
    await server.register(cors, {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      credentials: true
    });
    
    await server.register(rateLimit, {
      max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
      timeWindow: parseInt(process.env.RATE_LIMIT_TIMEWINDOW || '60000')
    });
    
    // Core plugins
    await server.register(sensible);
    
    await server.register(jwt, {
      secret: process.env.JWT_SECRET!,
      sign: {
        expiresIn: process.env.JWT_EXPIRES_IN || '15m'
      }
    });
    
    await server.register(multipart, {
      limits: {
        fileSize: 100 * 1024 * 1024 // 100MB
      }
    });
    
    // Swagger documentation
    await server.register(swagger, {
      swagger: {
        info: {
          title: 'FOIA Manager API',
          description: 'API for FOIA/Public Records Response Agent',
          version: '1.0.0'
        },
        host: `localhost:${process.env.PORT || 3001}`,
        schemes: ['http'],
        consumes: ['application/json'],
        produces: ['application/json'],
        tags: [
          { name: 'auth', description: 'Authentication endpoints' },
          { name: 'requests', description: 'FOIA request management' },
          { name: 'records', description: 'Document management' },
          { name: 'redactions', description: 'Redaction management' },
          { name: 'responses', description: 'Response assembly' },
          { name: 'search', description: 'Document search' },
          { name: 'audit', description: 'Audit trail' },
          { name: 'admin', description: 'Admin operations' }
        ]
      }
    });
    
    await server.register(swaggerUI, {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: false
      }
    });
    
    // Custom plugins
    await server.register(prismaPlugin);
    await server.register(redisPlugin);
    await server.register(queuePlugin);
    await server.register(authPlugin);
    
    // API Routes
    await server.register(authRoutes, { prefix: '/api/auth' });
    await server.register(requestRoutes, { prefix: '/api/requests' });
    await server.register(recordRoutes, { prefix: '/api/records' });
    await server.register(redactionRoutes, { prefix: '/api/redactions' });
    await server.register(responseRoutes, { prefix: '/api/responses' });
    await server.register(searchRoutes, { prefix: '/api/search' });
    await server.register(auditRoutes, { prefix: '/api/audit' });
    await server.register(adminRoutes, { prefix: '/api/admin' });
    
    // Health check
    server.get('/health', async () => {
      return { 
        status: 'ok', 
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
      };
    });
    
    // Start server
    const port = parseInt(process.env.PORT || '3001');
    const host = process.env.HOST || '0.0.0.0';
    
    await server.listen({ port, host });
    
    console.log(`🚀 FOIA Manager API running at http://${host}:${port}`);
    console.log(`📚 API Documentation at http://${host}:${port}/docs`);
    
  } catch (error) {
    server.log.error(error);
    process.exit(1);
  }
}

// Graceful shutdown
['SIGINT', 'SIGTERM'].forEach(signal => {
  process.on(signal, async () => {
    await server.close();
    process.exit(0);
  });
});

main();