import { UserRole, RequestStatus, ExemptionType, RecordType, RedactionStatus, AuditAction } from './enums';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  agencyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Agency {
  id: string;
  name: string;
  acronym: string;
  jurisdiction: string;
  settings: AgencySettings;
  createdAt: Date;
  updatedAt: Date;
}

export interface AgencySettings {
  responseDeadlineDays: number;
  autoRedactPII: boolean;
  requireDualApproval: boolean;
  defaultExemptions: ExemptionType[];
}

export interface FOIARequest {
  id: string;
  agencyId: string;
  referenceNumber: string;
  requesterName: string;
  requesterEmail: string;
  requesterPhone?: string;
  subject: string;
  description: string;
  dateRange?: {
    start: Date;
    end: Date;
  };
  custodians: string[];
  keywords: string[];
  status: RequestStatus;
  assignedTo?: string;
  receivedDate: Date;
  dueDate: Date;
  completedDate?: Date;
  originalDocument?: string;
  parsedMetadata?: RequestMetadata;
  createdAt: Date;
  updatedAt: Date;
}

export interface RequestMetadata {
  extractedSubject: string;
  extractedCustodians: string[];
  extractedDateRange?: {
    start: Date;
    end: Date;
  };
  extractedKeywords: string[];
  applicableStatutes: string[];
  estimatedComplexity: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface Record {
  id: string;
  requestId: string;
  type: RecordType;
  title: string;
  description?: string;
  sourceSystem: string;
  originalPath: string;
  storagePath: string;
  fileSize: number;
  mimeType: string;
  metadata: RecordMetadata;
  isResponsive: boolean;
  needsRedaction: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface RecordMetadata {
  author?: string;
  createdDate?: Date;
  modifiedDate?: Date;
  custodian?: string;
  tags?: string[];
  pageCount?: number;
}

export interface Redaction {
  id: string;
  recordId: string;
  requestId: string;
  exemption: ExemptionType;
  reason: string;
  pageNumber?: number;
  coordinates?: RedactionCoordinates;
  text?: string;
  suggestedBy: 'AI' | 'HUMAN';
  status: RedactionStatus;
  reviewedBy?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface RedactionCoordinates {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Response {
  id: string;
  requestId: string;
  coverLetter: string;
  vaughnIndex: VaughnIndexEntry[];
  redactedDocuments: string[];
  responsePackagePath: string;
  submittedVia?: 'PORTAL' | 'EMAIL' | 'MAIL';
  submittedAt?: Date;
  acknowledgementId?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface VaughnIndexEntry {
  documentId: string;
  documentTitle: string;
  pageNumbers: string;
  exemptionsCited: ExemptionType[];
  justification: string;
}

export interface AuditLog {
  id: string;
  requestId: string;
  userId: string;
  action: AuditAction;
  details: any;
  ipAddress?: string;
  userAgent?: string;
  timestamp: Date;
}

export interface SearchQuery {
  requestId: string;
  keywords: string[];
  custodians?: string[];
  dateRange?: {
    start: Date;
    end: Date;
  };
  recordTypes?: RecordType[];
  limit?: number;
  offset?: number;
}

export interface DeadlineAlert {
  id: string;
  requestId: string;
  type: 'DUE_SOON' | 'OVERDUE' | 'ESCALATION';
  message: string;
  daysUntilDue?: number;
  daysOverdue?: number;
  acknowledged: boolean;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  createdAt: Date;
}

export interface SubmissionResult {
  success: boolean;
  submissionId?: string;
  error?: string;
  timestamp: Date;
}