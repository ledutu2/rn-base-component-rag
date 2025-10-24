# MCP Server for React Native Base Components RAG

This directory contains the Model Context Protocol (MCP) server implementation that exposes the React Native base components RAG system functionality to AI assistants like Claude and Cursor.

## Overview

The MCP server provides:

### Tools

- **`retrieve_context`**: Search and retrieve relevant documentation chunks based on a query
- **`search_by_metadata`**: Filter documentation by metadata (component name, filename, etc.)
- **`get_stats`**: Get system statistics and configuration information

### Resources

- **`rn-component://<ComponentName>`**: Access complete documentation for specific components
- **`rn-components://overview`**: Get an overview of all available components and system status

## Usage

### Starting the MCP Server

**Development mode (with TypeScript compilation):**

```bash
# From the project root
npm run mcp
```

**Production mode (using compiled JavaScript - recommended):**

```bash
# From the project root
npm run build     # First build the project
npm run mcp:prod  # Run from compiled JS
```

### Connecting from Cursor/Claude

Add this configuration to your MCP client:

**For Development:**

```json
{
  "mcpServers": {
    "rn-base-component": {
      "command": "npm",
      "args": ["run", "mcp"],
      "cwd": "/path/to/rn-base-component-rag"
    }
  }
}
```

**For Production (recommended):**

```json
{
  "mcpServers": {
    "rn-base-component": {
      "command": "npm",
      "args": ["run", "mcp:prod"],
      "cwd": "/path/to/rn-base-component-rag"
    }
  }
}
```

### Example Tool Usage

#### Retrieve Context

```typescript
// Search for information about Button component
await callTool('retrieve_context', {
  question: 'How to customize Button styling and props?',
  limit: 5,
});
```

#### Search by Metadata

```typescript
// Find all documentation for a specific component
await callTool('search_by_metadata', {
  filters: { component: 'Button' },
  limit: 10,
});
```

#### Get System Stats

```typescript
// Get system information
await callTool('get_stats', {});
```

### Example Resource Access

```typescript
// Read Button component documentation
const buttonDocs = await readResource('rn-component://Button');

// Get system overview
const overview = await readResource('rn-components://overview');
```

## Architecture

The MCP server is built on top of the existing RAG pipeline and provides a standardized interface for AI assistants to:

1. **Query Documentation**: Use natural language to search through React Native component docs
2. **Access Structured Data**: Get component-specific documentation via resource URIs
3. **Monitor System**: Check system status and configuration

## Integration Benefits

- **Direct AI Access**: AI assistants can directly query your documentation without manual copy-pasting
- **Context-Aware Responses**: AI gets relevant, up-to-date information about your components
- **Standardized Interface**: Uses MCP protocol for consistent integration across different AI tools
- **Real-time Updates**: Always accesses the latest indexed documentation

## Development

The MCP server automatically initializes the RAG pipeline and provides error handling for all operations. Logs are written to the same logging system as the main application.

### Error Handling

- Invalid parameters return appropriate MCP error codes
- RAG pipeline failures are logged and converted to MCP errors
- Graceful shutdown handling for SIGINT/SIGTERM signals

### Extending Functionality

To add new tools or resources:

1. Add tool definition to `ListToolsRequestSchema` handler
2. Implement tool logic in `CallToolRequestSchema` handler
3. Add resource definitions to `ListResourcesRequestSchema` handler (if needed)
4. Implement resource reading in `ReadResourceRequestSchema` handler (if needed)
