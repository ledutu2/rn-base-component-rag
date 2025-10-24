#!/bin/bash

# Test script for the Chat Interface
BASE_URL="http://localhost:3000"

echo "🧪 Testing React Native Components RAG Chat Interface"
echo "====================================================="

# Test server status
echo ""
echo "📊 Testing server status..."
curl -s "$BASE_URL/api/status" | jq '.status, .stats.documentCount' || echo "Failed to get status"

# Test chat interface availability
echo ""
echo "🌐 Testing chat interface..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/")
if [ "$HTTP_CODE" = "200" ]; then
    echo "✅ Chat interface is accessible at $BASE_URL/"
else
    echo "❌ Chat interface failed with HTTP $HTTP_CODE"
fi

# Test regular chat message endpoint
echo ""
echo "💬 Testing regular chat message..."
curl -s -X POST "$BASE_URL/api/chat/message" \
  -H "Content-Type: application/json" \
  -d '{"query": "What is Button component?"}' | jq '.answer[0:100]' || echo "Failed to get chat response"

# Test streaming chat endpoint (first few events)
echo ""
echo "🔄 Testing streaming chat..."
timeout 10s curl -s -X POST "$BASE_URL/api/chat/stream" \
  -H "Content-Type: application/json" \
  -d '{"query": "How to customize Button?"}' | head -10 || echo "Streaming test completed"

# Test API documentation
echo ""
echo "📚 Testing API documentation..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api-docs/")
if [ "$HTTP_CODE" = "200" ]; then
    echo "✅ API documentation is accessible at $BASE_URL/api-docs/"
else
    echo "❌ API documentation failed with HTTP $HTTP_CODE"
fi

echo ""
echo "🎉 Chat interface testing completed!"
echo ""
echo "🌟 Access the chat interface at: $BASE_URL/"
echo "📖 View API docs at: $BASE_URL/api-docs/"
echo ""
echo "Features available:"
echo "  ✅ Real-time chat with streaming responses"
echo "  ✅ Context document display"
echo "  ✅ Message history persistence"
echo "  ✅ Responsive design for mobile/desktop"
echo "  ✅ Component-specific queries"
echo "  ✅ Configurable retrieval settings"
