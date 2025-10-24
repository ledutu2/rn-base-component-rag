import fs from 'fs/promises';
import path from 'path';
import { Document } from '@langchain/core/documents';
import { RecursiveCharacterTextSplitter } from 'langchain/text_splitter';
import { logger } from '../config/logger.js';
import { modelConfig } from '../config/modelConfig.js';

export interface DocumentChunk extends Document {
  chunkIndex: number;
  totalChunks: number;
}

export class DocumentLoader {
  private docsPath: string;
  private textSplitter: RecursiveCharacterTextSplitter;

  constructor(docsPath?: string) {
    // Use absolute path to ensure it works regardless of working directory
    const PROJECT_ROOT = process.env.PROJECT_ROOT || '/Users/tungle/saigontechnology/rn-base-component-rag';
    this.docsPath = docsPath || path.join(PROJECT_ROOT, 'docs');
    this.textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: modelConfig.chunkSize,
      chunkOverlap: modelConfig.chunkOverlap,
      separators: ['\n\n', '\n', '. ', ' ', ''],
    });
  }

  async loadDocuments(): Promise<Document[]> {
    try {
      logger.info(`Loading documents from ${this.docsPath} (resolved path)`);
      const startTime = Date.now();

      const files = await this.getMarkdownFiles();
      const documents: Document[] = [];

      for (const file of files) {
        try {
          const document = await this.loadDocument(file);
          if (document) {
            documents.push(document);
          }
        } catch (error) {
          logger.warn(`Failed to load document ${file}:`, error);
        }
      }

      const loadTime = Date.now() - startTime;
      logger.info(`Loaded ${documents.length} documents in ${loadTime}ms`);

      return documents;
    } catch (error) {
      logger.error('Failed to load documents:', error);
      throw new Error(`Failed to load documents: ${error}`);
    }
  }

  async loadAndChunkDocuments(): Promise<DocumentChunk[]> {
    const documents = await this.loadDocuments();
    const chunks: DocumentChunk[] = [];

    logger.info(`Chunking ${documents.length} documents using LangChain text splitter`);

    for (const doc of documents) {
      const docChunks = await this.chunkDocument(doc);
      chunks.push(...docChunks);
    }

    logger.info(
      `Created ${chunks.length} chunks from ${documents.length} documents`
    );
    return chunks;
  }

  private async getMarkdownFiles(): Promise<string[]> {
    try {
      const entries = await fs.readdir(this.docsPath, { withFileTypes: true });
      const markdownFiles = entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
        .map((entry) => path.join(this.docsPath, entry.name));

      logger.debug(`Found ${markdownFiles.length} markdown files`);
      return markdownFiles;
    } catch (error) {
      logger.error(`Failed to read directory ${this.docsPath}:`, error);
      throw error;
    }
  }

  private async loadDocument(filePath: string): Promise<Document | null> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const fileName = path.basename(filePath, '.md');

      // Extract title from first heading or use filename
      const title = this.extractTitle(content) || fileName;

      // Clean content
      const cleanContent = this.cleanContent(content);

      if (cleanContent.trim().length === 0) {
        logger.warn(`Document ${filePath} has no content after cleaning`);
        return null;
      }

      return new Document({
        pageContent: cleanContent,
        metadata: {
          source: filePath,
          title,
          component: fileName,
          section: this.extractSection(content),
        },
      });
    } catch (error) {
      logger.error(`Failed to load document ${filePath}:`, error);
      return null;
    }
  }

  private async chunkDocument(document: Document): Promise<DocumentChunk[]> {
    const splitDocs = await this.textSplitter.splitDocuments([document]);
    
    const chunks: DocumentChunk[] = splitDocs.map((doc, index) => ({
      ...doc,
      chunkIndex: index,
      totalChunks: splitDocs.length,
      metadata: {
        ...doc.metadata,
        section: `${doc.metadata.section || 'content'} (chunk ${index + 1})`,
      },
    }));

    return chunks;
  }

  private extractTitle(content: string): string | null {
    // Look for first heading
    const headingMatch = content.match(/^#\s+(.+)$/m);
    if (headingMatch) {
      return headingMatch[1].trim();
    }

    // Look for title in frontmatter
    const frontmatterMatch = content.match(
      /^---\s*\n.*?title:\s*(.+?)\n.*?---/s
    );
    if (frontmatterMatch) {
      return frontmatterMatch[1].trim().replace(/['"]/g, '');
    }

    return null;
  }

  private extractSection(content: string): string | null {
    // Extract the first section heading after the title
    const sections = content.match(/^##\s+(.+)$/m);
    return sections ? sections[1].trim() : null;
  }

  private cleanContent(content: string): string {
    return (
      content
        // Remove frontmatter
        .replace(/^---\s*\n.*?---\s*\n/s, '')
        // Normalize whitespace
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        // Remove excessive spaces
        .replace(/[ \t]+/g, ' ')
        .trim()
    );
  }

}
