import { pipeline, FeatureExtractionPipeline } from '@xenova/transformers';
import { Embeddings } from '@langchain/core/embeddings';
import { modelConfig } from '../config/modelConfig.js';
import { logger } from '../config/logger.js';

export class Embedder extends Embeddings {
  private pipeline: FeatureExtractionPipeline | null = null;
  private isInitialized = false;

  constructor() {
    super({});
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      logger.info(
        `Initializing embedding model: ${modelConfig.embeddingModel}`
      );
      const startTime = Date.now();

      // Add timeout to prevent hanging
      const initPromise = pipeline(
        'feature-extraction',
        modelConfig.embeddingModel,
        {
          quantized: false,
        }
      );

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error('Embedding model initialization timed out after 5 minutes'));
        }, 5 * 60 * 1000); // 5 minutes timeout
      });

      this.pipeline = await Promise.race([initPromise, timeoutPromise]);

      const initTime = Date.now() - startTime;
      logger.info(`Embedding model initialized in ${initTime}ms`);
      this.isInitialized = true;
    } catch (error) {
      logger.error('Failed to initialize embedding model:', error);
      throw new Error(`Failed to initialize embedding model: ${error}`);
    }
  }

  async embed(text: string): Promise<number[]> {
    if (!this.isInitialized || !this.pipeline) {
      await this.initialize();
    }

    try {
      const startTime = Date.now();

      // Clean and preprocess text
      const cleanText = this.preprocessText(text);

      // Generate embeddings
      const output = await this.pipeline!(cleanText, {
        pooling: 'mean',
        normalize: true,
      });

      const embedTime = Date.now() - startTime;
      logger.debug(
        `Generated embedding for text (${cleanText.length} chars) in ${embedTime}ms`
      );

      // Convert tensor to array
      const embedding = Array.from(output.data as Float32Array);

      if (embedding.length !== modelConfig.vectorDimension) {
        logger.warn(
          `Expected embedding dimension ${modelConfig.vectorDimension}, got ${embedding.length}`
        );
      }

      return embedding;
    } catch (error) {
      logger.error('Failed to generate embedding:', error);
      throw new Error(`Failed to generate embedding: ${error}`);
    }
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (!this.isInitialized || !this.pipeline) {
      await this.initialize();
    }

    try {
      const startTime = Date.now();
      logger.info(`Generating embeddings for ${texts.length} texts`);

      const embeddings: number[][] = [];

      // Process in batches to avoid memory issues
      const batchSize = 10;
      for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize);
        const batchEmbeddings = await Promise.all(
          batch.map((text) => this.embed(text))
        );
        embeddings.push(...batchEmbeddings);

        logger.debug(
          `Processed batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(
            texts.length / batchSize
          )}`
        );
      }

      const totalTime = Date.now() - startTime;
      logger.info(
        `Generated ${embeddings.length} embeddings in ${totalTime}ms (avg: ${
          totalTime / embeddings.length
        }ms per embedding)`
      );

      return embeddings;
    } catch (error) {
      logger.error('Failed to generate batch embeddings:', error);
      throw new Error(`Failed to generate batch embeddings: ${error}`);
    }
  }

  // LangChain Embeddings interface methods
  async embedDocuments(texts: string[]): Promise<number[][]> {
    return this.embedBatch(texts);
  }

  async embedQuery(text: string): Promise<number[]> {
    return this.embed(text);
  }

  private preprocessText(text: string): string {
    // Remove excessive whitespace and normalize
    return text
      .replace(/\s+/g, ' ')
      .replace(/\n+/g, ' ')
      .trim()
      .substring(0, 512); // Limit to 512 characters to avoid token limits
  }

  getDimension(): number {
    return modelConfig.vectorDimension;
  }

  isReady(): boolean {
    return this.isInitialized && this.pipeline !== null;
  }
}
