export const FOIA_CONSTANTS = {
  DEFAULT_RESPONSE_DEADLINE_DAYS: 20,
  EXPEDITED_DEADLINE_DAYS: 10,
  EXTENSION_DAYS: 10,
  MAX_FILE_SIZE_MB: 100,
  MAX_BATCH_SIZE: 1000,
  
  DEADLINE_WARNING_DAYS: 5,
  DEADLINE_CRITICAL_DAYS: 2,
  
  SUPPORTED_FILE_TYPES: [
    '.pdf', '.doc', '.docx', '.xls', '.xlsx', 
    '.ppt', '.pptx', '.txt', '.rtf', '.eml', 
    '.msg', '.jpg', '.jpeg', '.png', '.tiff'
  ],
  
  REDACTION_CONFIDENCE_THRESHOLD: 0.85,
  
  API_RATE_LIMITS: {
    REQUESTS_PER_MINUTE: 100,
    UPLOADS_PER_HOUR: 50,
    SEARCHES_PER_MINUTE: 30
  }
};

export const ERROR_MESSAGES = {
  UNAUTHORIZED: 'You are not authorized to perform this action',
  REQUEST_NOT_FOUND: 'FOIA request not found',
  RECORD_NOT_FOUND: 'Record not found',
  INVALID_FILE_TYPE: 'Invalid file type',
  FILE_TOO_LARGE: 'File exceeds maximum size limit',
  DEADLINE_PASSED: 'Response deadline has passed',
  REDACTION_FAILED: 'Failed to apply redaction',
  SEARCH_FAILED: 'Search operation failed',
  SUBMISSION_FAILED: 'Failed to submit response'
};

export const SUCCESS_MESSAGES = {
  REQUEST_CREATED: 'FOIA request created successfully',
  REQUEST_ASSIGNED: 'Request assigned successfully',
  SEARCH_COMPLETE: 'Search completed successfully',
  REDACTION_APPLIED: 'Redaction applied successfully',
  RESPONSE_GENERATED: 'Response generated successfully',
  RESPONSE_SUBMITTED: 'Response submitted successfully'
};

export const EXEMPTION_DESCRIPTIONS = {
  EX1_CLASSIFIED: 'Classified information for national defense or foreign policy',
  EX2_INTERNAL_RULES: 'Internal personnel rules and practices',
  EX3_STATUTORY: 'Information prohibited by other statutes',
  EX4_TRADE_SECRETS: 'Trade secrets and commercial information',
  EX5_PRIVILEGED: 'Inter/intra-agency privileged communications',
  EX6_PERSONAL_PRIVACY: 'Personal privacy information',
  EX7_LAW_ENFORCEMENT: 'Law enforcement records',
  EX8_FINANCIAL_INSTITUTIONS: 'Financial institution supervision',
  EX9_GEOLOGICAL: 'Geological and geophysical information'
};