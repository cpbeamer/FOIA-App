import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { RecordType, AuditAction } from '@foia/shared';

const searchRoutes: FastifyPluginAsync = async (server) => {
  // Run search for request
  server.post('/run', {
    schema: {
      tags: ['search'],
      summary: 'Run search for records',
      body: z.object({
        requestId: z.string(),
        keywords: z.array(z.string()),
        custodians: z.array(z.string()).optional(),
        dateRangeStart: z.string().datetime().optional(),
        dateRangeEnd: z.string().datetime().optional(),
        recordTypes: z.array(z.nativeEnum(RecordType)).optional()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const query = request.body as any;
    
    // Verify request exists
    const foiaRequest = await server.prisma.request.findFirst({
      where: {
        id: query.requestId,
        agencyId: request.user!.agencyId
      }
    });
    
    if (!foiaRequest) {
      return reply.code(404).send({ error: 'Request not found' });
    }
    
    // Update request status
    await server.prisma.request.update({
      where: { id: query.requestId },
      data: { status: 'SEARCHING' }
    });
    
    // Audit log
    await server.prisma.auditLog.create({
      data: {
        requestId: query.requestId,
        userId: request.user!.id,
        action: AuditAction.SEARCH_INITIATED,
        details: {
          keywords: query.keywords,
          custodians: query.custodians
        }
      }
    });
    
    // Queue search job
    const job = await server.queues.searchQueue.add('process-search', {
      query,
      requestId: query.requestId
    });
    
    return {
      success: true,
      jobId: job.id,
      message: 'Search queued for processing'
    };
  });
  
  // Get search history
  server.get('/history/:requestId', {
    schema: {
      tags: ['search'],
      summary: 'Get search history for request',
      params: z.object({
        requestId: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { requestId } = request.params as { requestId: string };
    
    const searches = await server.prisma.search.findMany({
      where: {
        requestId,
        request: {
          agencyId: request.user!.agencyId
        }
      },
      orderBy: { executedAt: 'desc' }
    });
    
    return searches;
  });
};

export default searchRoutes;