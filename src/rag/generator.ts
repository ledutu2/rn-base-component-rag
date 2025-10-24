import { Ollama } from 'ollama';
import { ChatOllama } from '@langchain/community/chat_models/ollama';
import { PromptTemplate } from '@langchain/core/prompts';
import { RunnableSequence } from '@langchain/core/runnables';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { Document } from '@langchain/core/documents';
import { modelConfig } from '../config/modelConfig.js';
import { logger } from '../config/logger.js';
import { RetrievalResult } from './retriever.js';

export interface GenerationResult {
  answer: string;
  contextUsed: RetrievalResult[];
  metadata: {
    model: string;
    generationTime: number;
    contextLength: number;
    tokensGenerated?: number;
  };
}

export class Generator {
  private ollama: Ollama;
  private chatModel: ChatOllama;
  private ragChain: RunnableSequence;
  private isInitialized = false;

  constructor() {
    this.ollama = new Ollama({
      host: modelConfig.ollamaBaseUrl,
    });
    
    this.chatModel = new ChatOllama({
      baseUrl: modelConfig.ollamaBaseUrl,
      model: modelConfig.model,
      temperature: 0.1,
    });

    // Create RAG prompt template
    const ragPrompt = PromptTemplate.fromTemplate(`
You are a helpful assistant that answers questions about React Native components based on the provided context.

Context:
{context}

Question: {question}

Please provide a comprehensive answer based on the context above. If the context doesn't contain enough information to answer the question, say so clearly.

Answer:`);

    // Create the RAG chain
    this.ragChain = RunnableSequence.from([
      ragPrompt,
      this.chatModel,
      new StringOutputParser(),
    ]);
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      logger.info(`Initializing generator with model: ${modelConfig.model}`);
      
      // Check if Ollama is running and model is available
      await this.checkModelAvailability();
      
      this.isInitialized = true;
      logger.info('Generator initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize generator:', error);
      throw new Error(`Failed to initialize generator: ${error}`);
    }
  }

  async generate(query: string, context: RetrievalResult[]): Promise<GenerationResult> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    try {
      const startTime = Date.now();
      logger.info(`Generating answer for query: "${query.substring(0, 100)}..."`);

      // Prepare context
      const contextText = this.prepareContext(context);
      logger.debug(`Context length: ${contextText.length} characters`);

      // Generate response using LangChain RAG chain
      const answer = await this.ragChain.invoke({
        context: contextText,
        question: query,
      });

      const generationTime = Date.now() - startTime;
      
      const result: GenerationResult = {
        answer: answer.trim(),
        contextUsed: context,
        metadata: {
          model: modelConfig.model,
          generationTime,
          contextLength: contextText.length,
        },
      };

      logger.info(`Generated answer in ${generationTime}ms`);
      return result;
    } catch (error) {
      logger.error('Failed to generate answer:', error);
      throw new Error(`Failed to generate answer: ${error}`);
    }
  }

  async generateStream(query: string, context: RetrievalResult[]): Promise<AsyncGenerator<string, void, unknown>> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const contextText = this.prepareContext(context);

    // Use LangChain streaming
    const stream = await this.ragChain.stream({
      context: contextText,
      question: query,
    });

    async function* streamGenerator() {
      for await (const chunk of stream) {
        if (chunk) {
          yield chunk;
        }
      }
    }

    return streamGenerator();
  }

  private async checkModelAvailability(): Promise<void> {
    try {
      // Add timeout for model operations
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error('Model availability check timed out after 2 minutes'));
        }, 2 * 60 * 1000); // 2 minutes timeout
      });

      // List available models with timeout
      const modelsPromise = this.ollama.list();
      const models = await Promise.race([modelsPromise, timeoutPromise]);
      const availableModels = models.models.map(m => m.name);
      
      logger.debug(`Available models: ${availableModels.join(', ')}`);
      
      // Check if our model is available
      const modelExists = availableModels.some(name => 
        name.includes(modelConfig.model) || name === modelConfig.model
      );
      
      if (!modelExists) {
        logger.warn(`Model ${modelConfig.model} not found. Available models: ${availableModels.join(', ')}`);
        logger.info(`Attempting to pull model: ${modelConfig.model}`);
        
        // Try to pull the model with timeout
        const pullPromise = this.ollama.pull({ model: modelConfig.model });
        await Promise.race([pullPromise, timeoutPromise]);
        logger.info(`Successfully pulled model: ${modelConfig.model}`);
      }
    } catch (error) {
      logger.error('Failed to check model availability:', error);
      throw new Error(`Ollama service not available or model ${modelConfig.model} cannot be loaded: ${error}`);
    }
  }

  private prepareContext(context: RetrievalResult[]): string {
    if (context.length === 0) {
      return 'No relevant context found.';
    }

    return context
      .map((result, index) => {
        const source = result.metadata.source || 'Unknown';
        const title = result.metadata.title || 'Untitled';
        return `[Context ${index + 1}] From ${title} (${source}):\n${result.content}`;
      })
      .join('\n\n');
  }

  private buildPrompt(query: string, context: string): string {
    return `You are a helpful assistant specialized in React Native component documentation. Your task is to answer questions about React Native components based on the provided context.

Context Information:
${context}

User Question: ${query}

Instructions:
1. Answer the question based ONLY on the provided context
2. If the context doesn't contain enough information to answer the question, say so clearly
3. Provide specific examples and code snippets when available in the context
4. Be concise but comprehensive in your response
5. If referring to specific components, mention their names clearly
6. Format code examples properly using markdown code blocks

Answer:`;
  }

  isReady(): boolean {
    return this.isInitialized;
  }
}
