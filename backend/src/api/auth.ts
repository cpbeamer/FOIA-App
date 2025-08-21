import { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserRole } from '@foia/shared';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  agencyId: z.string(),
  role: z.nativeEnum(UserRole)
});

const authRoutes: FastifyPluginAsync = async (server) => {
  // Login
  server.post('/login', {
    schema: {
      tags: ['auth'],
      summary: 'User login',
      body: loginSchema
    }
  }, async (request, reply) => {
    const { email, password } = loginSchema.parse(request.body);
    
    const user = await server.prisma.user.findUnique({
      where: { email },
      include: { agency: true }
    });
    
    if (!user || !await bcrypt.compare(password, user.password)) {
      return reply.code(401).send({ error: 'Invalid credentials' });
    }
    
    if (!user.isActive) {
      return reply.code(403).send({ error: 'Account is disabled' });
    }
    
    // Update last login
    await server.prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() }
    });
    
    // Generate tokens
    const accessToken = server.jwt.sign({
      id: user.id,
      email: user.email,
      role: user.role,
      agencyId: user.agencyId
    });
    
    const refreshToken = server.jwt.sign({
      id: user.id,
      type: 'refresh'
    }, {
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d'
    });
    
    // Store refresh token in Redis
    await server.redis.set(
      `refresh:${user.id}`,
      refreshToken,
      'EX',
      7 * 24 * 60 * 60 // 7 days
    );
    
    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        agency: user.agency
      },
      accessToken,
      refreshToken
    };
  });
  
  // Register (Admin only)
  server.post('/register', {
    schema: {
      tags: ['auth'],
      summary: 'Register new user',
      body: registerSchema
    },
    preHandler: [server.authenticate, server.authorize([UserRole.ADMIN])]
  }, async (request, reply) => {
    const data = registerSchema.parse(request.body);
    
    // Check if email exists
    const existing = await server.prisma.user.findUnique({
      where: { email: data.email }
    });
    
    if (existing) {
      return reply.code(409).send({ error: 'Email already registered' });
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(data.password, 10);
    
    // Create user
    const user = await server.prisma.user.create({
      data: {
        ...data,
        password: hashedPassword
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        agencyId: true
      }
    });
    
    // Log the action
    await server.prisma.auditLog.create({
      data: {
        requestId: '', // No specific request
        userId: request.user!.id,
        action: 'USER_CREATED',
        details: { newUserId: user.id, email: user.email }
      }
    });
    
    return { user };
  });
  
  // Refresh token
  server.post('/refresh', {
    schema: {
      tags: ['auth'],
      summary: 'Refresh access token',
      body: z.object({
        refreshToken: z.string()
      })
    }
  }, async (request, reply) => {
    const { refreshToken } = request.body as { refreshToken: string };
    
    try {
      const decoded = server.jwt.verify<any>(refreshToken);
      
      if (decoded.type !== 'refresh') {
        return reply.code(401).send({ error: 'Invalid token type' });
      }
      
      // Check if token exists in Redis
      const storedToken = await server.redis.get(`refresh:${decoded.id}`);
      
      if (storedToken !== refreshToken) {
        return reply.code(401).send({ error: 'Invalid refresh token' });
      }
      
      // Get user
      const user = await server.prisma.user.findUnique({
        where: { id: decoded.id }
      });
      
      if (!user || !user.isActive) {
        return reply.code(401).send({ error: 'User not found or inactive' });
      }
      
      // Generate new access token
      const accessToken = server.jwt.sign({
        id: user.id,
        email: user.email,
        role: user.role,
        agencyId: user.agencyId
      });
      
      return { accessToken };
      
    } catch (error) {
      return reply.code(401).send({ error: 'Invalid refresh token' });
    }
  });
  
  // Logout
  server.post('/logout', {
    schema: {
      tags: ['auth'],
      summary: 'User logout'
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    // Remove refresh token from Redis
    await server.redis.del(`refresh:${request.user!.id}`);
    
    return { success: true };
  });
  
  // Get current user
  server.get('/me', {
    schema: {
      tags: ['auth'],
      summary: 'Get current user'
    },
    preHandler: [server.authenticate]
  }, async (request, reply) => {
    const user = await server.prisma.user.findUnique({
      where: { id: request.user!.id },
      include: { agency: true }
    });
    
    if (!user) {
      return reply.code(404).send({ error: 'User not found' });
    }
    
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      agency: user.agency
    };
  });
};

export default authRoutes;