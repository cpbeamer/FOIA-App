import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { RecordType } from '@foia/shared';

const recordRoutes: FastifyPluginAsync = async (server) => {
  // Get records for request
  server.get('/request/:requestId', {
    schema: {
      tags: ['records'],
      summary: 'Get records for request',
      params: z.object({
        requestId: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { requestId } = request.params as { requestId: string };
    
    const records = await server.prisma.record.findMany({
      where: {
        requestId,
        request: {
          agencyId: request.user!.agencyId
        }
      },
      include: {
        redactions: {
          where: {
            status: 'APPROVED'
          }
        }
      }
    });
    
    return records;
  });
  
  // Get record by ID
  server.get('/:id', {
    schema: {
      tags: ['records'],
      summary: 'Get record by ID',
      params: z.object({
        id: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    
    const record = await server.prisma.record.findFirst({
      where: {
        id,
        request: {
          agencyId: request.user!.agencyId
        }
      },
      include: {
        redactions: true
      }
    });
    
    if (!record) {
      return reply.code(404).send({ error: 'Record not found' });
    }
    
    return record;
  });
  
  // Update record metadata
  server.put('/:id', {
    schema: {
      tags: ['records'],
      summary: 'Update record metadata',
      params: z.object({
        id: z.string()
      }),
      body: z.object({
        isResponsive: z.boolean().optional(),
        needsRedaction: z.boolean().optional(),
        metadata: z.record(z.any()).optional()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const updates = request.body as any;
    
    const record = await server.prisma.record.findFirst({
      where: {
        id,
        request: {
          agencyId: request.user!.agencyId
        }
      }
    });
    
    if (!record) {
      return reply.code(404).send({ error: 'Record not found' });
    }
    
    const updated = await server.prisma.record.update({
      where: { id },
      data: updates
    });
    
    return updated;
  });
  
  // Download record
  server.get('/:id/download', {
    schema: {
      tags: ['records'],
      summary: 'Download record file',
      params: z.object({
        id: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    
    const record = await server.prisma.record.findFirst({
      where: {
        id,
        request: {
          agencyId: request.user!.agencyId
        }
      }
    });
    
    if (!record) {
      return reply.code(404).send({ error: 'Record not found' });
    }
    
    // In production, this would fetch from S3 and stream the file
    // For now, return mock data
    return {
      url: `https://s3.amazonaws.com/foia-documents/${record.storagePath}`,
      expires: new Date(Date.now() + 3600000).toISOString() // 1 hour
    };
  });
};

export default recordRoutes;