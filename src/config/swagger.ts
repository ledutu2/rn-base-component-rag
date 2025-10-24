import swaggerJsdoc from 'swagger-jsdoc';
import { serverConfig } from './modelConfig.js';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'React Native Components RAG API',
      version: '1.0.0',
      description: 'A Retrieval-Augmented Generation API for React Native base components documentation',
      contact: {
        name: 'Tungle',
        email: 'tungle@saigontechnology.com',
      },
    },
    servers: [
      {
        url: `http://localhost:${serverConfig.port}`,
        description: 'Development server',
      },
    ],
    components: {
      schemas: {
        RetrieveRequest: {
          type: 'object',
          required: ['query'],
          properties: {
            query: {
              type: 'string',
              description: 'The search query to find relevant documents',
              example: 'How to use Button component?',
            },
          },
        },
        RetrieveResponse: {
          type: 'object',
          properties: {
            context: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  content: {
                    type: 'string',
                    description: 'The document content',
                  },
                  metadata: {
                    type: 'object',
                    properties: {
                      source: {
                        type: 'string',
                        description: 'Source file path',
                      },
                      title: {
                        type: 'string',
                        description: 'Document title',
                      },
                    },
                  },
                },
              },
            },
            scores: {
              type: 'array',
              items: {
                type: 'number',
              },
              description: 'Similarity scores for each retrieved document',
            },
          },
        },
        GenerateRequest: {
          type: 'object',
          required: ['query'],
          properties: {
            query: {
              type: 'string',
              description: 'The question to generate an answer for',
              example: 'How do I customize the Button component styling?',
            },
          },
        },
        GenerateResponse: {
          type: 'object',
          properties: {
            answer: {
              type: 'string',
              description: 'The generated answer',
            },
            contextUsed: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  content: {
                    type: 'string',
                  },
                  metadata: {
                    type: 'object',
                  },
                },
              },
              description: 'The context documents used to generate the answer',
            },
          },
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              description: 'Error message',
            },
            details: {
              type: 'string',
              description: 'Additional error details',
            },
          },
        },
      },
    },
  },
  apis: ['./src/api/*.ts'], // Path to the API docs
};

export const specs = swaggerJsdoc(options);
