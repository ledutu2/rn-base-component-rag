import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

// Get the project root directory - use environment variable or fallback to hardcoded path
const PROJECT_ROOT =
  process.env.PROJECT_ROOT ||
  '/Users/tungle/saigontechnology/rn-base-component-rag';

export interface ModelConfig {
  model: string;
  ollamaBaseUrl: string;
  embeddingModel: string;
  vectorDimension: number;
  topKResults: number;
  chunkSize: number;
  chunkOverlap: number;
  lanceDbPath: string;
}

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  logLevel: string;
}

export const modelConfig: ModelConfig = {
  model: process.env.MODEL || 'llama3',
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  embeddingModel: process.env.EMBEDDING_MODEL || 'Xenova/bge-base-en-v1.5',
  vectorDimension: parseInt(process.env.VECTOR_DIMENSION || '384'),
  topKResults: parseInt(process.env.TOP_K_RESULTS || '5'),
  chunkSize: parseInt(process.env.CHUNK_SIZE || '1000'),
  chunkOverlap: parseInt(process.env.CHUNK_OVERLAP || '200'),
  lanceDbPath:
    process.env.LANCEDB_PATH || path.join(PROJECT_ROOT, 'data/lancedb'),
};

export const serverConfig: ServerConfig = {
  port: parseInt(process.env.PORT || '3000'),
  nodeEnv: process.env.NODE_ENV || 'development',
  logLevel: process.env.LOG_LEVEL || 'info',
};

// Validate configuration
export function validateConfig(): void {
  const requiredEnvVars = ['MODEL', 'EMBEDDING_MODEL'];
  const missing = requiredEnvVars.filter(
    (envVar) => !process.env[envVar] && !getDefaultValue(envVar)
  );

  if (missing.length > 0) {
    // Only log to console if not running as MCP server
    const isMCPServer = process.env.MCP_SERVER === 'true';
    if (!isMCPServer) {
      console.warn(
        `Warning: Missing environment variables: ${missing.join(
          ', '
        )}. Using default values.`
      );
    }
  }

  if (modelConfig.vectorDimension <= 0) {
    throw new Error('VECTOR_DIMENSION must be a positive integer');
  }

  if (modelConfig.topKResults <= 0) {
    throw new Error('TOP_K_RESULTS must be a positive integer');
  }
}

function getDefaultValue(envVar: string): string | undefined {
  const defaults: Record<string, string> = {
    MODEL: 'llama3',
    EMBEDDING_MODEL: 'Xenova/bge-base-en-v1.5',
  };
  return defaults[envVar];
}
