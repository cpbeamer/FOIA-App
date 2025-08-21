# FOIA/Public Records Response Agent

An automated system for government agencies to handle FOIA/public record requests with AI-powered intake, triage, redaction, and response filing.

## Features

- **Request Intake**: Automatic parsing and classification of FOIA requests
- **Smart Search**: Integration with multiple data sources for record retrieval
- **AI Redaction**: Automated PII detection and exemption application
- **Response Assembly**: Automated generation of cover letters and Vaughn indices
- **Deadline Tracking**: 20-day statutory compliance monitoring
- **Audit Trail**: Complete immutable history for compliance

## Tech Stack

- **Frontend**: Next.js 14, React 18, TypeScript, Tailwind CSS
- **Backend**: Node.js, Fastify, TypeScript, Prisma ORM
- **Database**: PostgreSQL, Redis
- **Queue**: BullMQ for background jobs
- **Storage**: S3-compatible object storage

## Getting Started

### Prerequisites

- Node.js 18+
- Docker & Docker Compose
- PostgreSQL 15+
- Redis

### Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. Start services with Docker:
   ```bash
   docker-compose up -d
   ```

5. Run database migrations:
   ```bash
   npm run db:migrate
   ```

6. Seed demo data:
   ```bash
   npm run db:seed
   ```

7. Start development servers:
   ```bash
   npm run dev
   ```

## Architecture

The system follows a microservices architecture with:
- Next.js frontend for user interface
- Fastify API backend for business logic
- PostgreSQL for persistent data
- Redis for caching and session management
- BullMQ for asynchronous job processing
- MinIO/S3 for document storage

## Security

- JWT-based authentication with refresh tokens
- Role-based access control (RBAC)
- Multi-tenant agency isolation
- Encrypted document storage
- Complete audit logging
- Input validation and sanitization

## License

MIT