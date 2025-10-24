import { connect, Connection, Table } from '@lancedb/lancedb';
import { Document } from '@langchain/core/documents';
import { Embeddings } from '@langchain/core/embeddings';
import { modelConfig } from '../config/modelConfig.js';
import { logger } from '../config/logger.js';
import { DocumentChunk } from './loader.js';
import fs from 'fs/promises';
import path from 'path';

export interface VectorDocument extends Record<string, unknown> {
  id: string;
  content: string;
  source: string;
  title: string;
  component: string;
  chunkIndex: number;
  totalChunks: number;
  vector: number[];
}

export interface SearchResult {
  document: VectorDocument;
  score: number;
}

export class VectorStore {
  private connection: Connection | null = null;
  private table: Table | null = null;
  private isInitialized = false;
  private readonly tableName = 'documents';
  public embeddings: Embeddings;

  constructor(embeddings: Embeddings) {
    this.embeddings = embeddings;
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      logger.info(`Initializing LanceDB at ${modelConfig.lanceDbPath} (resolved path)`);

      // Ensure directory exists
      await this.ensureDirectory(modelConfig.lanceDbPath);

      // Connect to LanceDB
      this.connection = await connect(modelConfig.lanceDbPath);

      // Check if table exists
      const tableNames = await this.connection.tableNames();

      if (tableNames.includes(this.tableName)) {
        logger.info(`Loading existing table: ${this.tableName}`);
        this.table = await this.connection.openTable(this.tableName);
        logger.info(`Table loaded successfully: ${this.table ? 'Yes' : 'No'}`);
      } else {
        logger.info(
          `Table ${this.tableName} does not exist. It will be created when documents are added.`
        );
      }

      this.isInitialized = true;
      logger.info('LanceDB initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize LanceDB:', error);
      throw new Error(`Failed to initialize LanceDB: ${error}`);
    }
  }

  async addDocumentChunks(
    documents: DocumentChunk[],
    embeddings: number[][]
  ): Promise<void> {
    if (!this.isInitialized || !this.connection) {
      await this.initialize();
    }

    if (documents.length !== embeddings.length) {
      throw new Error('Number of documents must match number of embeddings');
    }

    try {
      logger.info(`Adding ${documents.length} documents to vector store`);
      const startTime = Date.now();

      // Prepare vector documents with consistent schema to avoid Arrow IPC issues
      const vectorDocs: VectorDocument[] = documents.map((doc, index) => ({
        id: this.generateDocumentId(doc),
        content: String(doc.pageContent || ''),
        source: String(doc.metadata.source || ''),
        title: String(doc.metadata.title || ''),
        component: String(doc.metadata.component || ''),
        chunkIndex: Number(doc.chunkIndex || 0),
        totalChunks: Number(doc.totalChunks || 1),
        vector: embeddings[index],
      }));

      // Create or append to table
      if (!this.table) {
        logger.info(`Creating new table: ${this.tableName}`);
        this.table = await this.connection!.createTable(
          this.tableName,
          vectorDocs
        );
      } else {
        logger.info(`Adding documents to existing table: ${this.tableName}`);
        await this.table.add(vectorDocs);
      }

      const addTime = Date.now() - startTime;
      logger.info(
        `Added ${documents.length} documents to vector store in ${addTime}ms`
      );
    } catch (error) {
      logger.error('Failed to add documents to vector store:', error);
      throw new Error(`Failed to add documents to vector store: ${error}`);
    }
  }

  async search(
    queryEmbedding: number[],
    limit: number = modelConfig.topKResults
  ): Promise<SearchResult[]> {
    if (!this.isInitialized || !this.table) {
      throw new Error('Vector store not initialized or no documents available');
    }

    try {
      const startTime = Date.now();

      // Perform vector similarity search using the correct LanceDB API
      const results = await this.table
        .vectorSearch(queryEmbedding)
        .limit(limit)
        .toArray();

      const searchTime = Date.now() - startTime;
      logger.debug(
        `Vector search completed in ${searchTime}ms, found ${results.length} results`
      );

      // Convert results to SearchResult format
      const searchResults: SearchResult[] = results.map((result: any) => ({
        document: {
          id: result.id,
          content: result.content,
          source: result.source,
          title: result.title,
          component: result.component,
          chunkIndex: result.chunkIndex,
          totalChunks: result.totalChunks,
          vector: result.vector,
        },
        score: result._distance ? 1 - result._distance : 0, // Convert distance to similarity score
      }));

      // Sort by score (highest first)
      searchResults.sort((a, b) => b.score - a.score);

      logger.debug(`Returning ${searchResults.length} search results`);
      return searchResults;
    } catch (error) {
      logger.error('Failed to search vector store:', error);
      throw new Error(`Failed to search vector store: ${error}`);
    }
  }

  async getDocumentCount(): Promise<number> {
    if (!this.isInitialized || !this.table) {
      return 0;
    }

    try {
      const count = await this.table.countRows();
      return count;
    } catch (error) {
      logger.error('Failed to get document count:', error);
      return 0;
    }
  }

  async deleteAll(): Promise<void> {
    if (!this.isInitialized || !this.connection) {
      return;
    }

    try {
      logger.info(`Deleting all documents from table: ${this.tableName}`);

      if (this.table) {
        await this.connection.dropTable(this.tableName);
        this.table = null;
        logger.info('Table deleted successfully');
      }
    } catch (error) {
      logger.error('Failed to delete documents:', error);
      throw new Error(`Failed to delete documents: ${error}`);
    }
  }

  async close(): Promise<void> {
    if (this.connection) {
      // LanceDB connections are automatically managed
      this.connection = null;
      this.table = null;
      this.isInitialized = false;
      logger.info('Vector store connection closed');
    }
  }

  isReady(): boolean {
    const ready = this.isInitialized && this.table !== null;
    if (!ready) {
      logger.info('VectorStore not ready:', {
        isInitialized: this.isInitialized,
        hasTable: this.table !== null,
        tableType: typeof this.table
      });
    }
    return ready;
  }


  private generateDocumentId(doc: DocumentChunk): string {
    const source = doc.metadata.source || 'unknown';
    const filename = path.basename(source, '.md');
    return `${filename}_chunk_${doc.chunkIndex}`;
  }

  private async ensureDirectory(dirPath: string): Promise<void> {
    try {
      await fs.access(dirPath);
    } catch {
      // Directory doesn't exist, create it
      await fs.mkdir(dirPath, { recursive: true });
      logger.info(`Created directory: ${dirPath}`);
    }
  }
}
