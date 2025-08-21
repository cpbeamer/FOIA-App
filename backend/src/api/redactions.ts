import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { ExemptionType, RedactionStatus, AuditAction } from '@foia/shared';

const redactionRoutes: FastifyPluginAsync = async (server) => {
  // Get redactions for record
  server.get('/record/:recordId', {
    schema: {
      tags: ['redactions'],
      summary: 'Get redactions for record',
      params: z.object({
        recordId: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { recordId } = request.params as { recordId: string };
    
    const redactions = await server.prisma.redaction.findMany({
      where: {
        recordId,
        record: {
          request: {
            agencyId: request.user!.agencyId
          }
        }
      },
      include: {
        reviewedBy: true
      }
    });
    
    return redactions;
  });
  
  // Create manual redaction
  server.post('/', {
    schema: {
      tags: ['redactions'],
      summary: 'Create manual redaction',
      body: z.object({
        recordId: z.string(),
        requestId: z.string(),
        exemption: z.nativeEnum(ExemptionType),
        reason: z.string(),
        pageNumber: z.number().optional(),
        coordinates: z.object({
          x: z.number(),
          y: z.number(),
          width: z.number(),
          height: z.number()
        }).optional(),
        text: z.string().optional()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const data = request.body as any;
    
    // Verify record belongs to user's agency
    const record = await server.prisma.record.findFirst({
      where: {
        id: data.recordId,
        request: {
          agencyId: request.user!.agencyId
        }
      }
    });
    
    if (!record) {
      return reply.code(404).send({ error: 'Record not found' });
    }
    
    const redaction = await server.prisma.redaction.create({
      data: {
        ...data,
        suggestedBy: 'HUMAN',
        status: RedactionStatus.HUMAN_REVIEWED
      }
    });
    
    // Audit log
    await server.prisma.auditLog.create({
      data: {
        requestId: data.requestId,
        userId: request.user!.id,
        action: AuditAction.REDACTION_APPLIED,
        details: {
          recordId: data.recordId,
          exemption: data.exemption,
          type: 'manual'
        }
      }
    });
    
    return redaction;
  });
  
  // Review AI redaction
  server.put('/:id/review', {
    schema: {
      tags: ['redactions'],
      summary: 'Review AI-suggested redaction',
      params: z.object({
        id: z.string()
      }),
      body: z.object({
        status: z.enum(['APPROVED', 'REJECTED']),
        reason: z.string().optional()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { status, reason } = request.body as any;
    
    const redaction = await server.prisma.redaction.findFirst({
      where: {
        id,
        record: {
          request: {
            agencyId: request.user!.agencyId
          }
        }
      }
    });
    
    if (!redaction) {
      return reply.code(404).send({ error: 'Redaction not found' });
    }
    
    const updated = await server.prisma.redaction.update({
      where: { id },
      data: {
        status,
        reviewedById: request.user!.id,
        reviewedAt: new Date(),
        ...(reason && { reason })
      }
    });
    
    // Audit log
    await server.prisma.auditLog.create({
      data: {
        requestId: redaction.requestId,
        userId: request.user!.id,
        action: AuditAction.REDACTION_REVIEWED,
        details: {
          redactionId: id,
          status,
          reason
        }
      }
    });
    
    return updated;
  });
  
  // Apply redactions to document
  server.post('/apply/:recordId', {
    schema: {
      tags: ['redactions'],
      summary: 'Apply approved redactions to document',
      params: z.object({
        recordId: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { recordId } = request.params as { recordId: string };
    
    // Get all approved redactions
    const redactions = await server.prisma.redaction.findMany({
      where: {
        recordId,
        status: 'APPROVED'
      }
    });
    
    if (redactions.length === 0) {
      return reply.code(400).send({ error: 'No approved redactions to apply' });
    }
    
    // In production, this would:
    // 1. Fetch the original document from S3
    // 2. Apply redactions using pdf-lib
    // 3. Upload redacted version to S3
    // 4. Return the redacted document path
    
    const redactedPath = `s3://foia-documents/redacted/${recordId}-redacted.pdf`;
    
    return {
      success: true,
      redactedPath,
      redactionsApplied: redactions.length
    };
  });
};

export default redactionRoutes;