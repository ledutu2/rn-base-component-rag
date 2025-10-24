#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ErrorCode,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { RAGPipeline } from '../rag/pipeline.js';
import { logger } from '../config/logger.js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Set MCP server flag to prevent console logging
process.env.MCP_SERVER = 'true';

/**
 * MCP Server for React Native Components RAG System
 *
 * This server exposes the RAG functionality as MCP tools and resources,
 * allowing AI assistants like Claude or Cursor to directly interact with
 * the React Native components documentation.
 */
class RNComponentsRAGServer {
  private server: Server;
  private ragPipeline: RAGPipeline;
  private initializationPromise: Promise<void> | null = null;

  constructor() {
    this.server = new Server(
      {
        name: 'rn-base-component',
        version: '1.0.0',
      },
      {
        capabilities: {
          resources: {},
          tools: {},
        },
      }
    );

    this.ragPipeline = new RAGPipeline();
    this.setupHandlers();
  }

  private setupHandlers(): void {
    // List available tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'retrieve_context',
            description:
              'Retrieve relevant documentation context for React Native base components based on a query. Returns document chunks with relevance scores. Use this to feed context into your prompts.',
            inputSchema: {
              type: 'object',
              properties: {
                question: {
                  type: 'string',
                  description:
                    'The question or query to find relevant context for',
                },
                limit: {
                  type: 'number',
                  description: 'Maximum number of chunks to retrieve (1-20)',
                  minimum: 1,
                  maximum: 20,
                  default: 5,
                },
              },
              required: ['question'],
            },
          },
          {
            name: 'search_by_metadata',
            description:
              'Search documentation by metadata filters (filename, section, subsection).',
            inputSchema: {
              type: 'object',
              properties: {
                filters: {
                  type: 'object',
                  description: 'Metadata filters as key-value pairs',
                  additionalProperties: true,
                },
                limit: {
                  type: 'number',
                  description: 'Maximum number of results',
                  minimum: 1,
                  maximum: 100,
                  default: 10,
                },
              },
              required: ['filters'],
            },
          },
          {
            name: 'get_stats',
            description:
              'Get system statistics including document count and configuration.',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
        ],
      };
    });

    // List available resources
    this.server.setRequestHandler(
      ListResourcesRequestSchema,
      async (request: any) => {
        try {
          // Always provide basic resources, even if RAG pipeline isn't ready
          const resources = [];

          if (this.ragPipeline.isReady()) {
            const components = await this.ragPipeline.getAvailableComponents();
            resources.push(
              ...components.map((component) => ({
                uri: `rn-component://${component}`,
                mimeType: 'text/markdown',
                name: `${component} Component Documentation`,
                description: `Complete documentation for the ${component} React Native component`,
              }))
            );
          } else {
            // Provide static list of known components when pipeline isn't ready
            const knownComponents = [
              'Accordion',
              'Button',
              'Card',
              'Checkbox',
              'CodeInput',
              'CountDown',
              'Icon',
              'Progress',
              'RadioButton',
              'Slider',
              'Text',
              'TextInput',
              'Typography',
            ];
            resources.push(
              ...knownComponents.map((component) => ({
                uri: `rn-component://${component}`,
                mimeType: 'text/markdown',
                name: `${component} Component Documentation`,
                description: `Complete documentation for the ${component} React Native component (RAG pipeline initializing)`,
              }))
            );
          }

          // Add general resources
          resources.push({
            uri: 'rn-components://overview',
            mimeType: 'text/markdown',
            name: 'React Native Base Components Overview',
            description:
              'Overview of all available React Native base components',
          });

          return { resources };
        } catch (error) {
          logger.error('Failed to list resources:', error);
          return { resources: [] };
        }
      }
    );

    // Read resource content
    this.server.setRequestHandler(
      ReadResourceRequestSchema,
      async (request: any) => {
        const { uri } = request.params;

        try {
          if (uri.startsWith('rn-component://')) {
            const componentName = uri.replace('rn-component://', '');

            // Wait for initialization to complete if it's in progress
            await this.ensureInitialized();

            if (!this.ragPipeline.isReady()) {
              // Debug: Log detailed status
              const stats = await this.ragPipeline.getStats();
              logger.info(`RAG Pipeline Status Check:`, {
                isInitialized: stats.isInitialized,
                documentCount: stats.documentCount,
                components: stats.components.length,
                embedderReady: this.ragPipeline['embedder']?.isReady(),
                vectorStoreReady: this.ragPipeline['vectorStore']?.isReady(),
                generatorReady: this.ragPipeline['generator']?.isReady(),
              });

              // Try to reinitialize if needed
              if (!stats.isInitialized) {
                logger.info('Attempting to reinitialize RAG pipeline...');
                try {
                  await this.ragPipeline.initialize(true); // Force reindex
                  logger.info('RAG pipeline reinitialization successful');
                } catch (reinitError) {
                  logger.error('RAG pipeline reinitialization failed:', reinitError);
                }
              }

              // If still not ready, provide fallback content
              if (!this.ragPipeline.isReady()) {
                return {
                  contents: [
                    {
                      uri,
                      mimeType: 'text/markdown',
                      text: `# ${componentName} Component Documentation

**Status**: RAG pipeline initialization failed or is not ready.

**Debug Info**: 
- Initialized: ${stats.isInitialized}
- Documents: ${stats.documentCount}
- Components: ${stats.components.length}

**Troubleshooting**: 
1. Check if all dependencies are installed
2. Verify the docs directory exists and contains markdown files
3. Check server logs for detailed error messages
4. Try restarting the MCP server

Please check the server logs for more details.`,
                    },
                  ],
                };
              }
            }

            const results = await this.ragPipeline.retrieveByComponent(
              componentName,
              10
            );

            const content = results
              .map(
                (result) =>
                  `## ${result.metadata.title || componentName}\n\n${
                    result.content
                  }`
              )
              .join('\n\n---\n\n');

            return {
              contents: [
                {
                  uri,
                  mimeType: 'text/markdown',
                  text:
                    content ||
                    `No documentation found for ${componentName} component.`,
                },
              ],
            };
          } else if (uri === 'rn-components://overview') {
            const stats = await this.ragPipeline.getStats();
            const components = this.ragPipeline.isReady()
              ? await this.ragPipeline.getAvailableComponents()
              : [
                  'Accordion',
                  'Button',
                  'Card',
                  'Checkbox',
                  'CodeInput',
                  'CountDown',
                  'Icon',
                  'Progress',
                  'RadioButton',
                  'Slider',
                  'Text',
                  'TextInput',
                  'Typography',
                ];

            const content = `# React Native Base Components Overview

## Available Components

${components
  .map((comp) => `- **${comp}**: Access via \`rn-component://${comp}\``)
  .join('\n')}

## System Statistics

- **Total Documents**: ${stats.documentCount}
- **Components Available**: ${stats.components.length}
- **System Status**: ${stats.isInitialized ? 'Ready' : 'Initializing'}

## Usage

Use the \`retrieve_context\` tool to search for specific information about React Native base components, or access individual component documentation using the resource URIs above.

${
  !stats.isInitialized
    ? '\n**Note**: The RAG pipeline is still initializing. Some features may not be available until initialization is complete.'
    : ''
}
`;

            return {
              contents: [
                {
                  uri,
                  mimeType: 'text/markdown',
                  text: content,
                },
              ],
            };
          }

          throw new McpError(
            ErrorCode.InvalidRequest,
            `Unknown resource URI: ${uri}`
          );
        } catch (error) {
          logger.error(`Failed to read resource ${uri}:`, error);
          throw new McpError(
            ErrorCode.InternalError,
            `Failed to read resource: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
        }
      }
    );

    // Handle tool calls
    this.server.setRequestHandler(
      CallToolRequestSchema,
      async (request: any) => {
        const { name, arguments: args } = request.params;

        try {
          switch (name) {
            case 'retrieve_context': {
              const { question, limit = 5 } = args as {
                question: string;
                limit?: number;
              };

              if (!question) {
                throw new McpError(
                  ErrorCode.InvalidParams,
                  'Question parameter is required'
                );
              }

              // Wait for initialization to complete if it's in progress
              await this.ensureInitialized();

              // Check if RAG pipeline is ready
              if (!this.ragPipeline.isReady()) {
                // Try to reinitialize if needed
                const stats = await this.ragPipeline.getStats();
                if (!stats.isInitialized) {
                  logger.info('Attempting to reinitialize RAG pipeline for retrieve_context...');
                  try {
                    await this.ragPipeline.initialize(true); // Force reindex
                    logger.info('RAG pipeline reinitialization successful');
                  } catch (reinitError) {
                    logger.error('RAG pipeline reinitialization failed:', reinitError);
                  }
                }

                // If still not ready, return error response
                if (!this.ragPipeline.isReady()) {
                  return {
                    content: [
                      {
                        type: 'text',
                        text: JSON.stringify(
                          {
                            query: question,
                            results: [],
                            totalResults: 0,
                            status: 'RAG pipeline initialization failed or is not ready.',
                            debug: {
                              isInitialized: stats.isInitialized,
                              documentCount: stats.documentCount,
                              components: stats.components.length,
                            },
                          },
                          null,
                          2
                        ),
                      },
                    ],
                  };
                }
              }

              const results = await this.ragPipeline.retrieve(question, limit);

              return {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify(
                      {
                        query: question,
                        results: results.map((result) => ({
                          content: result.content,
                          metadata: result.metadata,
                          relevanceScore: result.score,
                        })),
                        totalResults: results.length,
                      },
                      null,
                      2
                    ),
                  },
                ],
              };
            }

            case 'search_by_metadata': {
              const { filters, limit = 10 } = args as {
                filters: Record<string, any>;
                limit?: number;
              };

              if (!filters || typeof filters !== 'object') {
                throw new McpError(
                  ErrorCode.InvalidParams,
                  'Filters parameter is required and must be an object'
                );
              }

              // Wait for initialization to complete if it's in progress
              await this.ensureInitialized();

              // Check if RAG pipeline is ready
              if (!this.ragPipeline.isReady()) {
                return {
                  content: [
                    {
                      type: 'text',
                      text: JSON.stringify(
                        {
                          filters,
                          results: [],
                          totalResults: 0,
                          status:
                            'RAG pipeline initialization failed or is not ready.',
                        },
                        null,
                        2
                      ),
                    },
                  ],
                };
              }

              // For this implementation, we'll search by component if specified
              if (filters.component) {
                const results = await this.ragPipeline.retrieveByComponent(
                  filters.component,
                  limit
                );
                return {
                  content: [
                    {
                      type: 'text',
                      text: JSON.stringify(
                        {
                          filters,
                          results: results.map((result) => ({
                            content: result.content,
                            metadata: result.metadata,
                            relevanceScore: result.score,
                          })),
                          totalResults: results.length,
                        },
                        null,
                        2
                      ),
                    },
                  ],
                };
              }

              // For other filters, we'll do a general search
              const searchQuery = Object.entries(filters)
                .map(([key, value]) => `${key}:${value}`)
                .join(' ');

              const results = await this.ragPipeline.retrieve(
                searchQuery,
                limit
              );

              return {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify(
                      {
                        filters,
                        results: results.map((result) => ({
                          content: result.content,
                          metadata: result.metadata,
                          relevanceScore: result.score,
                        })),
                        totalResults: results.length,
                      },
                      null,
                      2
                    ),
                  },
                ],
              };
            }

            case 'get_stats': {
              const stats = await this.ragPipeline.getStats();

              return {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify(
                      {
                        documentCount: stats.documentCount,
                        isInitialized: stats.isInitialized,
                        availableComponents: stats.components,
                        configuration: {
                          embeddingModel: stats.config.embeddingModel,
                          model: stats.config.model,
                          topKResults: stats.config.topKResults,
                          chunkSize: stats.config.chunkSize,
                          chunkOverlap: stats.config.chunkOverlap,
                        },
                      },
                      null,
                      2
                    ),
                  },
                ],
              };
            }

            default:
              throw new McpError(
                ErrorCode.MethodNotFound,
                `Unknown tool: ${name}`
              );
          }
        } catch (error) {
          logger.error(`Tool execution failed for ${name}:`, error);

          if (error instanceof McpError) {
            throw error;
          }

          throw new McpError(
            ErrorCode.InternalError,
            `Tool execution failed: ${
              error instanceof Error ? error.message : 'Unknown error'
            }`
          );
        }
      }
    );
  }

  async start(): Promise<void> {
    try {
      logger.info(
        'Starting MCP server for React Native Base Components RAG...'
      );

      // Create transport and connect first (non-blocking)
      const transport = new StdioServerTransport();
      await this.server.connect(transport);

      logger.info('MCP server started successfully');
      logger.info('Server is ready to handle MCP requests via stdio');

      // Initialize RAG pipeline asynchronously (non-blocking)
      this.initializeRAGPipelineAsync();
    } catch (error) {
      logger.error('Failed to start MCP server:', error);
      process.exit(1);
    }
  }

  private async initializeRAGPipelineAsync(): Promise<void> {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    this.initializationPromise = (async () => {
      try {
        logger.info('Initializing RAG pipeline asynchronously...');
        await this.ragPipeline.initialize();
        logger.info('RAG pipeline initialized successfully');
      } catch (error) {
        logger.error('Failed to initialize RAG pipeline:', error);
        logger.warn(
          'RAG pipeline initialization failed, but MCP server remains operational'
        );
        // Don't exit the process - let the server continue running
        throw error; // Re-throw so callers know initialization failed
      }
    })();

    return this.initializationPromise;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.ragPipeline.isReady()) {
      return;
    }

    if (this.initializationPromise) {
      try {
        await this.initializationPromise;
      } catch (error) {
        // Initialization failed, but we'll still try to provide some response
        logger.warn(
          'RAG pipeline initialization failed, providing fallback response'
        );
      }
    }
  }

  async stop(): Promise<void> {
    try {
      await this.ragPipeline.close();
      logger.info('MCP server stopped');
    } catch (error) {
      logger.error('Error stopping MCP server:', error);
    }
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down MCP server...');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down MCP server...');
  process.exit(0);
});

// Start the MCP server
const mcpServer = new RNComponentsRAGServer();
mcpServer.start().catch((error) => {
  logger.error('Failed to start MCP server:', error);
  process.exit(1);
});
