#!/bin/bash

# Test script for the RAG API
BASE_URL="http://localhost:3000"

echo "🧪 Testing React Native Components RAG API"
echo "=========================================="

# Wait for server to be ready
echo "⏳ Waiting for server to be ready..."
for i in {1..30}; do
    if curl -s "$BASE_URL/api/status" > /dev/null 2>&1; then
        echo "✅ Server is ready!"
        break
    fi
    echo "   Attempt $i/30 - Server not ready yet..."
    sleep 5
done

# Test health check
echo ""
echo "🔍 Testing health check..."
curl -s "$BASE_URL/" | jq '.' || echo "Failed to get health check"

# Test status endpoint
echo ""
echo "📊 Testing status endpoint..."
curl -s "$BASE_URL/api/status" | jq '.' || echo "Failed to get status"

# Test retrieve endpoint
echo ""
echo "🔍 Testing retrieve endpoint..."
curl -s -X POST "$BASE_URL/api/retrieve" \
  -H "Content-Type: application/json" \
  -d '{"query": "How to use Button component?"}' | jq '.' || echo "Failed to retrieve"

# Test component-specific retrieval
echo ""
echo "🔍 Testing component retrieval..."
curl -s "$BASE_URL/api/retrieve/component/Button" | jq '.' || echo "Failed to retrieve component"

# Test generate endpoint (only if Ollama is available)
echo ""
echo "🤖 Testing generate endpoint..."
curl -s -X POST "$BASE_URL/api/generate" \
  -H "Content-Type: application/json" \
  -d '{"query": "How do I customize Button styling?"}' | jq '.' || echo "Failed to generate (Ollama might not be available)"

# Test components list
echo ""
echo "📋 Testing components list..."
curl -s "$BASE_URL/api/status/components" | jq '.' || echo "Failed to get components"

echo ""
echo "🎉 API testing completed!"
echo "📚 Visit http://localhost:3000/api-docs for interactive documentation"
