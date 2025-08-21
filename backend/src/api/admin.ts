import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { UserRole, RequestStatus } from '@foia/shared';

const adminRoutes: FastifyPluginAsync = async (server) => {
  // Dashboard metrics
  server.get('/metrics', {
    schema: {
      tags: ['admin'],
      summary: 'Get dashboard metrics'
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const agencyId = request.user!.agencyId;
    
    const [
      totalRequests,
      pendingRequests,
      overdueRequests,
      completedThisMonth,
      averageResponseTime
    ] = await Promise.all([
      server.prisma.request.count({ where: { agencyId } }),
      server.prisma.request.count({ 
        where: { agencyId, status: { in: ['PENDING', 'IN_REVIEW', 'SEARCHING', 'REDACTING'] } }
      }),
      server.prisma.request.count({
        where: {
          agencyId,
          dueDate: { lt: new Date() },
          status: { not: 'CLOSED' }
        }
      }),
      server.prisma.request.count({
        where: {
          agencyId,
          completedDate: {
            gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1)
          }
        }
      }),
      server.prisma.$queryRaw`
        SELECT AVG(EXTRACT(EPOCH FROM (completed_date - received_date))/86400) as avg_days
        FROM "Request"
        WHERE agency_id = ${agencyId} AND completed_date IS NOT NULL
      `
    ]);
    
    return {
      totalRequests,
      pendingRequests,
      overdueRequests,
      completedThisMonth,
      averageResponseTime: (averageResponseTime as any)[0]?.avg_days || 0
    };
  });
  
  // Deadline alerts
  server.get('/alerts', {
    schema: {
      tags: ['admin'],
      summary: 'Get deadline alerts'
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const alerts = await server.prisma.deadlineAlert.findMany({
      where: {
        request: {
          agencyId: request.user!.agencyId
        },
        acknowledged: false
      },
      include: {
        request: {
          select: {
            id: true,
            referenceNumber: true,
            subject: true,
            dueDate: true,
            assignedTo: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    
    return alerts;
  });
  
  // Acknowledge alert
  server.put('/alerts/:id/acknowledge', {
    schema: {
      tags: ['admin'],
      summary: 'Acknowledge deadline alert',
      params: z.object({
        id: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    
    const alert = await server.prisma.deadlineAlert.findFirst({
      where: {
        id,
        request: {
          agencyId: request.user!.agencyId
        }
      }
    });
    
    if (!alert) {
      return reply.code(404).send({ error: 'Alert not found' });
    }
    
    const updated = await server.prisma.deadlineAlert.update({
      where: { id },
      data: {
        acknowledged: true,
        acknowledgedById: request.user!.id,
        acknowledgedAt: new Date()
      }
    });
    
    return updated;
  });
  
  // Users management
  server.get('/users', {
    schema: {
      tags: ['admin'],
      summary: 'Get agency users'
    },
    preHandler: [server.authenticate, server.authorize([UserRole.ADMIN])]
  }, async (request, reply) => {
    const users = await server.prisma.user.findMany({
      where: { agencyId: request.user!.agencyId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        lastLogin: true,
        createdAt: true
      }
    });
    
    return users;
  });
  
  // Update user status
  server.put('/users/:id/status', {
    schema: {
      tags: ['admin'],
      summary: 'Update user status',
      params: z.object({
        id: z.string()
      }),
      body: z.object({
        isActive: z.boolean()
      })
    },
    preHandler: [server.authenticate, server.authorize([UserRole.ADMIN])]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { isActive } = request.body as { isActive: boolean };
    
    const user = await server.prisma.user.findFirst({
      where: {
        id,
        agencyId: request.user!.agencyId
      }
    });
    
    if (!user) {
      return reply.code(404).send({ error: 'User not found' });
    }
    
    const updated = await server.prisma.user.update({
      where: { id },
      data: { isActive }
    });
    
    return {
      id: updated.id,
      email: updated.email,
      isActive: updated.isActive
    };
  });
};

export default adminRoutes;