import fp from 'fastify-plugin';
import { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import { UserRole } from '@foia/shared';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    authorize: (roles: UserRole[]) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
      role: UserRole;
      agencyId: string;
    };
  }
}

const authPlugin: FastifyPluginAsync = fp(async (server) => {
  // Authentication decorator
  server.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const token = request.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
      
      const decoded = server.jwt.verify<any>(token);
      
      // Get user from database
      const user = await server.prisma.user.findUnique({
        where: { id: decoded.id },
        select: {
          id: true,
          email: true,
          role: true,
          agencyId: true,
          isActive: true
        }
      });
      
      if (!user || !user.isActive) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
      
      request.user = {
        id: user.id,
        email: user.email,
        role: user.role as UserRole,
        agencyId: user.agencyId
      };
      
    } catch (error) {
      return reply.code(401).send({ error: 'Invalid token' });
    }
  });
  
  // Authorization decorator
  server.decorate('authorize', (roles: UserRole[]) => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      if (!request.user) {
        return reply.code(401).send({ error: 'Unauthorized' });
      }
      
      if (!roles.includes(request.user.role)) {
        return reply.code(403).send({ error: 'Forbidden' });
      }
    };
  });
});

export { authPlugin };