import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { AuditAction, UserRole } from '@foia/shared';

const auditRoutes: FastifyPluginAsync = async (server) => {
  // Get audit logs for request
  server.get('/:requestId', {
    schema: {
      tags: ['audit'],
      summary: 'Get audit logs for request',
      params: z.object({
        requestId: z.string()
      }),
      querystring: z.object({
        limit: z.number().min(1).max(100).default(50),
        offset: z.number().min(0).default(0)
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { requestId } = request.params as { requestId: string };
    const { limit, offset } = request.query as any;
    
    // Verify request belongs to agency
    const foiaRequest = await server.prisma.request.findFirst({
      where: {
        id: requestId,
        agencyId: request.user!.agencyId
      }
    });
    
    if (!foiaRequest) {
      return reply.code(404).send({ error: 'Request not found' });
    }
    
    const logs = await server.prisma.auditLog.findMany({
      where: { requestId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true
          }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: limit,
      skip: offset
    });
    
    const total = await server.prisma.auditLog.count({
      where: { requestId }
    });
    
    return {
      logs,
      pagination: {
        total,
        limit,
        offset
      }
    };
  });
  
  // Export audit trail
  server.get('/:requestId/export', {
    schema: {
      tags: ['audit'],
      summary: 'Export audit trail',
      params: z.object({
        requestId: z.string()
      })
    },
    preHandler: [server.authenticate, server.authorize([UserRole.AUDITOR, UserRole.ADMIN])]
  }, async (request, reply) => {
    const { requestId } = request.params as { requestId: string };
    
    // Get all audit logs
    const logs = await server.prisma.auditLog.findMany({
      where: {
        requestId,
        request: {
          agencyId: request.user!.agencyId
        }
      },
      include: {
        user: true,
        request: true
      },
      orderBy: { timestamp: 'asc' }
    });
    
    if (logs.length === 0) {
      return reply.code(404).send({ error: 'No audit logs found' });
    }
    
    // Format as CSV or JSON
    const exportData = {
      requestId,
      referenceNumber: logs[0].request.referenceNumber,
      exportedAt: new Date().toISOString(),
      exportedBy: request.user!.email,
      logs: logs.map(log => ({
        timestamp: log.timestamp,
        action: log.action,
        user: `${log.user.firstName} ${log.user.lastName}`,
        details: log.details
      }))
    };
    
    return exportData;
  });
};

export default auditRoutes;