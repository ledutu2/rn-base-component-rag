import { Router, Request, Response } from 'express';
import { RAGPipeline } from '../rag/pipeline.js';
import { logger } from '../config/logger.js';

/**
 * @swagger
 * /api/status:
 *   get:
 *     summary: Get system status and statistics
 *     description: Returns information about the RAG system status, configuration, and statistics
 *     tags: [System]
 *     responses:
 *       200:
 *         description: System status information
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   enum: [ready, initializing, error]
 *                 stats:
 *                   type: object
 *                   properties:
 *                     documentCount:
 *                       type: integer
 *                     isInitialized:
 *                       type: boolean
 *                     components:
 *                       type: array
 *                       items:
 *                         type: string
 *                     config:
 *                       type: object
 *                 uptime:
 *                   type: number
 *                   description: Server uptime in milliseconds
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */

/**
 * @swagger
 * /api/reindex:
 *   post:
 *     summary: Reindex all documents
 *     description: Force reindexing of all documents in the vector database
 *     tags: [System]
 *     responses:
 *       200:
 *         description: Reindexing completed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 stats:
 *                   type: object
 *       500:
 *         description: Reindexing failed
 */

export function createStatusRouter(ragPipeline: RAGPipeline): Router {
  const router = Router();
  const startTime = Date.now();

  // Health check endpoint
  router.get('/', async (req: Request, res: Response) => {
    try {
      const stats = await ragPipeline.getStats();
      const uptime = Date.now() - startTime;
      
      const status = ragPipeline.isReady() ? 'ready' : 
                    stats.isInitialized ? 'initializing' : 'error';

      res.json({
        status,
        stats,
        uptime,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Status endpoint error:', error);
      
      res.status(500).json({
        status: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
        uptime: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Reindex endpoint
  router.post('/reindex', async (req: Request, res: Response) => {
    try {
      logger.info('Reindex request received');
      
      const startTime = Date.now();
      await ragPipeline.reindex();
      const reindexTime = Date.now() - startTime;
      
      const stats = await ragPipeline.getStats();
      
      logger.info(`Reindexing completed in ${reindexTime}ms`);
      
      res.json({
        message: 'Reindexing completed successfully',
        stats,
        reindexTime,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Reindex endpoint error:', error);
      
      res.status(500).json({
        error: 'Reindexing failed',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Components list endpoint
  router.get('/components', async (req: Request, res: Response) => {
    try {
      const components = await ragPipeline.getAvailableComponents();
      
      res.json({
        components,
        count: components.length,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Components endpoint error:', error);
      
      res.status(500).json({
        error: 'Failed to get components',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}
