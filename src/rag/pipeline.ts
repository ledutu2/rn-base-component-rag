import { DocumentLoader } from './loader.js';
import { Embedder } from './embedder.js';
import { VectorStore } from './vectorStore.js';
import { Retriever } from './retriever.js';
import { Generator, GenerationResult } from './generator.js';
import { logger } from '../config/logger.js';
import { modelConfig } from '../config/modelConfig.js';

export interface RAGPipelineConfig {
  docsPath?: string;
  forceReindex?: boolean;
}

export class RAGPipeline {
  private loader: DocumentLoader;
  private embedder: Embedder;
  private vectorStore: VectorStore;
  private retriever: Retriever;
  private generator: Generator;
  private isInitialized = false;

  constructor(config: RAGPipelineConfig = {}) {
    this.loader = new DocumentLoader(config.docsPath);
    this.embedder = new Embedder();
    this.vectorStore = new VectorStore(this.embedder);
    this.retriever = new Retriever(this.embedder, this.vectorStore);
    this.generator = new Generator();
  }

  async initialize(forceReindex: boolean = false): Promise<void> {
    if (this.isInitialized && !forceReindex) {
      return;
    }

    try {
      logger.info('Initializing RAG pipeline with LangChain');
      const startTime = Date.now();

      // Initialize all components
      await Promise.all([
        this.embedder.initialize(),
        this.vectorStore.initialize(),
        this.generator.initialize(),
      ]);

      // Check if we need to index documents
      const documentCount = await this.vectorStore.getDocumentCount();
      const needsIndexing = forceReindex || documentCount === 0;

      if (needsIndexing) {
        logger.info('Indexing documents...');
        await this.indexDocuments();
      } else {
        logger.info(`Using existing index with ${documentCount} documents`);
      }

      this.isInitialized = true;
      const initTime = Date.now() - startTime;
      logger.info(`RAG pipeline initialized in ${initTime}ms`);
    } catch (error) {
      logger.error('Failed to initialize RAG pipeline:', error);
      throw new Error(`Failed to initialize RAG pipeline: ${error}`);
    }
  }

  async retrieve(
    query: string,
    topK?: number
  ): Promise<
    Array<{
      content: string;
      metadata: Record<string, any>;
      score: number;
    }>
  > {
    if (!this.isInitialized) {
      throw new Error('RAG pipeline not initialized');
    }

    try {
      const results = await this.retriever.retrieve(query, topK);
      logger.info(`Retrieved ${results.length} documents for query`);
      return results;
    } catch (error) {
      logger.error('Failed to retrieve documents:', error);
      throw new Error(`Failed to retrieve documents: ${error}`);
    }
  }

  async generate(query: string, topK?: number): Promise<GenerationResult> {
    if (!this.isInitialized) {
      throw new Error('RAG pipeline not initialized');
    }

    try {
      logger.info(`Processing RAG query: "${query.substring(0, 100)}..."`);
      const startTime = Date.now();

      const context = await this.retriever.retrieve(query, topK);

      if (context.length === 0) {
        logger.warn('No relevant context found for query');
      }

      // Generate answer
      const result = await this.generator.generate(query, context);

      const totalTime = Date.now() - startTime;
      logger.info(`RAG pipeline completed in ${totalTime}ms`);

      return result;
    } catch (error) {
      logger.error('Failed to generate answer:', error);
      throw new Error(`Failed to generate answer: ${error}`);
    }
  }

  async generateStream(
    query: string,
    topK?: number
  ): Promise<AsyncGenerator<string, void, unknown>> {
    if (!this.isInitialized) {
      throw new Error('RAG pipeline not initialized');
    }

    const context = await this.retriever.retrieve(query, topK);
    return this.generator.generateStream(query, context);
  }

  async retrieveByComponent(
    componentName: string,
    topK?: number
  ): Promise<
    Array<{
      content: string;
      metadata: Record<string, any>;
      score: number;
    }>
  > {
    if (!this.isInitialized) {
      throw new Error('RAG pipeline not initialized');
    }

    try {
      const results = await this.retriever.retrieveByComponent(
        componentName,
        topK
      );

      logger.info(
        `Retrieved ${results.length} documents for component: ${componentName}`
      );
      return results;
    } catch (error) {
      logger.error(
        `Failed to retrieve documents for component ${componentName}:`,
        error
      );
      throw new Error(`Failed to retrieve documents for component: ${error}`);
    }
  }

  async getAvailableComponents(): Promise<string[]> {
    if (!this.isInitialized) {
      throw new Error('RAG pipeline not initialized');
    }

    return this.retriever.getAvailableComponents();
  }

  async reindex(): Promise<void> {
    logger.info('Reindexing documents...');
    await this.indexDocuments();
  }

  async getStats(): Promise<{
    documentCount: number;
    isInitialized: boolean;
    components: string[];
    config: typeof modelConfig;
  }> {
    const documentCount = this.isInitialized
      ? await this.vectorStore.getDocumentCount()
      : 0;
    const components = this.isInitialized
      ? await this.getAvailableComponents()
      : [];

    return {
      documentCount,
      isInitialized: this.isInitialized,
      components,
      config: modelConfig,
    };
  }

  private async indexDocuments(): Promise<void> {
    try {
      logger.info('Starting document indexing process');
      const indexStartTime = Date.now();

      // Load and chunk documents
      const documents = await this.loader.loadAndChunkDocuments();

      if (documents.length === 0) {
        throw new Error('No documents found to index');
      }

      logger.info(`Loaded ${documents.length} document chunks`);

      // Generate embeddings
      const texts = documents.map((doc) => doc.pageContent);
      const embeddings = await this.embedder.embedBatch(texts);

      // Clear existing documents if any
      const existingCount = await this.vectorStore.getDocumentCount();
      if (existingCount > 0) {
        logger.info(`Clearing ${existingCount} existing documents`);
        await this.vectorStore.deleteAll();
      }

      // Add documents to vector store
      await this.vectorStore.addDocumentChunks(documents, embeddings);

      const indexTime = Date.now() - indexStartTime;
      logger.info(`Document indexing completed in ${indexTime}ms`);
    } catch (error) {
      logger.error('Failed to index documents:', error);
      throw new Error(`Failed to index documents: ${error}`);
    }
  }

  isReady(): boolean {
    const ready = (
      this.isInitialized &&
      this.embedder.isReady() &&
      this.vectorStore.isReady() &&
      this.generator.isReady()
    );
    
    // Debug logging when not ready
    if (!ready) {
      logger.info('RAG Pipeline not ready:', {
        pipelineInitialized: this.isInitialized,
        embedderReady: this.embedder.isReady(),
        vectorStoreReady: this.vectorStore.isReady(),
        generatorReady: this.generator.isReady()
      });
    }
    
    return ready;
  }

  async close(): Promise<void> {
    if (this.vectorStore) {
      await this.vectorStore.close();
    }
    this.isInitialized = false;
    logger.info('RAG pipeline closed');
  }
}
