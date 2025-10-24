import { Router, Request, Response } from 'express';
import { RAGPipeline } from '../rag/pipeline.js';
import { logger } from '../config/logger.js';

const router = Router();

/**
 * @swagger
 * /api/retrieve:
 *   post:
 *     summary: Retrieve relevant document chunks
 *     description: Search for relevant document chunks based on a query using vector similarity
 *     tags: [Retrieval]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RetrieveRequest'
 *     responses:
 *       200:
 *         description: Successfully retrieved relevant documents
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RetrieveResponse'
 *       400:
 *         description: Bad request - missing or invalid query
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
export function createRetrieveRouter(ragPipeline: RAGPipeline): Router {
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { query, topK } = req.body;

      // Validate request
      if (!query || typeof query !== 'string') {
        return res.status(400).json({
          error: 'Missing or invalid query parameter',
          details: 'Query must be a non-empty string',
        });
      }

      if (query.trim().length === 0) {
        return res.status(400).json({
          error: 'Empty query',
          details: 'Query cannot be empty or contain only whitespace',
        });
      }

      // Validate topK if provided
      const topKValue = topK ? parseInt(topK) : undefined;
      if (topK && (isNaN(topKValue!) || topKValue! <= 0)) {
        return res.status(400).json({
          error: 'Invalid topK parameter',
          details: 'topK must be a positive integer',
        });
      }

      logger.info(`Retrieve request: "${query.substring(0, 100)}..."`);

      // Check if pipeline is ready
      if (!ragPipeline.isReady()) {
        return res.status(503).json({
          error: 'Service unavailable',
          details: 'RAG pipeline is not initialized. Please try again later.',
        });
      }

      // Perform retrieval
      const startTime = Date.now();
      const results = await ragPipeline.retrieve(query, topKValue);
      const retrievalTime = Date.now() - startTime;

      // Prepare response
      const context = results.map(result => ({
        content: result.content,
        metadata: result.metadata,
      }));

      const scores = results.map(result => result.score);

      logger.info(`Retrieve completed in ${retrievalTime}ms, returned ${results.length} results`);

      res.json({
        context,
        scores,
        metadata: {
          query: query.substring(0, 100) + (query.length > 100 ? '...' : ''),
          retrievalTime,
          resultsCount: results.length,
          topK: topKValue || results.length,
        },
      });
    } catch (error) {
      logger.error('Retrieve endpoint error:', error);
      
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
      });
    }
  });

  return router;
}

/**
 * @swagger
 * /api/retrieve/component/{componentName}:
 *   get:
 *     summary: Retrieve documents for a specific component
 *     description: Get relevant documentation for a specific React Native component
 *     tags: [Retrieval]
 *     parameters:
 *       - in: path
 *         name: componentName
 *         required: true
 *         schema:
 *           type: string
 *         description: Name of the React Native component
 *         example: Button
 *       - in: query
 *         name: topK
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 20
 *         description: Maximum number of results to return
 *     responses:
 *       200:
 *         description: Successfully retrieved component documentation
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/RetrieveResponse'
 *       400:
 *         description: Bad request - invalid component name
 *       404:
 *         description: Component not found
 *       500:
 *         description: Internal server error
 */
export function createComponentRouter(ragPipeline: RAGPipeline): Router {
  const componentRouter = Router();

  componentRouter.get('/:componentName', async (req: Request, res: Response) => {
    try {
      const { componentName } = req.params;
      const { topK } = req.query;

      // Validate component name
      if (!componentName || componentName.trim().length === 0) {
        return res.status(400).json({
          error: 'Invalid component name',
          details: 'Component name cannot be empty',
        });
      }

      // Validate topK if provided
      const topKValue = topK ? parseInt(topK as string) : undefined;
      if (topK && (isNaN(topKValue!) || topKValue! <= 0)) {
        return res.status(400).json({
          error: 'Invalid topK parameter',
          details: 'topK must be a positive integer',
        });
      }

      logger.info(`Component retrieve request: ${componentName}`);

      // Check if pipeline is ready
      if (!ragPipeline.isReady()) {
        return res.status(503).json({
          error: 'Service unavailable',
          details: 'RAG pipeline is not initialized. Please try again later.',
        });
      }

      // Perform component-specific retrieval
      const startTime = Date.now();
      const results = await ragPipeline.retrieveByComponent(componentName, topKValue);
      const retrievalTime = Date.now() - startTime;

      if (results.length === 0) {
        return res.status(404).json({
          error: 'Component not found',
          details: `No documentation found for component: ${componentName}`,
        });
      }

      // Prepare response
      const context = results.map(result => ({
        content: result.content,
        metadata: result.metadata,
      }));

      const scores = results.map(result => result.score);

      logger.info(`Component retrieve completed in ${retrievalTime}ms, returned ${results.length} results`);

      res.json({
        context,
        scores,
        metadata: {
          component: componentName,
          retrievalTime,
          resultsCount: results.length,
          topK: topKValue || results.length,
        },
      });
    } catch (error) {
      logger.error('Component retrieve endpoint error:', error);
      
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
      });
    }
  });

  return componentRouter;
}
