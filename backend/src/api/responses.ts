import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { AuditAction } from '@foia/shared';

const responseRoutes: FastifyPluginAsync = async (server) => {
  // Generate response packet
  server.post('/build', {
    schema: {
      tags: ['responses'],
      summary: 'Build response packet',
      body: z.object({
        requestId: z.string(),
        coverLetter: z.string().optional(),
        includeRecordIds: z.array(z.string())
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { requestId, coverLetter, includeRecordIds } = request.body as any;
    
    // Verify request exists
    const foiaRequest = await server.prisma.request.findFirst({
      where: {
        id: requestId,
        agencyId: request.user!.agencyId
      },
      include: {
        records: {
          where: {
            id: { in: includeRecordIds }
          }
        }
      }
    });
    
    if (!foiaRequest) {
      return reply.code(404).send({ error: 'Request not found' });
    }
    
    // Generate cover letter if not provided
    const finalCoverLetter = coverLetter || generateCoverLetter(foiaRequest);
    
    // Generate Vaughn index
    const vaughnIndex = await generateVaughnIndex(server, includeRecordIds);
    
    // Create response record
    const response = await server.prisma.response.create({
      data: {
        requestId,
        coverLetter: finalCoverLetter,
        vaughnIndex,
        redactedDocuments: includeRecordIds.map((id: string) => 
          `s3://foia-documents/redacted/${id}-redacted.pdf`
        ),
        createdById: request.user!.id
      }
    });
    
    // Audit log
    await server.prisma.auditLog.create({
      data: {
        requestId,
        userId: request.user!.id,
        action: AuditAction.RESPONSE_GENERATED,
        details: {
          responseId: response.id,
          documentCount: includeRecordIds.length
        }
      }
    });
    
    return response;
  });
  
  // Submit response
  server.post('/:id/submit', {
    schema: {
      tags: ['responses'],
      summary: 'Submit response',
      params: z.object({
        id: z.string()
      }),
      body: z.object({
        method: z.enum(['PORTAL', 'EMAIL', 'MAIL'])
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { method } = request.body as any;
    
    const response = await server.prisma.response.findFirst({
      where: {
        id,
        request: {
          agencyId: request.user!.agencyId
        }
      },
      include: {
        request: true
      }
    });
    
    if (!response) {
      return reply.code(404).send({ error: 'Response not found' });
    }
    
    // Mock submission
    const acknowledgementId = `ACK-${Date.now()}`;
    
    // Update response
    const updated = await server.prisma.response.update({
      where: { id },
      data: {
        submittedVia: method,
        submittedAt: new Date(),
        acknowledgementId
      }
    });
    
    // Update request status
    await server.prisma.request.update({
      where: { id: response.requestId },
      data: {
        status: 'SUBMITTED',
        completedDate: new Date()
      }
    });
    
    // Audit log
    await server.prisma.auditLog.create({
      data: {
        requestId: response.requestId,
        userId: request.user!.id,
        action: AuditAction.RESPONSE_SUBMITTED,
        details: {
          responseId: id,
          method,
          acknowledgementId
        }
      }
    });
    
    // Send notification
    await server.queues.notificationQueue.add('send-notification', {
      type: 'email',
      to: response.request.requesterEmail,
      subject: `FOIA Request ${response.request.referenceNumber} - Response Available`,
      content: `Your FOIA request has been processed. Please check the portal for your response.`
    });
    
    return {
      success: true,
      acknowledgementId,
      submittedAt: updated.submittedAt
    };
  });
  
  // Download response packet
  server.get('/:id/download', {
    schema: {
      tags: ['responses'],
      summary: 'Download response packet',
      params: z.object({
        id: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    
    const response = await server.prisma.response.findFirst({
      where: {
        id,
        request: {
          agencyId: request.user!.agencyId
        }
      }
    });
    
    if (!response) {
      return reply.code(404).send({ error: 'Response not found' });
    }
    
    // In production, this would generate a ZIP file with all documents
    return {
      url: `https://s3.amazonaws.com/foia-documents/responses/${id}.zip`,
      expires: new Date(Date.now() + 3600000).toISOString()
    };
  });
};

function generateCoverLetter(request: any): string {
  return `Dear ${request.requesterName},

This letter is in response to your Freedom of Information Act (FOIA) request dated ${request.receivedDate.toLocaleDateString()}, reference number ${request.referenceNumber}.

You requested: ${request.subject}

We have completed our search and review of responsive records. The enclosed documents represent the agency's response to your request.

Some information has been withheld pursuant to applicable FOIA exemptions as detailed in the accompanying Vaughn index.

If you have any questions regarding this response, please contact our FOIA office.

Sincerely,
FOIA Office`;
}

async function generateVaughnIndex(server: any, recordIds: string[]): Promise<any[]> {
  const records = await server.prisma.record.findMany({
    where: { id: { in: recordIds } },
    include: {
      redactions: {
        where: { status: 'APPROVED' }
      }
    }
  });
  
  return records.map((record: any) => {
    const exemptions = [...new Set(record.redactions.map((r: any) => r.exemption))];
    return {
      documentId: record.id,
      documentTitle: record.title,
      pageNumbers: 'All',
      exemptionsCited: exemptions,
      justification: `Information withheld under FOIA exemptions: ${exemptions.join(', ')}`
    };
  });
}

export default responseRoutes;