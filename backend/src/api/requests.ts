import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { RequestStatus, UserRole, AuditAction, FOIA_CONSTANTS } from '@foia/shared';
import { nanoid } from 'nanoid';

const createRequestSchema = z.object({
  requesterName: z.string(),
  requesterEmail: z.string().email(),
  requesterPhone: z.string().optional(),
  subject: z.string(),
  description: z.string(),
  dateRangeStart: z.string().datetime().optional(),
  dateRangeEnd: z.string().datetime().optional(),
  custodians: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([])
});

const requestRoutes: FastifyPluginAsync = async (server) => {
  // Get all requests for agency
  server.get('/', {
    schema: {
      tags: ['requests'],
      summary: 'Get all requests',
      querystring: z.object({
        status: z.nativeEnum(RequestStatus).optional(),
        assignedToId: z.string().optional(),
        limit: z.number().min(1).max(100).default(20),
        offset: z.number().min(0).default(0)
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { status, assignedToId, limit, offset } = request.query as any;
    
    const requests = await server.prisma.request.findMany({
      where: {
        agencyId: request.user!.agencyId,
        ...(status && { status }),
        ...(assignedToId && { assignedToId })
      },
      include: {
        assignedTo: {
          select: {
            id: true,
            firstName: true,
            lastName: true
          }
        },
        _count: {
          select: {
            records: true,
            responses: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset
    });
    
    const total = await server.prisma.request.count({
      where: {
        agencyId: request.user!.agencyId,
        ...(status && { status }),
        ...(assignedToId && { assignedToId })
      }
    });
    
    return {
      requests,
      pagination: {
        total,
        limit,
        offset
      }
    };
  });
  
  // Get request by ID
  server.get('/:id', {
    schema: {
      tags: ['requests'],
      summary: 'Get request by ID',
      params: z.object({
        id: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    
    const foiaRequest = await server.prisma.request.findFirst({
      where: {
        id,
        agencyId: request.user!.agencyId
      },
      include: {
        assignedTo: true,
        records: true,
        redactions: {
          include: {
            reviewedBy: true
          }
        },
        responses: {
          include: {
            createdBy: true
          }
        },
        auditLogs: {
          orderBy: { timestamp: 'desc' },
          take: 10
        }
      }
    });
    
    if (!foiaRequest) {
      return reply.code(404).send({ error: 'Request not found' });
    }
    
    return foiaRequest;
  });
  
  // Create request (intake)
  server.post('/intake', {
    schema: {
      tags: ['requests'],
      summary: 'Create new FOIA request',
      body: createRequestSchema
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const data = createRequestSchema.parse(request.body);
    
    // Generate reference number
    const referenceNumber = `FOIA-${new Date().getFullYear()}-${nanoid(6).toUpperCase()}`;
    
    // Calculate due date
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + FOIA_CONSTANTS.DEFAULT_RESPONSE_DEADLINE_DAYS);
    
    // Create request
    const foiaRequest = await server.prisma.request.create({
      data: {
        ...data,
        agencyId: request.user!.agencyId,
        referenceNumber,
        status: RequestStatus.PENDING,
        receivedDate: new Date(),
        dueDate,
        dateRangeStart: data.dateRangeStart ? new Date(data.dateRangeStart) : undefined,
        dateRangeEnd: data.dateRangeEnd ? new Date(data.dateRangeEnd) : undefined
      }
    });
    
    // Create audit log
    await server.prisma.auditLog.create({
      data: {
        requestId: foiaRequest.id,
        userId: request.user!.id,
        action: AuditAction.REQUEST_CREATED,
        details: {
          referenceNumber,
          requesterEmail: data.requesterEmail
        }
      }
    });
    
    // Queue for deadline monitoring
    await server.queues.deadlineQueue.add(
      'monitor-deadline',
      { requestId: foiaRequest.id },
      {
        repeat: {
          pattern: '0 9 * * *' // Daily at 9 AM
        }
      }
    );
    
    // Queue for AI parsing (if document uploaded)
    // This would process the uploaded document
    
    return foiaRequest;
  });
  
  // Upload request document
  server.post('/:id/upload', {
    schema: {
      tags: ['requests'],
      summary: 'Upload original request document',
      params: z.object({
        id: z.string()
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const data = await request.file();
    
    if (!data) {
      return reply.code(400).send({ error: 'No file uploaded' });
    }
    
    // Verify request exists and belongs to agency
    const foiaRequest = await server.prisma.request.findFirst({
      where: { id, agencyId: request.user!.agencyId }
    });
    
    if (!foiaRequest) {
      return reply.code(404).send({ error: 'Request not found' });
    }
    
    // Mock S3 upload
    const storagePath = `s3://foia-documents/requests/${id}/${data.filename}`;
    
    // Update request with document path
    await server.prisma.request.update({
      where: { id },
      data: { originalDocument: storagePath }
    });
    
    // Queue for AI parsing
    // This would extract metadata from the document
    
    return { success: true, path: storagePath };
  });
  
  // Assign request to officer
  server.put('/:id/assign', {
    schema: {
      tags: ['requests'],
      summary: 'Assign request to officer',
      params: z.object({
        id: z.string()
      }),
      body: z.object({
        userId: z.string()
      })
    },
    preHandler: [server.authenticate, server.authorize([UserRole.FOIA_OFFICER, UserRole.ADMIN])]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { userId } = request.body as { userId: string };
    
    // Verify request and user exist
    const [foiaRequest, assignee] = await Promise.all([
      server.prisma.request.findFirst({
        where: { id, agencyId: request.user!.agencyId }
      }),
      server.prisma.user.findFirst({
        where: { id: userId, agencyId: request.user!.agencyId }
      })
    ]);
    
    if (!foiaRequest) {
      return reply.code(404).send({ error: 'Request not found' });
    }
    
    if (!assignee) {
      return reply.code(404).send({ error: 'User not found' });
    }
    
    // Update assignment
    const updated = await server.prisma.request.update({
      where: { id },
      data: {
        assignedToId: userId,
        status: RequestStatus.IN_REVIEW
      }
    });
    
    // Audit log
    await server.prisma.auditLog.create({
      data: {
        requestId: id,
        userId: request.user!.id,
        action: AuditAction.REQUEST_ASSIGNED,
        details: {
          assignedTo: `${assignee.firstName} ${assignee.lastName}`,
          assignedToId: userId
        }
      }
    });
    
    // Send notification
    await server.queues.notificationQueue.add('send-notification', {
      type: 'email',
      to: assignee.email,
      subject: `New FOIA Request Assigned: ${foiaRequest.referenceNumber}`,
      content: `You have been assigned to FOIA request ${foiaRequest.referenceNumber}. Please review at your earliest convenience.`
    });
    
    return updated;
  });
  
  // Update request status
  server.put('/:id/status', {
    schema: {
      tags: ['requests'],
      summary: 'Update request status',
      params: z.object({
        id: z.string()
      }),
      body: z.object({
        status: z.nativeEnum(RequestStatus)
      })
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { status } = request.body as { status: RequestStatus };
    
    const foiaRequest = await server.prisma.request.findFirst({
      where: { id, agencyId: request.user!.agencyId }
    });
    
    if (!foiaRequest) {
      return reply.code(404).send({ error: 'Request not found' });
    }
    
    const updated = await server.prisma.request.update({
      where: { id },
      data: {
        status,
        ...(status === RequestStatus.CLOSED && { completedDate: new Date() })
      }
    });
    
    // Audit log
    await server.prisma.auditLog.create({
      data: {
        requestId: id,
        userId: request.user!.id,
        action: AuditAction.REQUEST_CLOSED,
        details: {
          oldStatus: foiaRequest.status,
          newStatus: status
        }
      }
    });
    
    return updated;
  });
};

export default requestRoutes;