import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { UserRole, RequestStatus, RecordType, ExemptionType, RedactionStatus, AuditAction } from '@foia/shared';

const prisma = new PrismaClient();

async function seed() {
  console.log('🌱 Starting database seed...');
  
  // Create agency
  const agency = await prisma.agency.upsert({
    where: { acronym: 'DEMO' },
    update: {},
    create: {
      name: 'Demo Government Agency',
      acronym: 'DEMO',
      jurisdiction: 'Federal',
      settings: {
        responseDeadlineDays: 20,
        autoRedactPII: true,
        requireDualApproval: false,
        defaultExemptions: [ExemptionType.EX6_PERSONAL_PRIVACY]
      }
    }
  });
  
  console.log('✅ Agency created:', agency.name);
  
  // Create users
  const hashedPassword = await bcrypt.hash('password123', 10);
  
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@foia.gov' },
    update: {},
    create: {
      email: 'admin@foia.gov',
      password: hashedPassword,
      firstName: 'Admin',
      lastName: 'User',
      role: UserRole.ADMIN,
      agencyId: agency.id
    }
  });
  
  const officerUser = await prisma.user.upsert({
    where: { email: 'officer@foia.gov' },
    update: {},
    create: {
      email: 'officer@foia.gov',
      password: hashedPassword,
      firstName: 'Jane',
      lastName: 'Officer',
      role: UserRole.FOIA_OFFICER,
      agencyId: agency.id
    }
  });
  
  const counselUser = await prisma.user.upsert({
    where: { email: 'counsel@foia.gov' },
    update: {},
    create: {
      email: 'counsel@foia.gov',
      password: hashedPassword,
      firstName: 'John',
      lastName: 'Counsel',
      role: UserRole.AGENCY_COUNSEL,
      agencyId: agency.id
    }
  });
  
  const auditorUser = await prisma.user.upsert({
    where: { email: 'auditor@foia.gov' },
    update: {},
    create: {
      email: 'auditor@foia.gov',
      password: hashedPassword,
      firstName: 'Alice',
      lastName: 'Auditor',
      role: UserRole.AUDITOR,
      agencyId: agency.id
    }
  });
  
  console.log('✅ Users created');
  
  // Create sample FOIA requests
  const now = new Date();
  const dueSoon = new Date(now);
  dueSoon.setDate(dueSoon.getDate() + 5);
  
  const overdue = new Date(now);
  overdue.setDate(overdue.getDate() - 5);
  
  const request1 = await prisma.request.create({
    data: {
      agencyId: agency.id,
      referenceNumber: 'FOIA-2024-DEMO01',
      requesterName: 'John Citizen',
      requesterEmail: 'john.citizen@email.com',
      requesterPhone: '555-0100',
      subject: 'All emails between city manager and vendor re: contract 2022-2023',
      description: 'I am requesting all email communications between the city manager and XYZ Vendor regarding contract negotiations and execution for the period of January 1, 2022 to December 31, 2023.',
      dateRangeStart: new Date('2022-01-01'),
      dateRangeEnd: new Date('2023-12-31'),
      custodians: ['City Manager', 'Procurement Office'],
      keywords: ['contract', 'vendor', 'XYZ', 'negotiation'],
      status: RequestStatus.REDACTING,
      assignedToId: officerUser.id,
      receivedDate: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000), // 10 days ago
      dueDate: dueSoon,
      parsedMetadata: {
        extractedSubject: 'Contract communications',
        extractedCustodians: ['City Manager', 'Procurement Office'],
        extractedDateRange: {
          start: new Date('2022-01-01'),
          end: new Date('2023-12-31')
        },
        extractedKeywords: ['contract', 'vendor', 'email'],
        applicableStatutes: ['5 U.S.C. § 552'],
        estimatedComplexity: 'MEDIUM'
      }
    }
  });
  
  const request2 = await prisma.request.create({
    data: {
      agencyId: agency.id,
      referenceNumber: 'FOIA-2024-DEMO02',
      requesterName: 'Jane Reporter',
      requesterEmail: 'jane@news.com',
      subject: 'Budget documents for fiscal year 2023',
      description: 'All budget documents, reports, and presentations for fiscal year 2023.',
      custodians: ['Finance Department'],
      keywords: ['budget', 'fiscal', '2023'],
      status: RequestStatus.SEARCHING,
      assignedToId: officerUser.id,
      receivedDate: new Date(now.getTime() - 25 * 24 * 60 * 60 * 1000), // 25 days ago
      dueDate: overdue
    }
  });
  
  const request3 = await prisma.request.create({
    data: {
      agencyId: agency.id,
      referenceNumber: 'FOIA-2024-DEMO03',
      requesterName: 'Mike Researcher',
      requesterEmail: 'mike@university.edu',
      subject: 'Environmental impact studies',
      description: 'All environmental impact studies conducted in 2023.',
      custodians: ['Environmental Department'],
      keywords: ['environment', 'impact', 'study'],
      status: RequestStatus.PENDING,
      receivedDate: new Date(),
      dueDate: new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000) // 20 days from now
    }
  });
  
  console.log('✅ FOIA requests created');
  
  // Create sample records for request1
  const record1 = await prisma.record.create({
    data: {
      requestId: request1.id,
      type: RecordType.EMAIL,
      title: 'RE: Contract Discussion with XYZ Vendor',
      description: 'Email thread discussing contract terms',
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
    }
  });
  
  const record2 = await prisma.record.create({
    data: {
      requestId: request1.id,
      type: RecordType.DOCUMENT,
      title: 'XYZ Vendor Contract 2022-2023',
      description: 'Final executed contract document',
      sourceSystem: 'SharePoint',
      originalPath: '/contracts/2022/xyz-vendor-contract.pdf',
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
  });
  
  console.log('✅ Records created');
  
  // Create sample redactions
  await prisma.redaction.createMany({
    data: [
      {
        recordId: record1.id,
        requestId: request1.id,
        exemption: ExemptionType.EX6_PERSONAL_PRIVACY,
        reason: 'Social Security Number detected',
        pageNumber: 1,
        coordinates: { x: 100, y: 200, width: 150, height: 20 },
        text: 'XXX-XX-XXXX',
        suggestedBy: 'AI',
        status: RedactionStatus.AI_SUGGESTED
      },
      {
        recordId: record1.id,
        requestId: request1.id,
        exemption: ExemptionType.EX6_PERSONAL_PRIVACY,
        reason: 'Personal phone number',
        pageNumber: 1,
        coordinates: { x: 100, y: 250, width: 120, height: 20 },
        text: '(XXX) XXX-XXXX',
        suggestedBy: 'AI',
        status: RedactionStatus.APPROVED,
        reviewedById: counselUser.id,
        reviewedAt: new Date()
      },
      {
        recordId: record2.id,
        requestId: request1.id,
        exemption: ExemptionType.EX4_TRADE_SECRETS,
        reason: 'Proprietary pricing information',
        pageNumber: 5,
        coordinates: { x: 50, y: 300, width: 400, height: 100 },
        suggestedBy: 'HUMAN',
        status: RedactionStatus.APPROVED,
        reviewedById: counselUser.id,
        reviewedAt: new Date()
      }
    ]
  });
  
  console.log('✅ Redactions created');
  
  // Create sample response
  const response1 = await prisma.response.create({
    data: {
      requestId: request1.id,
      coverLetter: `Dear John Citizen,

This letter is in response to your Freedom of Information Act (FOIA) request dated ${request1.receivedDate.toLocaleDateString()}, reference number ${request1.referenceNumber}.

You requested: All emails between city manager and vendor re: contract 2022-2023

We have completed our search and review of responsive records. The enclosed documents represent the agency's response to your request.

Some information has been withheld pursuant to applicable FOIA exemptions as detailed in the accompanying Vaughn index.

If you have any questions regarding this response, please contact our FOIA office.

Sincerely,
FOIA Office`,
      vaughnIndex: [
        {
          documentId: record1.id,
          documentTitle: record1.title,
          pageNumbers: '1',
          exemptionsCited: [ExemptionType.EX6_PERSONAL_PRIVACY],
          justification: 'Personal information withheld to protect individual privacy'
        },
        {
          documentId: record2.id,
          documentTitle: record2.title,
          pageNumbers: '5',
          exemptionsCited: [ExemptionType.EX4_TRADE_SECRETS],
          justification: 'Proprietary commercial information withheld'
        }
      ],
      redactedDocuments: [
        's3://foia-documents/redacted/email-001-redacted.pdf',
        's3://foia-documents/redacted/doc-001-redacted.pdf'
      ],
      createdById: officerUser.id
    }
  });
  
  console.log('✅ Response created');
  
  // Create audit logs
  await prisma.auditLog.createMany({
    data: [
      {
        requestId: request1.id,
        userId: officerUser.id,
        action: AuditAction.REQUEST_CREATED,
        details: { referenceNumber: request1.referenceNumber }
      },
      {
        requestId: request1.id,
        userId: adminUser.id,
        action: AuditAction.REQUEST_ASSIGNED,
        details: { assignedTo: officerUser.email }
      },
      {
        requestId: request1.id,
        userId: officerUser.id,
        action: AuditAction.SEARCH_INITIATED,
        details: { keywords: request1.keywords }
      },
      {
        requestId: request1.id,
        userId: officerUser.id,
        action: AuditAction.RECORDS_FOUND,
        details: { count: 2 }
      },
      {
        requestId: request1.id,
        userId: counselUser.id,
        action: AuditAction.REDACTION_REVIEWED,
        details: { redactionsReviewed: 3 }
      },
      {
        requestId: request1.id,
        userId: officerUser.id,
        action: AuditAction.RESPONSE_GENERATED,
        details: { responseId: response1.id }
      }
    ]
  });
  
  console.log('✅ Audit logs created');
  
  // Create deadline alerts
  await prisma.deadlineAlert.createMany({
    data: [
      {
        requestId: request1.id,
        type: 'DUE_SOON',
        message: `Request ${request1.referenceNumber} is due in 5 days`,
        daysUntilDue: 5
      },
      {
        requestId: request2.id,
        type: 'OVERDUE',
        message: `Request ${request2.referenceNumber} is 5 days overdue`,
        daysOverdue: 5
      }
    ]
  });
  
  console.log('✅ Deadline alerts created');
  
  console.log('\n🎉 Seed completed successfully!');
  console.log('\n📝 Login credentials:');
  console.log('Admin: admin@foia.gov / password123');
  console.log('Officer: officer@foia.gov / password123');
  console.log('Counsel: counsel@foia.gov / password123');
  console.log('Auditor: auditor@foia.gov / password123');
}

seed()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });