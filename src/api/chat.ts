import { Router, Request, Response } from 'express';
import { RAGPipeline } from '../rag/pipeline.js';
import { logger } from '../config/logger.js';

/**
 * @swagger
 * /api/chat/stream:
 *   post:
 *     summary: Stream chat response using Server-Sent Events
 *     description: Generate streaming responses for chat interface using SSE
 *     tags: [Chat]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [query]
 *             properties:
 *               query:
 *                 type: string
 *                 description: The user's question
 *                 example: How do I customize Button styling?
 *               topK:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 20
 *                 description: Number of context documents to retrieve
 *     responses:
 *       200:
 *         description: Streaming response
 *         content:
 *           text/event-stream:
 *             schema:
 *               type: string
 *       400:
 *         description: Bad request
 *       500:
 *         description: Internal server error
 */

export function createChatRouter(ragPipeline: RAGPipeline): Router {
  const router = Router();

  // SSE streaming endpoint
  router.post('/stream', async (req: Request, res: Response) => {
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

      logger.info(`Chat stream request: "${query.substring(0, 100)}..."`);

      // Check if pipeline is ready
      if (!ragPipeline.isReady()) {
        return res.status(503).json({
          error: 'Service unavailable',
          details: 'RAG pipeline is not initialized. Please try again later.',
        });
      }

      // Set SSE headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control',
      });

      // Send initial event
      res.write(`event: start\n`);
      res.write(`data: ${JSON.stringify({ message: 'Starting generation...' })}\n\n`);

      try {
        // First, retrieve context and send it
        logger.info('Retrieving context for streaming generation...');
        const context = await ragPipeline.retrieve(query, topKValue);
        
        // Send context event
        res.write(`event: context\n`);
        res.write(`data: ${JSON.stringify({ 
          context: context.map(c => ({
            content: c.content.substring(0, 200) + '...',
            metadata: c.metadata,
            score: c.score
          })),
          count: context.length
        })}\n\n`);

        // Get streaming generator
        const generator = await ragPipeline.generateStream(query, topKValue);

        // Stream the response
        let fullAnswer = '';
        for await (const chunk of generator) {
          fullAnswer += chunk;
          
          // Send chunk event
          res.write(`event: chunk\n`);
          res.write(`data: ${JSON.stringify({ chunk, fullAnswer })}\n\n`);
        }

        // Send completion event
        res.write(`event: complete\n`);
        res.write(`data: ${JSON.stringify({ 
          message: 'Generation completed',
          fullAnswer,
          contextCount: context.length
        })}\n\n`);

        logger.info('Chat streaming completed successfully');
      } catch (streamError) {
        logger.error('Streaming generation error:', streamError);
        
        // Send error event
        res.write(`event: error\n`);
        res.write(`data: ${JSON.stringify({ 
          error: 'Generation failed',
          details: streamError instanceof Error ? streamError.message : 'Unknown error'
        })}\n\n`);
      }

      res.end();
    } catch (error) {
      logger.error('Chat stream endpoint error:', error);
      
      if (!res.headersSent) {
        res.status(500).json({
          error: 'Internal server error',
          details: error instanceof Error ? error.message : 'Unknown error occurred',
        });
      } else {
        res.write(`event: error\n`);
        res.write(`data: ${JSON.stringify({ 
          error: 'Internal server error',
          details: error instanceof Error ? error.message : 'Unknown error occurred'
        })}\n\n`);
        res.end();
      }
    }
  });

  // Regular chat endpoint (non-streaming)
  router.post('/message', async (req: Request, res: Response) => {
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

      const topKValue = topK ? parseInt(topK) : undefined;
      if (topK && (isNaN(topKValue!) || topKValue! <= 0)) {
        return res.status(400).json({
          error: 'Invalid topK parameter',
          details: 'topK must be a positive integer',
        });
      }

      logger.info(`Chat message request: "${query.substring(0, 100)}..."`);

      // Check if pipeline is ready
      if (!ragPipeline.isReady()) {
        return res.status(503).json({
          error: 'Service unavailable',
          details: 'RAG pipeline is not initialized. Please try again later.',
        });
      }

      // Generate response
      const startTime = Date.now();
      const result = await ragPipeline.generate(query, topKValue);
      const totalTime = Date.now() - startTime;

      // Prepare context used for response
      const contextUsed = result.contextUsed.map(context => ({
        content: context.content,
        metadata: context.metadata,
        score: context.score,
      }));

      logger.info(`Chat message completed in ${totalTime}ms`);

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
      logger.error('Chat message endpoint error:', error);
      
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
      });
    }
  });

  return router;
}
