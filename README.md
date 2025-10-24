# React Native Components RAG System

A complete **Retrieval-Augmented Generation (RAG)** system built with TypeScript for React Native component documentation. This system provides intelligent search and question-answering capabilities over React Native component documentation using local models.

## 🚀 Features

- **Interactive Chat Interface**: Modern web UI with real-time streaming responses
- **MCP Server**: Model Context Protocol server for AI assistant integration
- **Server-Sent Events (SSE)**: Live streaming of AI responses for better UX
- **Local RAG Pipeline**: Complete RAG implementation using LangChain.js
- **Vector Search**: LanceDB for efficient similarity search
- **Local Embeddings**: @xenova/transformers for text embeddings
- **Local LLM**: Llama3 via Ollama for answer generation
- **REST API**: Express.js with comprehensive endpoints
- **Context Display**: Visual representation of retrieved documents
- **Message History**: Persistent chat history with localStorage
- **Responsive Design**: Works seamlessly on desktop and mobile
- **Swagger Documentation**: Interactive API documentation
- **TypeScript**: Full type safety and modern development experience
- **Modular Architecture**: Clean, extensible codebase

## 📋 Prerequisites

- **Node.js** >= 20.0.0
- **Ollama** installed and running locally
- **Llama3 model** pulled in Ollama

### Installing Ollama and Llama3

```bash
# Install Ollama (macOS)
brew install ollama

# Start Ollama service
ollama serve

# Pull Llama3 model
ollama pull llama3
```

## 🛠️ Installation

1. **Clone and install dependencies:**
```bash
cd rn-base-component-rag
npm install
```

2. **Configure environment:**
```bash
cp .env.example .env
# Edit .env file with your preferences
```

3. **Start the server:**
```bash
npm start
```

The server will automatically:
- Initialize the embedding model
- Load and index all documentation from `./docs`
- Start the API server on port 3000 (configurable)
- Serve the interactive chat interface at http://localhost:3000

## 🔧 Configuration

Configure the system via environment variables in `.env`:

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# Model Configuration
MODEL=llama3
OLLAMA_BASE_URL=http://localhost:11434

# Embedding Model Configuration
EMBEDDING_MODEL=Xenova/bge-base-en-v1.5

# Vector Database Configuration
LANCEDB_PATH=./data/lancedb
VECTOR_DIMENSION=384

# RAG Configuration
TOP_K_RESULTS=5
CHUNK_SIZE=1000
CHUNK_OVERLAP=200
```

## 💬 Chat Interface

Access the interactive chat interface at **http://localhost:3000**

### Features:
- **Real-time Streaming**: Responses stream in real-time using Server-Sent Events
- **Context Sidebar**: View retrieved documents that inform each response
- **Message History**: Persistent chat history saved locally
- **Component Tags**: Quick access to all available React Native components
- **Example Questions**: Pre-built queries to get started quickly
- **Responsive Design**: Works on desktop, tablet, and mobile devices
- **Configurable Settings**: Adjust streaming mode and context document count

### Usage:
1. Open http://localhost:3000 in your browser
2. Type your question about React Native components
3. Watch the AI respond in real-time with streaming text
4. View the context documents used to generate the response
5. Continue the conversation with follow-up questions

## 🤖 MCP Server (AI Assistant Integration)

The system includes a **Model Context Protocol (MCP)** server that allows AI assistants like Claude or Cursor to directly access your React Native documentation.

### Starting the MCP Server

**Development mode (with TypeScript compilation):**
```bash
npm run mcp
```

**Production mode (using compiled JavaScript):**
```bash
npm run build  # First build the project
npm run mcp:prod
```

### Configuration for AI Assistants

Add this to your MCP client configuration (e.g., Cursor settings):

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

### Available MCP Tools

- **`retrieve_context`**: Search documentation with natural language queries
  ```typescript
  await callTool('retrieve_context', {
    question: 'How to customize Button styling and handle press events?',
    limit: 5
  });
  ```

- **`search_by_metadata`**: Filter documentation by component name or metadata
  ```typescript
  await callTool('search_by_metadata', {
    filters: { component: 'Button' },
    limit: 10
  });
  ```

- **`get_stats`**: Get system statistics and configuration
  ```typescript
  await callTool('get_stats', {});
  ```

### Available MCP Resources

- **`rn-component://<ComponentName>`**: Access complete documentation for specific components
- **`rn-components://overview`**: Get an overview of all available components

```typescript
// Access complete Button documentation
const buttonDocs = await readResource('rn-component://Button');

// Get system overview
const overview = await readResource('rn-components://overview');
```

### Benefits of MCP Integration

- **Direct AI Access**: AI assistants can query your documentation without manual copy-pasting
- **Context-Aware Responses**: AI gets relevant, up-to-date information about your components
- **Standardized Interface**: Uses MCP protocol for consistent integration across different AI tools
- **Real-time Updates**: Always accesses the latest indexed documentation

## 📚 API Endpoints

### Chat Endpoints

**POST /api/chat/stream** - Streaming chat with Server-Sent Events
```bash
curl -X POST http://localhost:3000/api/chat/stream \
  -H "Content-Type: application/json" \
  -d '{"query": "How to implement form validation?"}'
```

**POST /api/chat/message** - Regular chat response
```bash
curl -X POST http://localhost:3000/api/chat/message \
  -H "Content-Type: application/json" \
  -d '{"query": "What is Button component?"}'
```

### Retrieval Endpoints

**POST /api/retrieve**
```bash
curl -X POST http://localhost:3000/api/retrieve \
  -H "Content-Type: application/json" \
  -d '{"query": "How to use Button component?"}'
```

**GET /api/retrieve/component/{componentName}**
```bash
curl http://localhost:3000/api/retrieve/component/Button
```

### Generation Endpoints

**POST /api/generate**
```bash
curl -X POST http://localhost:3000/api/generate \
  -H "Content-Type: application/json" \
  -d '{"query": "How do I customize Button styling?"}'
```

**POST /api/generate/component/{componentName}**
```bash
curl -X POST http://localhost:3000/api/generate/component/Button \
  -H "Content-Type: application/json" \
  -d '{"query": "How to customize styling?"}'
```

### System Endpoints

**GET /api/status** - System health and statistics
**POST /api/status/reindex** - Force reindex all documents
**GET /api/status/components** - List available components

## 📖 API Documentation

Interactive Swagger documentation is available at:
```
http://localhost:3000/api-docs
```

## 🏗️ Architecture

```
src/
├── index.ts              # Main Express server
├── api/                  # API route handlers
│   ├── retrieve.ts       # Document retrieval endpoints
│   ├── generate.ts       # Answer generation endpoints
│   └── status.ts         # System status endpoints
├── rag/                  # RAG pipeline components
│   ├── pipeline.ts       # Main RAG orchestrator
│   ├── embedder.ts       # Text embedding using @xenova/transformers
│   ├── loader.ts         # Document loading and chunking
│   ├── vectorStore.ts    # LanceDB vector database
│   ├── retriever.ts      # Similarity search and ranking
│   └── generator.ts      # LLM answer generation via Ollama
└── config/               # Configuration and utilities
    ├── modelConfig.ts    # Model and system configuration
    ├── logger.ts         # Winston logging setup
    └── swagger.ts        # OpenAPI documentation
```

## 🔄 Development

**Development mode with auto-reload:**
```bash
npm run dev
```

**Build TypeScript:**
```bash
npm run build
```

**Run tests:**
```bash
npm test
```

## 📊 Performance

The system includes comprehensive logging for performance monitoring:

- **Embedding Generation**: Time to generate embeddings
- **Vector Search**: Similarity search performance
- **LLM Generation**: Answer generation timing
- **End-to-End**: Complete RAG pipeline timing

## 🔧 Customization

### Adding New Embedding Models

Update the `EMBEDDING_MODEL` environment variable:
```env
EMBEDDING_MODEL=Xenova/all-MiniLM-L6-v2
# or
EMBEDDING_MODEL=Xenova/all-mpnet-base-v2
```

### Using Different LLMs

Change the Ollama model:
```env
MODEL=llama3:70b
# or
MODEL=mistral
# or
MODEL=codellama
```

### Adjusting Chunk Settings

Optimize for your document structure:
```env
CHUNK_SIZE=1500          # Larger chunks for more context
CHUNK_OVERLAP=300        # More overlap for better continuity
TOP_K_RESULTS=10         # More context documents
```

## 🚨 Troubleshooting

### Common Issues

1. **Ollama Connection Error**
   - Ensure Ollama is running: `ollama serve`
   - Check the base URL in `.env`

2. **Model Not Found**
   - Pull the model: `ollama pull llama3`
   - Verify available models: `ollama list`

3. **Memory Issues**
   - Reduce `CHUNK_SIZE` and `TOP_K_RESULTS`
   - Use smaller embedding models

4. **Slow Performance**
   - Use quantized models
   - Reduce vector dimensions
   - Optimize chunk sizes

### Logs

Check logs for detailed error information:
```bash
tail -f logs/combined.log
tail -f logs/error.log
```

## 🔮 Future Enhancements

- **MCP Provider**: Adapt for Model Context Protocol
- **Multiple Vector Stores**: Support for different databases
- **Hybrid Search**: Combine semantic and keyword search
- **Caching**: Redis for response caching
- **Authentication**: API key management
- **Rate Limiting**: Request throttling
- **Monitoring**: Metrics and alerting

## 📄 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

---

**Built with ❤️ for the React Native community**
