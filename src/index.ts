import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import { createRetrieveRouter, createComponentRouter } from './api/retrieve.js';
import { createGenerateRouter, createComponentGenerateRouter } from './api/generate.js';
import { createStatusRouter } from './api/status.js';
import { createChatRouter } from './api/chat.js';
import { RAGPipeline } from './rag/pipeline.js';
import { specs } from './config/swagger.js';
import { serverConfig, validateConfig } from './config/modelConfig.js';
import { logger } from './config/logger.js';
import fs from 'fs/promises';

class RAGServer {
  private app: express.Application;
  private ragPipeline: RAGPipeline;
  private server: any;

  constructor() {
    this.app = express();
    this.ragPipeline = new RAGPipeline();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com", "https://cdn.tailwindcss.com"],
          scriptSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com", "https://cdn.tailwindcss.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'", "http://localhost:3000", "http://127.0.0.1:3000", "ws://localhost:3000", "ws://127.0.0.1:3000"],
        },
      },
      crossOriginEmbedderPolicy: false, // Disable for development
    }));

    // CORS - Allow all origins for development
    this.app.use(cors({
      origin: true, // Allow all origins
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'HEAD'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Origin', 'X-Requested-With'],
      credentials: false,
      optionsSuccessStatus: 200, // For legacy browser support
      preflightContinue: false,
    }));

    // Handle preflight OPTIONS requests explicitly
    this.app.options('*', (req, res) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, HEAD');
      res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, Origin, X-Requested-With');
      res.sendStatus(200);
    });

    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Request logging
    this.app.use((req, res, next) => {
      logger.info(`${req.method} ${req.path}`, {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        body: req.method === 'POST' ? { ...req.body, query: req.body.query?.substring(0, 100) } : undefined,
      });
      next();
    });
  }

  private setupRoutes(): void {
    // Serve static files for chat interface
    this.app.use(express.static(path.join(process.cwd(), 'public')));

    // Health check API
    this.app.get('/api', (req, res) => {
      res.json({
        name: 'React Native Components RAG API',
        version: '1.0.0',
        status: 'running',
        timestamp: new Date().toISOString(),
        docs: '/api-docs',
        chat: '/',
      });
    });

    // API routes
    this.app.use('/api/retrieve', createRetrieveRouter(this.ragPipeline));
    this.app.use('/api/retrieve/component', createComponentRouter(this.ragPipeline));
    this.app.use('/api/generate', createGenerateRouter(this.ragPipeline));
    this.app.use('/api/generate/component', createComponentGenerateRouter(this.ragPipeline));
    this.app.use('/api/chat', createChatRouter(this.ragPipeline));
    this.app.use('/api/status', createStatusRouter(this.ragPipeline));

    // Swagger documentation
    this.app.use('/api-docs', swaggerUi.serve as any, swaggerUi.setup(specs, {
      explorer: true,
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'RN Components RAG API',
    }) as any);

    // Catch-all route for SPA (serve index.html for non-API routes)
    this.app.get('*', (req, res) => {
      // If it's an API route that doesn't exist, return 404 JSON
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({
          error: 'Not found',
          message: `API route ${req.method} ${req.originalUrl} not found`,
          availableRoutes: [
            'GET /api',
            'POST /api/retrieve',
            'GET /api/retrieve/component/:componentName',
            'POST /api/generate',
            'POST /api/generate/component/:componentName',
            'POST /api/chat/stream',
            'POST /api/chat/message',
            'GET /api/status',
            'POST /api/status/reindex',
            'GET /api/status/components',
            'GET /api-docs',
          ],
        });
      }
      
      // For all other routes, serve the chat interface
      res.sendFile(path.join(process.cwd(), 'public', 'index.html'));
    });
  }

  private setupErrorHandling(): void {
    // Global error handler
    this.app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      logger.error('Unhandled error:', err);
      
      res.status(500).json({
        error: 'Internal server error',
        message: serverConfig.nodeEnv === 'development' ? err.message : 'Something went wrong',
        timestamp: new Date().toISOString(),
      });
    });
  }

  async initialize(): Promise<void> {
    try {
      logger.info('Initializing RAG server...');
      
      // Validate configuration
      validateConfig();
      
      // Ensure logs directory exists
      await this.ensureLogsDirectory();
      
      // Initialize RAG pipeline
      logger.info('Initializing RAG pipeline...');
      await this.ragPipeline.initialize();
      
      logger.info('RAG server initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize RAG server:', error);
      throw error;
    }
  }

  async start(): Promise<void> {
    try {
      await this.initialize();
      
      this.server = this.app.listen(serverConfig.port, () => {
        logger.info(`🚀 RAG server running on port ${serverConfig.port}`);
        logger.info(`💬 Chat interface available at http://localhost:${serverConfig.port}/`);
        logger.info(`📚 API documentation available at http://localhost:${serverConfig.port}/api-docs`);
        logger.info(`🔍 API health check at http://localhost:${serverConfig.port}/api`);
        logger.info(`📊 Status endpoint at http://localhost:${serverConfig.port}/api/status`);
        
        if (serverConfig.nodeEnv === 'development') {
          this.logExampleRequests();
        }
      });

      // Graceful shutdown handling
      process.on('SIGTERM', () => this.shutdown('SIGTERM'));
      process.on('SIGINT', () => this.shutdown('SIGINT'));
      
    } catch (error) {
      logger.error('Failed to start RAG server:', error);
      process.exit(1);
    }
  }

  private async shutdown(signal: string): Promise<void> {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    
    if (this.server) {
      this.server.close(() => {
        logger.info('HTTP server closed');
      });
    }
    
    try {
      await this.ragPipeline.close();
      logger.info('RAG pipeline closed');
    } catch (error) {
      logger.error('Error closing RAG pipeline:', error);
    }
    
    process.exit(0);
  }

  private async ensureLogsDirectory(): Promise<void> {
    try {
      await fs.access('logs');
    } catch {
      await fs.mkdir('logs', { recursive: true });
      logger.info('Created logs directory');
    }
  }

  private logExampleRequests(): void {
    const baseUrl = `http://localhost:${serverConfig.port}`;
    
    logger.info('📝 Example API requests:');
    logger.info(`
Chat interface:
open ${baseUrl}/

Retrieve documents:
curl -X POST ${baseUrl}/api/retrieve \\
  -H "Content-Type: application/json" \\
  -d '{"query": "How to use Button component?"}'

Generate answer:
curl -X POST ${baseUrl}/api/generate \\
  -H "Content-Type: application/json" \\
  -d '{"query": "How do I customize Button styling?"}'

Chat streaming:
curl -X POST ${baseUrl}/api/chat/stream \\
  -H "Content-Type: application/json" \\
  -d '{"query": "How to implement form validation?"}'

System status:
curl ${baseUrl}/api/status
    `);
  }
}

// Start the server
const server = new RAGServer();
server.start().catch((error) => {
  logger.error('Failed to start server:', error);
  process.exit(1);
});
