class RAGChatApp {
  constructor() {
    this.apiBase = 'http://localhost:3000';
    this.currentEventSource = null;
    this.messageHistory = [];
    this.isGenerating = false;

    console.log('RAG Chat App initialized with API base:', this.apiBase);

    this.initializeElements();
    this.attachEventListeners();
    this.setupMarkdownRenderer();
    this.checkSystemStatus();
    this.loadChatHistory();
  }

  initializeElements() {
    // Main elements
    this.messagesContainer = document.getElementById('messagesContainer');
    this.messageInput = document.getElementById('messageInput');
    this.sendButton = document.getElementById('sendButton');
    this.charCount = document.getElementById('charCount');
    this.statusText = document.getElementById('statusText');
    this.connectionStatus = document.getElementById('connectionStatus');

    // Controls
    this.clearChatBtn = document.getElementById('clearChat');
    this.toggleContextBtn = document.getElementById('toggleContext');
    this.contextToggleText = document.getElementById('contextToggleText');
    this.streamModeCheckbox = document.getElementById('streamMode');
    this.topKSelect = document.getElementById('topKSelect');

    // Context sidebar
    this.contextSidebar = document.getElementById('contextSidebar');
    this.contextContent = document.getElementById('contextContent');
    this.closeContextBtn = document.getElementById('closeContext');

    // Loading overlay
    this.loadingOverlay = document.getElementById('loadingOverlay');
  }

  setupMarkdownRenderer() {
    // Configure marked with enhanced options
    marked.setOptions({
      highlight: function (code, lang) {
        // Default to TypeScript if no language is specified
        const language = lang || 'typescript';
        
        if (hljs.getLanguage(language)) {
          try {
            return hljs.highlight(code, { language: language }).value;
          } catch (err) {
            console.warn('Highlight.js error:', err);
          }
        }
        
        // Fallback: try TypeScript first, then auto-detect
        try {
          return hljs.highlight(code, { language: 'typescript' }).value;
        } catch (err) {
          return hljs.highlightAuto(code).value;
        }
      },
      breaks: true,
      gfm: true,
      sanitize: false, // We'll use DOMPurify instead
    });

    // Configure highlight.js with TypeScript prioritized
    hljs.configure({
      languages: [
        'typescript',
        'tsx',
        'javascript',
        'jsx',
        'json',
        'bash',
        'shell',
      ],
    });
  }

  attachEventListeners() {
    // Input handling
    this.messageInput.addEventListener('input', () => this.handleInputChange());
    this.messageInput.addEventListener('keydown', (e) => this.handleKeyDown(e));
    this.sendButton.addEventListener('click', () => this.sendMessage());

    // Controls
    this.clearChatBtn.addEventListener('click', () => this.clearChat());
    this.toggleContextBtn.addEventListener('click', () => this.toggleContext());
    this.closeContextBtn.addEventListener('click', () => this.hideContext());

    // Example questions
    document.addEventListener('click', (e) => {
      if (e.target.classList.contains('example-question')) {
        const question = e.target.dataset.question;
        this.messageInput.value = question;
        this.handleInputChange();
        this.sendMessage();
      }
    });

    // Auto-resize textarea
    this.messageInput.addEventListener('input', () => {
      this.messageInput.style.height = 'auto';
      this.messageInput.style.height =
        Math.min(this.messageInput.scrollHeight, 120) + 'px';
    });
  }

  handleInputChange() {
    const text = this.messageInput.value;
    const length = text.length;

    this.charCount.textContent = length;
    this.sendButton.disabled = length === 0 || this.isGenerating;

    // Color coding for character count
    if (length > 900) {
      this.charCount.style.color = '#ef4444';
    } else if (length > 700) {
      this.charCount.style.color = '#f59e0b';
    } else {
      this.charCount.style.color = '#9ca3af';
    }
  }

  handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!this.sendButton.disabled) {
        this.sendMessage();
      }
    }
  }

  async checkSystemStatus() {
    try {
      const response = await fetch(`${this.apiBase}/api/status`);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      if (data.status === 'ready') {
        this.updateConnectionStatus(true);
        this.updateStatus(
          `Ready • ${data.stats.documentCount} documents indexed`
        );
      } else {
        this.updateConnectionStatus(false);
        this.updateStatus('System initializing...');
        // Retry in 5 seconds
        setTimeout(() => this.checkSystemStatus(), 5000);
      }
    } catch (error) {
      console.error('Status check failed:', error);
      this.updateConnectionStatus(false);
      this.updateStatus(`Connection failed: ${error.message}`);
      // Retry in 10 seconds
      setTimeout(() => this.checkSystemStatus(), 10000);
    }
  }

  updateConnectionStatus(connected) {
    const dot = this.connectionStatus.querySelector('span');
    if (connected) {
      this.connectionStatus.className = 'flex items-center text-green-600';
      dot.className = 'w-2 h-2 bg-green-500 rounded-full mr-2';
      this.connectionStatus.innerHTML =
        '<span class="w-2 h-2 bg-green-500 rounded-full mr-2"></span>Connected';
    } else {
      this.connectionStatus.className = 'flex items-center text-red-600';
      this.connectionStatus.innerHTML =
        '<span class="w-2 h-2 bg-red-500 rounded-full mr-2"></span>Disconnected';
    }
  }

  updateStatus(text) {
    this.statusText.textContent = text;
  }

  async sendMessage() {
    const message = this.messageInput.value.trim();
    if (!message || this.isGenerating) return;

    // Add user message
    this.addMessage('user', message);
    this.messageInput.value = '';
    this.handleInputChange();

    // Save to history
    this.messageHistory.push({
      role: 'user',
      content: message,
      timestamp: Date.now(),
    });
    this.saveChatHistory();

    const useStreaming = this.streamModeCheckbox.checked;
    const topK = parseInt(this.topKSelect.value);

    if (useStreaming) {
      await this.sendStreamingMessage(message, topK);
    } else {
      await this.sendRegularMessage(message, topK);
    }
  }

  async sendStreamingMessage(message, topK) {
    this.isGenerating = true;
    this.sendButton.disabled = true;

    // Add typing indicator
    const typingId = this.addTypingIndicator();

    try {
      // Close any existing EventSource
      if (this.currentEventSource) {
        this.currentEventSource.close();
      }

      // Create new EventSource for streaming
      const response = await fetch(`${this.apiBase}/api/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: message, topK }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let assistantMessageId = null;
      let fullAnswer = '';
      let contextData = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            const eventType = line.substring(7);
            continue;
          }

          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.substring(6));

              if (data.context) {
                // Handle context event
                contextData = data;
                this.displayContext(data.context);
              } else if (data.chunk) {
                // Handle chunk event
                if (!assistantMessageId) {
                  // Remove typing indicator and add assistant message
                  this.removeMessage(typingId);
                  assistantMessageId = this.addMessage('assistant', '');
                }

                fullAnswer = data.fullAnswer || fullAnswer + data.chunk;
                this.updateMessage(assistantMessageId, fullAnswer);
              } else if (data.message === 'Generation completed') {
                // Handle completion
                if (assistantMessageId && fullAnswer) {
                  this.messageHistory.push({
                    role: 'assistant',
                    content: fullAnswer,
                    timestamp: Date.now(),
                    context: contextData,
                  });
                  this.saveChatHistory();
                }
                this.updateStatus(
                  `Ready • Generated ${fullAnswer.length} characters`
                );
              } else if (data.error) {
                // Handle error
                throw new Error(data.details || data.error);
              }
            } catch (parseError) {
              console.warn('Failed to parse SSE data:', parseError);
            }
          }
        }
      }
    } catch (error) {
      console.error('Streaming error:', error);
      this.removeMessage(typingId);
      this.addMessage('assistant', `❌ Error: ${error.message}`);
      this.updateStatus('Error occurred');
    } finally {
      this.isGenerating = false;
      this.handleInputChange();
    }
  }

  async sendRegularMessage(message, topK) {
    this.isGenerating = true;
    this.sendButton.disabled = true;

    // Add typing indicator
    const typingId = this.addTypingIndicator();

    try {
      this.updateStatus('Generating response...');

      const response = await fetch(`${this.apiBase}/api/chat/message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: message, topK }),
      });

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.details || errorData.error || errorMessage;
        } catch (e) {
          // If we can't parse the error response, use the status text
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();

      // Remove typing indicator
      this.removeMessage(typingId);

      // Add assistant response
      this.addMessage('assistant', data.answer);

      // Display context
      if (data.contextUsed) {
        this.displayContext(data.contextUsed);
      }

      // Save to history
      this.messageHistory.push({
        role: 'assistant',
        content: data.answer,
        timestamp: Date.now(),
        context: data.contextUsed,
      });
      this.saveChatHistory();

      this.updateStatus(`Ready • Generated in ${data.metadata.totalTime}ms`);
    } catch (error) {
      console.error('Message error:', error);
      this.removeMessage(typingId);
      this.addMessage('assistant', `❌ Error: ${error.message}`);
      this.updateStatus('Error occurred');
    } finally {
      this.isGenerating = false;
      this.handleInputChange();
    }
  }

  addMessage(role, content) {
    const messageId = `msg-${Date.now()}-${Math.random()
      .toString(36)
      .substr(2, 9)}`;
    const messageDiv = document.createElement('div');

    // Use Tailwind classes for styling
    if (role === 'user') {
      messageDiv.className = 'flex justify-end mb-4';
      messageDiv.innerHTML = `
                <div class="max-w-3xl bg-primary-600 text-white rounded-lg px-4 py-3 shadow-sm">
                    <div class="whitespace-pre-wrap">${this.escapeHtml(
                      content
                    )}</div>
                    <div class="text-xs text-primary-100 mt-1">${new Date().toLocaleTimeString()}</div>
                </div>
            `;
    } else {
      messageDiv.className = 'flex justify-start mb-4';
      const contentHtml = content ? this.formatMessage(content) : '';
      messageDiv.innerHTML = `
                <div class="max-w-3xl bg-white rounded-lg px-4 py-3 shadow-sm border border-gray-200">
                    <div class="flex items-center mb-2">
                        <span class="text-sm font-medium text-gray-900">🤖 Assistant</span>
                        <span class="text-xs text-gray-500 ml-auto">${new Date().toLocaleTimeString()}</span>
                    </div>
                    <div class="markdown-content prose prose-sm max-w-none" id="content-${messageId}">
                        ${contentHtml}
                    </div>
                </div>
            `;
    }

    messageDiv.id = messageId;

    // Remove welcome message if it exists
    const welcomeMessage = this.messagesContainer.querySelector('div');
    if (
      welcomeMessage &&
      welcomeMessage.querySelector('h2')?.textContent?.includes('Welcome')
    ) {
      welcomeMessage.remove();
    }

    this.messagesContainer.appendChild(messageDiv);
    this.scrollToBottom();

    return messageId;
  }

  updateMessage(messageId, content) {
    const messageElement = document.getElementById(messageId);
    if (messageElement) {
      const contentDiv =
        messageElement.querySelector(`#content-${messageId}`) ||
        messageElement.querySelector('.markdown-content') ||
        messageElement.querySelector('.message-text');
      if (contentDiv) {
        contentDiv.innerHTML = this.formatMessage(content);
        this.scrollToBottom();
      }
    }
  }

  removeMessage(messageId) {
    const messageElement = document.getElementById(messageId);
    if (messageElement) {
      messageElement.remove();
    }
  }

  addTypingIndicator() {
    const typingId = `typing-${Date.now()}`;
    const typingDiv = document.createElement('div');
    typingDiv.className = 'message message-assistant';
    typingDiv.id = typingId;

    typingDiv.innerHTML = `
            <div class="typing-indicator">
                <span>Assistant is typing</span>
                <div class="typing-dots">
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                </div>
            </div>
        `;

    this.messagesContainer.appendChild(typingDiv);
    this.scrollToBottom();

    return typingId;
  }

  formatMessage(content) {
    if (!content) return '';

    try {
      // Use marked.js to parse markdown with enhanced features
      if (typeof marked !== 'undefined') {
        const rawHtml = marked.parse(content);

        // Sanitize the HTML to prevent XSS attacks
        if (typeof DOMPurify !== 'undefined') {
          const sanitized = DOMPurify.sanitize(rawHtml, {
            ALLOWED_TAGS: [
              'h1',
              'h2',
              'h3',
              'h4',
              'h5',
              'h6',
              'p',
              'br',
              'strong',
              'em',
              'u',
              'code',
              'pre',
              'ul',
              'ol',
              'li',
              'blockquote',
              'a',
              'table',
              'thead',
              'tbody',
              'tr',
              'th',
              'td',
              'div',
              'span',
              'button',
            ],
            ALLOWED_ATTR: ['href', 'class', 'id', 'target', 'rel', 'onclick', 'data-code'],
          });
          
          // Add copy buttons to code blocks
          return this.addCopyButtonsToCodeBlocks(sanitized);
        }
        return this.addCopyButtonsToCodeBlocks(rawHtml);
      }
    } catch (error) {
      console.error('Error formatting markdown:', error);
    }

    // Fallback: enhanced simple formatting
    return this.escapeHtml(content)
      .replace(/\n/g, '<br>')
      .replace(
        /`([^`\n]+)`/g,
        '<code class="bg-gray-100 px-1 py-0.5 rounded text-sm font-mono">$1</code>'
      )
      .replace(
        /\*\*([^*\n]+)\*\*/g,
        '<strong class="font-semibold">$1</strong>'
      )
      .replace(/\*([^*\n]+)\*/g, '<em class="italic">$1</em>')
      .replace(
        /\[([^\]]+)\]\(([^)]+)\)/g,
        '<a href="$2" class="text-primary-600 hover:text-primary-700 underline" target="_blank" rel="noopener noreferrer">$1</a>'
      );
  }

  addCopyButtonsToCodeBlocks(html) {
    // Add copy buttons to code blocks
    return html.replace(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g, (match, codeContent) => {
      const cleanCode = codeContent.replace(/<[^>]*>/g, '').trim();
      const encodedCode = this.escapeHtml(cleanCode);
      return match.replace('<pre>', `<pre><button class="copy-button" onclick="copyToClipboard('${encodedCode.replace(/'/g, "\\'")}')">📋 Copy</button>`);
    });
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  displayContext(contextData) {
    if (!contextData || contextData.length === 0) {
      this.contextContent.innerHTML = `
                <div class="text-center text-gray-500 py-8">
                    <p>No context documents found.</p>
                </div>
            `;
      return;
    }

    const contextHtml = contextData
      .map(
        (item, index) => `
            <div class="bg-gray-50 rounded-lg p-4 mb-4 border border-gray-200">
                <div class="flex items-start justify-between mb-2">
                    <h4 class="text-sm font-medium text-gray-900 flex-1 pr-2">
                        ${this.escapeHtml(
                          item.metadata.title || `Document ${index + 1}`
                        )}
                    </h4>
                    <span class="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">
                        ${(item.score * 100).toFixed(1)}%
                    </span>
                </div>
                <div class="text-xs text-gray-500 mb-2">
                    📄 ${this.escapeHtml(
                      item.metadata.source || 'Unknown source'
                    )}
                </div>
                <div class="text-sm text-gray-700 leading-relaxed">
                    ${this.escapeHtml(item.content.substring(0, 300))}${
          item.content.length > 300 ? '...' : ''
        }
                </div>
                ${
                  item.metadata.component
                    ? `
                    <div class="mt-2">
                        <span class="inline-flex items-center px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-800">
                            ${this.escapeHtml(item.metadata.component)}
                        </span>
                    </div>
                `
                    : ''
                }
            </div>
        `
      )
      .join('');

    this.contextContent.innerHTML = contextHtml;

    // Auto-show context sidebar if hidden
    if (this.contextSidebar.classList.contains('hidden')) {
      this.showContext();
    }
  }

  toggleContext() {
    if (this.contextSidebar.classList.contains('hidden')) {
      this.showContext();
    } else {
      this.hideContext();
    }
  }

  showContext() {
    this.contextSidebar.classList.remove('hidden');
    this.contextSidebar.classList.remove('translate-x-full');
    this.contextToggleText.textContent = 'Hide Context';
  }

  hideContext() {
    this.contextSidebar.classList.add('translate-x-full');
    setTimeout(() => {
      this.contextSidebar.classList.add('hidden');
    }, 300); // Match the transition duration
    this.contextToggleText.textContent = 'Show Context';
  }

  clearChat() {
    if (confirm('Are you sure you want to clear the chat history?')) {
      this.messagesContainer.innerHTML = `
                <div class="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                    <div class="text-center">
                        <h2 class="text-2xl font-bold text-gray-900 mb-4">👋 Welcome to RN Components RAG Chat!</h2>
                        <p class="text-gray-600 mb-6">Ask me anything about React Native components. I have knowledge about:</p>
                        <div class="flex flex-wrap justify-center gap-2 mb-6">
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Button</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">TextInput</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Card</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Icon</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Checkbox</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">RadioButton</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Slider</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Progress</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Accordion</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Typography</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">Text</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">CodeInput</span>
                            <span class="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-primary-100 text-primary-800">CountDown</span>
                        </div>
                        <div class="text-left">
                            <h3 class="text-lg font-medium text-gray-900 mb-3">Try asking:</h3>
                            <div class="space-y-2">
                                <div class="example-question cursor-pointer p-3 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors" data-question="How do I customize Button styling?">
                                    "How do I customize Button styling?"
                                </div>
                                <div class="example-question cursor-pointer p-3 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors" data-question="What props does TextInput accept?">
                                    "What props does TextInput accept?"
                                </div>
                                <div class="example-question cursor-pointer p-3 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors" data-question="How to implement form validation with Checkbox?">
                                    "How to implement form validation with Checkbox?"
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            `;

      this.messageHistory = [];
      this.saveChatHistory();
      this.contextContent.innerHTML = `
                <div class="text-center text-gray-500 py-8">
                    <p>Context documents will appear here when you ask a question.</p>
                </div>
            `;
      this.hideContext();
    }
  }

  scrollToBottom() {
    setTimeout(() => {
      this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }, 100);
  }

  saveChatHistory() {
    try {
      localStorage.setItem(
        'rag-chat-history',
        JSON.stringify(this.messageHistory)
      );
    } catch (error) {
      console.warn('Failed to save chat history:', error);
    }
  }

  loadChatHistory() {
    try {
      const saved = localStorage.getItem('rag-chat-history');
      if (saved) {
        this.messageHistory = JSON.parse(saved);
        this.restoreChatMessages();
      }
    } catch (error) {
      console.warn('Failed to load chat history:', error);
    }
  }

  restoreChatMessages() {
    if (this.messageHistory.length === 0) return;

    // Remove welcome message
    const welcomeMessage = this.messagesContainer.querySelector('div');
    if (
      welcomeMessage &&
      welcomeMessage.querySelector('h2')?.textContent?.includes('Welcome')
    ) {
      welcomeMessage.remove();
    }

    // Restore messages
    this.messageHistory.forEach((msg) => {
      this.addMessage(msg.role, msg.content);
    });
  }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
  new RAGChatApp();
});
