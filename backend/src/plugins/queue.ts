import fp from 'fastify-plugin';
import { Queue, Worker, QueueEvents } from 'bullmq';
import { FastifyPluginAsync } from 'fastify';
import Redis from 'ioredis';

declare module 'fastify' {
  interface FastifyInstance {
    queues: {
      deadlineQueue: Queue;
      redactionQueue: Queue;
      searchQueue: Queue;
      notificationQueue: Queue;
    };
  }
}

const queuePlugin: FastifyPluginAsync = fp(async (server) => {
  const connection = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
    maxRetriesPerRequest: null
  });
  
  // Create queues
  const deadlineQueue = new Queue('deadline-monitoring', { connection });
  const redactionQueue = new Queue('redaction-processing', { connection });
  const searchQueue = new Queue('search-processing', { connection });
  const notificationQueue = new Queue('notifications', { connection });
  
  server.decorate('queues', {
    deadlineQueue,
    redactionQueue,
    searchQueue,
    notificationQueue
  });
  
  // Initialize workers
  initializeWorkers(server, connection);
  
  server.addHook('onClose', async () => {
    await deadlineQueue.close();
    await redactionQueue.close();
    await searchQueue.close();
    await notificationQueue.close();
  });
});

function initializeWorkers(server: any, connection: Redis) {
  // Deadline monitoring worker
  new Worker('deadline-monitoring', async (job) => {
    const { requestId } = job.data;
    server.log.info(`Processing deadline check for request ${requestId}`);
    
    const request = await server.prisma.request.findUnique({
      where: { id: requestId }
    });
    
    if (!request) return;
    
    const now = new Date();
    const daysUntilDue = Math.ceil((request.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    
    if (daysUntilDue <= 5 && daysUntilDue > 0) {
      await server.prisma.deadlineAlert.create({
        data: {
          requestId,
          type: 'DUE_SOON',
          message: `Request ${request.referenceNumber} is due in ${daysUntilDue} days`,
          daysUntilDue
        }
      });
    } else if (daysUntilDue <= 0) {
      const daysOverdue = Math.abs(daysUntilDue);
      await server.prisma.deadlineAlert.create({
        data: {
          requestId,
          type: 'OVERDUE',
          message: `Request ${request.referenceNumber} is ${daysOverdue} days overdue`,
          daysOverdue
        }
      });
    }
  }, { connection });
  
  // Redaction processing worker
  new Worker('redaction-processing', async (job) => {
    const { recordId, requestId } = job.data;
    server.log.info(`Processing AI redactions for record ${recordId}`);
    
    // Mock AI redaction detection
    const mockRedactions = [
      {
        exemption: 'EX6_PERSONAL_PRIVACY',
        reason: 'Social Security Number detected',
        pageNumber: 1,
        coordinates: { x: 100, y: 200, width: 150, height: 20 },
        text: 'XXX-XX-XXXX',
        suggestedBy: 'AI',
        status: 'AI_SUGGESTED'
      },
      {
        exemption: 'EX6_PERSONAL_PRIVACY',
        reason: 'Phone number detected',
        pageNumber: 1,
        coordinates: { x: 100, y: 250, width: 120, height: 20 },
        text: '(XXX) XXX-XXXX',
        suggestedBy: 'AI',
        status: 'AI_SUGGESTED'
      }
    ];
    
    for (const redaction of mockRedactions) {
      await server.prisma.redaction.create({
        data: {
          recordId,
          requestId,
          ...redaction
        }
      });
    }
    
    return { recordId, redactionsApplied: mockRedactions.length };
  }, { connection });
  
  // Search processing worker
  new Worker('search-processing', async (job) => {
    const { query, requestId } = job.data;
    server.log.info(`Processing search for request ${requestId}`);
    
    // Mock search results
    const mockResults = [
      {
        type: 'EMAIL',
        title: 'RE: Contract Discussion with Vendor',
        sourceSystem: 'Exchange',
        originalPath: '/emails/2023/contract-discussion.eml',
        storagePath: 's3://foia-documents/records/email-001.eml',
        fileSize: 25600,
        mimeType: 'message/rfc822',
        metadata: {
          author: 'john.doe@agency.gov',
          createdDate: new Date('2023-03-15'),
          custodian: 'City Manager',
          tags: ['contract', 'vendor', 'procurement']
        },
        isResponsive: true,
        needsRedaction: true
      },
      {
        type: 'DOCUMENT',
        title: 'Vendor Contract 2022-2023',
        sourceSystem: 'SharePoint',
        originalPath: '/contracts/2022/vendor-contract.pdf',
        storagePath: 's3://foia-documents/records/doc-001.pdf',
        fileSize: 512000,
        mimeType: 'application/pdf',
        metadata: {
          author: 'Legal Department',
          createdDate: new Date('2022-12-01'),
          pageCount: 25,
          tags: ['contract', 'vendor', 'legal']
        },
        isResponsive: true,
        needsRedaction: true
      }
    ];
    
    // Store search results
    await server.prisma.search.create({
      data: {
        requestId,
        query,
        resultCount: mockResults.length,
        results: mockResults
      }
    });
    
    // Create record entries
    for (const result of mockResults) {
      const record = await server.prisma.record.create({
        data: {
          requestId,
          ...result
        }
      });
      
      // Queue for redaction processing
      if (result.needsRedaction) {
        await server.queues.redactionQueue.add('process-redaction', {
          recordId: record.id,
          requestId
        });
      }
    }
    
    return { requestId, recordsFound: mockResults.length };
  }, { connection });
  
  // Notification worker
  new Worker('notifications', async (job) => {
    const { type, to, subject, content } = job.data;
    server.log.info(`Sending ${type} notification to ${to}`);
    
    // Mock email sending
    // In production, integrate with SMTP service
    console.log(`Email sent to ${to}: ${subject}`);
    
    return { sent: true, to, subject };
  }, { connection });
}

export { queuePlugin };