import { Document } from '@langchain/core/documents';
import { Embedder } from './embedder.js';
import { VectorStore, SearchResult } from './vectorStore.js';
import { modelConfig } from '../config/modelConfig.js';
import { logger } from '../config/logger.js';

export interface RetrievalResult {
  content: string;
  metadata: Record<string, any>;
  score: number;
}

export class Retriever {
  private embedder: Embedder;
  private vectorStore: VectorStore;

  constructor(embedder: Embedder, vectorStore: VectorStore) {
    this.embedder = embedder;
    this.vectorStore = vectorStore;
  }

  async initialize(): Promise<void> {
    logger.info('Initializing retriever components');
    
    await Promise.all([
      this.embedder.initialize(),
      this.vectorStore.initialize(),
    ]);
    
    logger.info('Retriever initialized successfully');
  }

  async retrieve(query: string, topK: number = modelConfig.topKResults): Promise<RetrievalResult[]> {
    if (!this.vectorStore.isReady()) {
      throw new Error('Vector store not initialized or no documents available');
    }

    try {
      const startTime = Date.now();
      logger.info(`Retrieving documents for query: "${query.substring(0, 100)}..."`);

      // Generate query embedding
      const queryEmbedding = await this.embedder.embed(query);
      
      // Search vector store
      const searchResults = await this.vectorStore.search(queryEmbedding, topK);
      
      // Convert to retrieval results
      const results: RetrievalResult[] = searchResults.map((result) => ({
        content: result.document.content,
        metadata: {
          source: result.document.source,
          title: result.document.title,
          component: result.document.component,
          chunkIndex: result.document.chunkIndex,
          totalChunks: result.document.totalChunks,
        },
        score: result.score,
      }));

      // Apply post-processing filters
      const filteredResults = this.postProcessResults(results, query);

      const retrievalTime = Date.now() - startTime;
      logger.info(`Retrieved ${filteredResults.length} documents in ${retrievalTime}ms`);
      
      // Log retrieval details
      if (filteredResults.length > 0) {
        logger.debug('Top retrieval results:', {
          topScore: filteredResults[0]?.score,
          sources: filteredResults.map(r => r.metadata.source).slice(0, 3),
        });
      }

      return filteredResults;
    } catch (error) {
      logger.error('Failed to retrieve documents:', error);
      throw new Error(`Failed to retrieve documents: ${error}`);
    }
  }

  async retrieveByComponent(componentName: string, topK: number = modelConfig.topKResults): Promise<RetrievalResult[]> {
    // First try exact component match
    const componentQuery = `${componentName} component`;
    const results = await this.retrieve(componentQuery, topK * 2); // Get more results to filter
    
    // Filter results to prioritize exact component matches
    const componentResults = results.filter(result => 
      result.metadata.component?.toLowerCase().includes(componentName.toLowerCase()) ||
      result.metadata.title?.toLowerCase().includes(componentName.toLowerCase()) ||
      result.content.toLowerCase().includes(componentName.toLowerCase())
    );

    // Return top K results, preferring exact matches
    return componentResults.slice(0, topK);
  }

  async getAvailableComponents(): Promise<string[]> {
    if (!this.vectorStore.isReady()) {
      return [];
    }

    try {
      // This would require a more complex query to get unique components
      // For now, return a static list based on the docs structure
      return [
        'Accordion', 'Button', 'Card', 'Checkbox', 'CodeInput',
        'CountDown', 'Icon', 'Progress', 'RadioButton', 'Slider',
        'Text', 'TextInput', 'Typography'
      ];
    } catch (error) {
      logger.error('Failed to get available components:', error);
      return [];
    }
  }

  private postProcessResults(results: RetrievalResult[], query: string): RetrievalResult[] {
    // Remove duplicates based on content similarity
    const uniqueResults = this.removeDuplicates(results);
    
    // Apply relevance threshold
    const relevanceThreshold = 0.1; // Minimum similarity score
    const relevantResults = uniqueResults.filter(result => result.score >= relevanceThreshold);
    
    // Re-rank based on query relevance
    const rerankedResults = this.rerank(relevantResults, query);
    
    return rerankedResults;
  }

  private removeDuplicates(results: RetrievalResult[]): RetrievalResult[] {
    const seen = new Set<string>();
    const unique: RetrievalResult[] = [];
    
    for (const result of results) {
      // Create a hash of the content for deduplication
      const contentHash = this.hashContent(result.content);
      
      if (!seen.has(contentHash)) {
        seen.add(contentHash);
        unique.push(result);
      }
    }
    
    return unique;
  }

  private rerank(results: RetrievalResult[], query: string): RetrievalResult[] {
    const queryLower = query.toLowerCase();
    const queryTerms = queryLower.split(/\s+/).filter(term => term.length > 2);
    
    return results.map(result => {
      let bonusScore = 0;
      const contentLower = result.content.toLowerCase();
      const titleLower = result.metadata.title?.toLowerCase() || '';
      
      // Bonus for query terms in title
      queryTerms.forEach(term => {
        if (titleLower.includes(term)) {
          bonusScore += 0.1;
        }
        
        // Bonus for exact phrase matches
        if (contentLower.includes(queryLower)) {
          bonusScore += 0.05;
        }
      });
      
      return {
        ...result,
        score: Math.min(1.0, result.score + bonusScore),
      };
    }).sort((a, b) => b.score - a.score);
  }

  private hashContent(content: string): string {
    // Simple hash function for content deduplication
    let hash = 0;
    for (let i = 0; i < content.length; i++) {
      const char = content.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }

  isReady(): boolean {
    return this.embedder.isReady() && this.vectorStore.isReady();
  }
}
