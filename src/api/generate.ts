import { Router, Request, Response } from 'express';
import { RAGPipeline } from '../rag/pipeline.js';
import { logger } from '../config/logger.js';

const router = Router();

/**
 * @swagger
 * /api/generate:
 *   post:
 *     summary: Generate an answer using RAG
 *     description: Retrieve relevant context and generate a comprehensive answer using the local LLM
 *     tags: [Generation]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/GenerateRequest'
 *     responses:
 *       200:
 *         description: Successfully generated answer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/GenerateResponse'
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
export function createGenerateRouter(ragPipeline: RAGPipeline): Router {
  router.post('/', async (req: Request, res: Response) => {
    try {
      const { query, topK, stream } = req.body;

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

      logger.info(`Generate request: "${query.substring(0, 100)}..."`);

      // Check if pipeline is ready
      if (!ragPipeline.isReady()) {
        return res.status(503).json({
          error: 'Service unavailable',
          details: 'RAG pipeline is not initialized. Please try again later.',
        });
      }

      // Handle streaming response
      if (stream === true) {
        return handleStreamingGeneration(req, res, ragPipeline, query, topKValue);
      }

      // Perform RAG generation
      const startTime = Date.now();
      const result = await ragPipeline.generate(query, topKValue);
      const totalTime = Date.now() - startTime;

      // Prepare context used for response
      const contextUsed = result.contextUsed.map(context => ({
        content: context.content,
        metadata: context.metadata,
        score: context.score,
      }));

      logger.info(`Generate completed in ${totalTime}ms`);

      res.json({
        answer: result.answer,
        contextUsed,
        metadata: {
          ...result.metadata,
          query: query.substring(0, 100) + (query.length > 100 ? '...' : ''),
          totalTime,
          contextCount: contextUsed.length,
        },
      });
    } catch (error) {
      logger.error('Generate endpoint error:', error);
      
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
      });
    }
  });

  return router;
}

async function handleStreamingGeneration(
  req: Request,
  res: Response,
  ragPipeline: RAGPipeline,
  query: string,
  topK?: number
): Promise<void> {
  try {
    // Set headers for streaming
    res.writeHead(200, {
      'Content-Type': 'text/plain',
      'Transfer-Encoding': 'chunked',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    logger.info(`Starting streaming generation for query: "${query.substring(0, 100)}..."`);

    // Get the streaming generator
    const generator = await ragPipeline.generateStream(query, topK);

    // Stream the response
    for await (const chunk of generator) {
      res.write(chunk);
    }

    res.end();
    logger.info('Streaming generation completed');
  } catch (error) {
    logger.error('Streaming generation error:', error);
    
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
      });
    } else {
      res.write(`\n\nError: ${error instanceof Error ? error.message : 'Unknown error occurred'}`);
      res.end();
    }
  }
}

/**
 * @swagger
 * /api/generate/component/{componentName}:
 *   post:
 *     summary: Generate answer for a specific component
 *     description: Generate a comprehensive answer about a specific React Native component
 *     tags: [Generation]
 *     parameters:
 *       - in: path
 *         name: componentName
 *         required: true
 *         schema:
 *           type: string
 *         description: Name of the React Native component
 *         example: Button
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               query:
 *                 type: string
 *                 description: Specific question about the component
 *                 example: How do I customize the styling?
 *               topK:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 20
 *                 description: Maximum number of context documents to use
 *     responses:
 *       200:
 *         description: Successfully generated component-specific answer
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/GenerateResponse'
 *       400:
 *         description: Bad request
 *       404:
 *         description: Component not found
 *       500:
 *         description: Internal server error
 */
export function createComponentGenerateRouter(ragPipeline: RAGPipeline): Router {
  const componentRouter = Router();

  componentRouter.post('/:componentName', async (req: Request, res: Response) => {
    try {
      const { componentName } = req.params;
      const { query, topK } = req.body;

      // Validate component name
      if (!componentName || componentName.trim().length === 0) {
        return res.status(400).json({
          error: 'Invalid component name',
          details: 'Component name cannot be empty',
        });
      }

      // Build component-specific query
      const componentQuery = query 
        ? `${query} for ${componentName} component`
        : `How to use ${componentName} component?`;

      // Validate topK if provided
      const topKValue = topK ? parseInt(topK) : undefined;
      if (topK && (isNaN(topKValue!) || topKValue! <= 0)) {
        return res.status(400).json({
          error: 'Invalid topK parameter',
          details: 'topK must be a positive integer',
        });
      }

      logger.info(`Component generate request: ${componentName} - "${componentQuery.substring(0, 100)}..."`);

      // Check if pipeline is ready
      if (!ragPipeline.isReady()) {
        return res.status(503).json({
          error: 'Service unavailable',
          details: 'RAG pipeline is not initialized. Please try again later.',
        });
      }

      // First retrieve component-specific context
      const context = await ragPipeline.retrieveByComponent(componentName, topKValue);
      
      if (context.length === 0) {
        return res.status(404).json({
          error: 'Component not found',
          details: `No documentation found for component: ${componentName}`,
        });
      }

      // Generate answer using the component context
      const startTime = Date.now();
      const result = await ragPipeline.generate(componentQuery, topKValue);
      const totalTime = Date.now() - startTime;

      // Prepare context used for response
      const contextUsed = result.contextUsed.map(context => ({
        content: context.content,
        metadata: context.metadata,
        score: context.score,
      }));

      logger.info(`Component generate completed in ${totalTime}ms`);

      res.json({
        answer: result.answer,
        contextUsed,
        metadata: {
          ...result.metadata,
          component: componentName,
          query: componentQuery.substring(0, 100) + (componentQuery.length > 100 ? '...' : ''),
          totalTime,
          contextCount: contextUsed.length,
        },
      });
    } catch (error) {
      logger.error('Component generate endpoint error:', error);
      
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
      });
    }
  });

  return componentRouter;
}
