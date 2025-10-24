import winston from 'winston';
import { serverConfig } from './modelConfig.js';

const logger = winston.createLogger({
  level: serverConfig.logLevel,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'rn-rag-system' },
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
  ],
});

// Only add console logging if not running as MCP server
// MCP servers must only output JSON to stdout for protocol compliance
const isMCPServer = process.argv.some(arg => arg.includes('mcp/server.js')) || 
                   process.env.MCP_SERVER === 'true';

if (serverConfig.nodeEnv !== 'production' && !isMCPServer) {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    )
  }));
}

export { logger };
