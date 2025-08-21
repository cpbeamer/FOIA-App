# FOIA Manager - Setup Instructions

## Prerequisites

- Node.js 18+ and npm
- Docker and Docker Compose
- Git

## Quick Start

### 1. Clone and Install Dependencies

```bash
# Install all dependencies
npm install
```

### 2. Environment Configuration

```bash
# Copy environment files
cp .env.example .env
cp backend/.env.example backend/.env

# Edit backend/.env with your configuration if needed
```

### 3. Start Infrastructure Services

```bash
# Start PostgreSQL, Redis, MinIO, and MailHog
docker-compose up -d

# Verify all services are running
docker-compose ps
```

### 4. Database Setup

```bash
# Run database migrations
npm run db:migrate

# Seed with demo data
npm run db:seed
```

### 5. Start Development Servers

```bash
# Start both frontend and backend
npm run dev
```

The application will be available at:
- Frontend: http://localhost:3000
- Backend API: http://localhost:3001
- API Documentation: http://localhost:3001/docs
- MailHog (Email): http://localhost:8025
- MinIO Console: http://localhost:9001 (minioadmin/minioadmin)

## Demo Credentials

After seeding, you can login with:

- **Admin**: admin@foia.gov / password123
- **FOIA Officer**: officer@foia.gov / password123
- **Agency Counsel**: counsel@foia.gov / password123
- **Auditor**: auditor@foia.gov / password123

## Project Structure

```
FOIA-Manager/
├── frontend/          # Next.js frontend application
├── backend/           # Fastify API backend
├── shared/            # Shared types and constants
└── docker-compose.yml # Local development infrastructure
```

## Available Scripts

- `npm run dev` - Start both frontend and backend in development mode
- `npm run dev:frontend` - Start only frontend
- `npm run dev:backend` - Start only backend
- `npm run build` - Build all packages
- `npm run db:migrate` - Run database migrations
- `npm run db:seed` - Seed database with demo data
- `npm run db:studio` - Open Prisma Studio for database management

## Troubleshooting

### Port Already in Use

If you get port conflicts, ensure no other services are running on:
- 3000 (frontend)
- 3001 (backend)
- 5432 (PostgreSQL)
- 6379 (Redis)
- 9000/9001 (MinIO)
- 1025/8025 (MailHog)

### Database Connection Issues

1. Ensure Docker services are running: `docker-compose ps`
2. Check PostgreSQL logs: `docker-compose logs postgres`
3. Verify DATABASE_URL in backend/.env

### Authentication Issues

1. Clear browser localStorage
2. Restart backend server
3. Check JWT_SECRET is set in backend/.env

## Production Deployment

For production deployment:

1. Update environment variables for production
2. Use proper secrets for JWT_SECRET, database passwords
3. Configure real S3 instead of MinIO
4. Set up proper SMTP for email notifications
5. Enable HTTPS with proper certificates
6. Configure rate limiting and security headers
7. Set up monitoring and logging

## Features Implemented

### Core Functionality
- ✅ Multi-tenant agency support
- ✅ Role-based access control (RBAC)
- ✅ FOIA request intake and tracking
- ✅ Document search and retrieval
- ✅ AI-powered redaction suggestions
- ✅ Response packet assembly
- ✅ Deadline monitoring and alerts
- ✅ Complete audit trail

### User Roles
- **Admin**: Full system access, user management
- **FOIA Officer**: Process requests, manage responses
- **Agency Counsel**: Review redactions, legal oversight
- **Auditor**: View-only access to audit trails

### Dashboard Features
- Request metrics and statistics
- Deadline alerts and notifications
- Performance tracking
- Quick actions for common tasks

## Next Steps

To extend this MVP:

1. **Enhanced AI Integration**
   - Connect to OpenAI API for document parsing
   - Improve redaction detection accuracy
   - Add natural language search

2. **Real Integrations**
   - Connect to actual email systems
   - Integrate with document management systems
   - Add portal submission APIs

3. **Advanced Features**
   - Batch processing
   - Template management
   - Advanced reporting
   - Mobile app

4. **Security Enhancements**
   - Two-factor authentication
   - Enhanced encryption
   - Security audit logging
   - Compliance reporting

## Support

For issues or questions, please refer to the documentation or create an issue in the repository.