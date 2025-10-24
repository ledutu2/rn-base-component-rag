Tất nhiên rồi, Tungle 👌
Dưới đây là phiên bản tiếng Anh của prompt, viết theo chuẩn Markdown, có thể copy dán trực tiếp vào Cursor, Claude, hoặc bất kỳ LLM IDE nào:

⸻


## 🧠 Role & Goal

You are a **senior AI engineer** with extensive experience building **Retrieval-Augmented Generation (RAG)** systems.  
Your task is to **design and implement a complete RAG system** using **TypeScript**, with modular architecture and dynamic model configuration.

The input data is the given “./docs”.  
The system should be able to index, embed, retrieve, and generate answers from this data.

---

## 🧩 Technical Requirements

- **Language:** TypeScript  
- **Framework:** ExpressJS  
- **RAG Framework:** LangChainJS  
- **Vector Database:** LanceDB using @lancedb/lancedb package
- **Embedding Model:** `@xenova/transformers` (e.g., `all-MiniLM-L6-v2`)  
- **Local Model:** Llama3 (via Ollama or similar local runtime)  
- **Swagger:** Include OpenAPI documentation for all endpoints  
- **API Endpoints:**
  - `POST /api/retrieve` → retrieve relevant document chunks
  - `POST /api/generate` → retrieve + generate final answer

---

## ⚙️ Architectural Guidelines

- Modular project structure:

src/
├── index.ts
├── api/
│   ├── retrieve.ts
│   ├── generate.ts
├── rag/
│   ├── pipeline.ts
│   ├── embedder.ts
│   ├── retriever.ts
│   ├── loader.ts
└── config/
├── modelConfig.ts
└── swagger.ts

- The system must allow **dynamic model switching** via environment variables or config file:
```ts
export const MODEL = process.env.MODEL || "llama3";
export const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || "Xenova/bge-base-en-v1.5";

	•	Include logs for embedding, retrieval, and generation timing.
	•	Clean and extensible code — easily replaceable models or databases.
	•	Ready to be adapted into an MCP provider in the future.

⸻

✅ Expected Output
	•	A fully functional TypeScript project runnable via:

npx tsx src/index.ts


	•	Working API endpoints:
	•	POST /api/retrieve

{ "query": "..." }

→ returns

{ "context": [...], "scores": [...] }


	•	POST /api/generate

{ "query": "..." }

→ returns

{ "answer": "...", "contextUsed": [...] }


	•	Integrated Swagger UI documenting all endpoints.
	•	.env config example for dynamic model and embedding model setup.

⸻

🎯 Objective

Deliver clean, production-grade TypeScript code for a modular RAG system with:
	•	Local model (Llama3)
	•	Local embedding (@xenova/transformers)
	•	LanceDB vector store
	•	Two REST APIs (retrieval + generation)
	•	Swagger documentation
	•	Dynamic configuration for both models

---
