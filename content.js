// Track pathname so we only remove chat when user navigates (not on every DOM mutation)
let lastProblemsPathname = '';

// Conversation history for current chat (for Gemini API multi-turn)
let chatHistory = [];
let problemContext = null;
let currentProblemId = null;

window.addEventListener("message", (event) => {
  if (
    event.source !== window ||
    !event.data ||
    event.data.source !== "az-ai-helper"
  ) {
    return;
  }

  if (event.data.type === "PROBLEM_CONTEXT") {
    const data = event.data.payload;

    // normalize context once
    problemContext = {
      title: data.title || "",
      description: data.body || "",
      constraints: data.constraints || "",
      inputFormat: data.input_format || "",
      outputFormat: data.output_format || "",
      hints: data.hints || {},
      editorialCode: data.editorial_code || []
    };

    console.log("AZ AI: Normalized problem context", problemContext);
  }
});

// Check if current URL is a specific problem page (not just /problems/)
function isProblemsPage() {
  const pathname = window.location.pathname;
  // Check if path starts with /problems/ and has content after it
  // This ensures we're on a specific problem page, not the problems listing
  const isProblem = pathname.startsWith('/problems/') && pathname.length > '/problems/'.length;
  return isProblem;
}

// Create and inject the AI Help button
function createAIHelpButton() {
  // Check if button already exists to avoid duplicates
  if (document.getElementById('az-ai-help-button')) {
    return;
  }

  // Only add button on problems pages
  if (!isProblemsPage()) {
    return;
  }

  // Create the button element
  const aiHelpButton = document.createElement('button');
  aiHelpButton.id = 'az-ai-help-button';
  aiHelpButton.textContent = 'AI Help';
  
  // Theme-matching colors (maang.in dark palette)
  const BTN_BG = '#2b384e';
  const BTN_BG_HOVER = '#33445d';
  const BTN_BG_ACTIVE = '#212529';
  const BTN_BORDER = '#3c4f6d';
  const BTN_TEXT = '#f1f5ff';
  const BTN_FOCUS_RING = 'rgba(96, 165, 250, 0.35)'; // subtle, visible on dark bg

  aiHelpButton.style.cssText = `
    padding: 8px 14px;
    background-color: ${BTN_BG};
    color: ${BTN_TEXT};
    border: 1px solid ${BTN_BORDER};
    border-radius: 8px;
    cursor: pointer;
    font-size: 13px;
    font-weight: 600;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    letter-spacing: 0.2px;
    margin-left: 10px;
    transition: background-color 150ms ease, transform 150ms ease, box-shadow 150ms ease, border-color 150ms ease;
    outline: none;
    box-shadow: 0 1px 0 rgba(0, 0, 0, 0.25);
  `;

  // Hover / active / focus effects
  aiHelpButton.addEventListener('mouseenter', () => {
    aiHelpButton.style.backgroundColor = BTN_BG_HOVER;
    aiHelpButton.style.transform = 'translateY(-1px)';
  });
  aiHelpButton.addEventListener('mouseleave', () => {
    aiHelpButton.style.backgroundColor = BTN_BG;
    aiHelpButton.style.transform = 'translateY(0)';
  });
  aiHelpButton.addEventListener('mousedown', () => {
    aiHelpButton.style.backgroundColor = BTN_BG_ACTIVE;
    aiHelpButton.style.transform = 'translateY(0)';
    // Prevent any focus styling from looking like an "extra border" on click/active
    aiHelpButton.style.boxShadow = '0 1px 0 rgba(0, 0, 0, 0.25)';
  });
  aiHelpButton.addEventListener('mouseup', () => {
    aiHelpButton.style.backgroundColor = aiHelpButton.matches(':hover') ? BTN_BG_HOVER : BTN_BG;
  });
  aiHelpButton.addEventListener('focus', () => {
    // Only show a focus ring for keyboard navigation (not after mouse click)
    if (aiHelpButton.matches(':focus-visible')) {
      aiHelpButton.style.boxShadow = `0 0 0 3px ${BTN_FOCUS_RING}, 0 1px 0 rgba(0, 0, 0, 0.25)`;
    } else {
      aiHelpButton.style.boxShadow = '0 1px 0 rgba(0, 0, 0, 0.25)';
    }
  });
  aiHelpButton.addEventListener('blur', () => {
    aiHelpButton.style.boxShadow = '0 1px 0 rgba(0, 0, 0, 0.25)';
  });

  // Add click handler to toggle chat window
  aiHelpButton.addEventListener('click', () => {
    toggleChatWindow();
  });

  // Find the specific container div
  const container = document.querySelector('.coding_desc_container__gdB9M');
  
  if (container) {
    container.appendChild(aiHelpButton);
  } else {
    // If container not found yet, wait a bit and try again (for SPA loading)
    setTimeout(() => {
      const retryContainer = document.querySelector('.coding_desc_container__gdB9M');
      if (retryContainer && !document.getElementById('az-ai-help-button')) {
        retryContainer.appendChild(aiHelpButton);
      }
    }, 500);
  }
}

// Remove button if not on problems page
function removeAIHelpButton() {
  const button = document.getElementById('az-ai-help-button');
  if (button) {
    button.remove();
  }
  // Also remove chat window when navigating away
  removeChatWindow();
}

function getChatStorageKey() {
  if (!currentProblemId) return null;
  return `az_ai_chat_${currentProblemId}`;
}

function saveChatHistory() {
  const key = getChatStorageKey();
  if (!key) return;

  try {
    localStorage.setItem(key, JSON.stringify(chatHistory));
  } catch (e) {
    console.error("AZ AI: Failed to save chat", e);
  }
}

function loadChatHistory() {
  const key = getChatStorageKey();
  if (!key) return null;

  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  } catch (e) {
    console.error("AZ AI: Failed to load chat", e);
    return null;
  }
}

// Create and inject the chat window
function createChatWindow() {
  // Check if chat window already exists
  if (document.getElementById('az-ai-chat-window')) {
    return;
  }

  const container = document.querySelector('.coding_desc_container__gdB9M');
  if (!container) {
    return;
  }

  // Theme colors: dark messages area for contrast; bluish-gray (no black) for UI elements
  const CHAT_BG = '#161d29';              // main chat + messages area (darker so AI bubbles stand out)
  const CHAT_HEADER_FOOTER_BG = '#2b384e'; // header & input bar (bluish gray)
  const CHAT_BORDER = '#3c4f6d';
  const CHAT_TEXT = '#f1f5ff';
  const CHAT_INPUT_BG = '#2b384e';         // input field (bluish gray)
  const CHAT_USER_MSG_BG = '#2b384e';     // user bubbles (bluish gray)
  const CHAT_AI_MSG_BG = '#33445d';       // AI bubbles (lighter blue-gray, contrasts with CHAT_BG)
  const CHAT_BUTTON_BG = '#2b384e';
  const CHAT_BUTTON_HOVER = '#33445d';
  const CHAT_LABEL = '#94a3b8';

  // Create chat window container
  const chatWindow = document.createElement('div');
  chatWindow.id = 'az-ai-chat-window';
  chatWindow.style.cssText = `
    width: 100%;
    max-height: 45%;
    display: flex;
    flex-direction: column;
    background-color: ${CHAT_BG};
    border: 1px solid ${CHAT_BORDER};
    border-radius: 8px;
    margin-top: 12px;
    overflow: hidden;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  `;

  // Chat header with close button
  const chatHeader = document.createElement('div');
  chatHeader.style.cssText = `
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid ${CHAT_BORDER};
    background-color: ${CHAT_HEADER_FOOTER_BG};
  `;

  const chatTitle = document.createElement('div');
  chatTitle.textContent = 'AI Help';
  chatTitle.style.cssText = `
    color: ${CHAT_TEXT};
    font-weight: 600;
    font-size: 14px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  `;

  const closeButton = document.createElement('button');
  closeButton.innerHTML = '×';
  closeButton.style.cssText = `
    background: none;
    border: none;
    color: ${CHAT_TEXT};
    font-size: 24px;
    cursor: pointer;
    padding: 0;
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
    transition: color 0.2s ease;
  `;
  closeButton.addEventListener('mouseenter', () => {
    closeButton.style.color = '#ff6b6b';
  });
  closeButton.addEventListener('mouseleave', () => {
    closeButton.style.color = CHAT_TEXT;
  });
  closeButton.addEventListener('click', () => {
    removeChatWindow();
  });

  chatHeader.appendChild(chatTitle);
  chatHeader.appendChild(closeButton);

  // Messages container
  const messagesContainer = document.createElement('div');
  messagesContainer.id = 'az-ai-chat-messages';
  messagesContainer.style.cssText = `
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 200px;
    max-height: calc(45vh - 140px);
    background-color: ${CHAT_BG};
  `;

  // Custom scrollbar styling
  messagesContainer.style.scrollbarWidth = 'thin';
  messagesContainer.style.scrollbarColor = `${CHAT_BORDER} ${CHAT_BG}`;

  // Input container
  const inputContainer = document.createElement('div');
  inputContainer.style.cssText = `
    display: flex;
    gap: 8px;
    padding: 12px 16px;
    border-top: 1px solid ${CHAT_BORDER};
    background-color: ${CHAT_HEADER_FOOTER_BG};
  `;

  const messageInput = document.createElement('input');
  messageInput.type = 'text';
  messageInput.placeholder = 'Ask a question or request help...';
  messageInput.id = 'az-ai-chat-input';
  messageInput.style.cssText = `
    flex: 1;
    padding: 10px 12px;
    background-color: ${CHAT_INPUT_BG};
    border: 1px solid ${CHAT_BORDER};
    border-radius: 6px;
    color: ${CHAT_TEXT};
    font-size: 14px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    outline: none;
    transition: border-color 0.2s ease;
  `;
  messageInput.addEventListener('focus', () => {
    messageInput.style.borderColor = '#4b638a';
  });
  messageInput.addEventListener('blur', () => {
    messageInput.style.borderColor = CHAT_BORDER;
  });
  messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  const sendButton = document.createElement('button');
  sendButton.textContent = 'Send';
  sendButton.style.cssText = `
    padding: 10px 20px;
    background-color: ${CHAT_BUTTON_BG};
    color: ${CHAT_TEXT};
    border: 1px solid ${CHAT_BORDER};
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    transition: background-color 0.2s ease;
    outline: none;
  `;
  sendButton.addEventListener('mouseenter', () => {
    sendButton.style.backgroundColor = CHAT_BUTTON_HOVER;
  });
  sendButton.addEventListener('mouseleave', () => {
    sendButton.style.backgroundColor = CHAT_BUTTON_BG;
  });
  sendButton.addEventListener('click', sendMessage);

  inputContainer.appendChild(messageInput);
  inputContainer.appendChild(sendButton);

  // Assemble chat window
  chatWindow.appendChild(chatHeader);
  chatWindow.appendChild(messagesContainer);
  chatWindow.appendChild(inputContainer);

  // Insert chat window into the DOM first (so getElementById in addMessage can find it)
  const button = document.getElementById('az-ai-help-button');
  if (button && button.parentNode) {
    button.parentNode.insertBefore(chatWindow, button.nextSibling);
  } else {
    container.appendChild(chatWindow);
  }

  // Reset conversation history for this chat
  const storedChat = loadChatHistory();

  if (storedChat && storedChat.length > 0) {
    chatHistory = storedChat;

    // render previous messages
    storedChat.forEach((msg) => {
      if (msg.role === "user") {
        addMessage("user", msg.parts[0].text);
      } else if (msg.role === "model") {
        addMessage("ai", msg.parts[0].text);
      }
    });
  } else {
    chatHistory = [];
  }

  // Add welcome message after chat is in the DOM
  addMessage('ai', 'Hello! I\'m here to help you with this problem. Ask me anything about the problem statement, or share your code if you need help debugging.');

  // Focus the input
  setTimeout(() => {
    messageInput.focus();
  }, 100);
}

// Toggle chat window visibility
function toggleChatWindow() {
  const chatWindow = document.getElementById('az-ai-chat-window');
  if (chatWindow) {
    removeChatWindow();
  } else {
    createChatWindow();
  }
}

// Remove chat window
function removeChatWindow() {
  const chatWindow = document.getElementById('az-ai-chat-window');
  if (chatWindow) {
    chatWindow.remove();
  }
}

// Add a message to the chat
function addMessage(sender, text) {
  const messagesContainer = document.getElementById('az-ai-chat-messages');
  if (!messagesContainer) {
    return;
  }

  const messageDiv = document.createElement('div');
  messageDiv.style.cssText = `
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-width: 85%;
    word-wrap: break-word;
  `;

  const isUser = sender === 'user';
  messageDiv.style.alignSelf = isUser ? 'flex-end' : 'flex-start';

  const messageBubble = document.createElement('div');
  messageBubble.style.cssText = `
    padding: 10px 14px;
    border-radius: 8px;
    background-color: ${isUser ? '#2b384e' : '#33445d'};
    color: #f1f5ff;
    font-size: 14px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    line-height: 1.5;
    white-space: pre-wrap;
  `;
  messageBubble.style.whiteSpace = "normal";
  
  if (sender === "ai") {
    messageBubble.innerHTML = marked.parse(text);
  
    renderMathInElement(messageBubble, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false }
      ],
      ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
      throwOnError: false
    });
  
  } else {
    messageBubble.textContent = text;
  }
  

  const senderLabel = document.createElement('div');
  senderLabel.textContent = isUser ? 'You' : 'AI';
  senderLabel.style.cssText = `
    font-size: 11px;
    color: #94a3b8;
    font-weight: 500;
    margin-bottom: 2px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  `;

  messageDiv.appendChild(senderLabel);
  messageDiv.appendChild(messageBubble);
  messagesContainer.appendChild(messageDiv);

  // Scroll to bottom
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// GEMINI_API_KEY is loaded from config.js (generated by build-config.js from .env)
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent';


function buildSystemMessage() {
  if (!problemContext) return null;

  return {
    role: "user",
    parts: [
      {
        text:
`You are an AI programming assistant helping with ONE specific coding problem.

You must ONLY answer questions related to the current problem.
If the user asks anything unrelated, politely say that you can only help with the current problem.

Your role:
- Explain the problem clearly
- Clarify constraints or examples
- Give hints and guide thinking
- Help debug user code
- Explain approaches

Restrictions:
- Do not answer unrelated questions
- Do not provide full solutions unless explicitly asked
- Prefer guiding hints over direct answers

Problem Title:
${problemContext.title}

Problem Description:
${problemContext.description}

Constraints:
${problemContext.constraints}

Input Format:
${problemContext.inputFormat}

Output Format:
${problemContext.outputFormat}

Hints:
${JSON.stringify(problemContext.hints, null, 2)}

Editorial Code:
${JSON.stringify(problemContext.editorialCode, null, 2)}
`
      }
    ]
  };
}

// Send a message to Gemini and show response in chat
function sendMessage() {
  const messageInput = document.getElementById('az-ai-chat-input');
  if (!messageInput) {
    return;
  }

  const message = messageInput.value.trim();
  if (!message) {
    return;
  }

  addMessage('user', message);
  messageInput.value = '';

  // Show loading state
  addMessage('ai', '…');
  const messagesContainer = document.getElementById('az-ai-chat-messages');
  const loadingBubble = messagesContainer && messagesContainer.lastElementChild;
  const loadingTextEl = loadingBubble && loadingBubble.querySelector('div:last-child');

  // Build contents for API (conversation history + new user message)
  if (chatHistory.length === 0) {
    const systemMessage = buildSystemMessage();
    if (systemMessage) {
      chatHistory.push(systemMessage);
    }
  }
  
  chatHistory.push({ role: 'user', parts: [{ text: message }] });
  saveChatHistory();
  const contents = chatHistory.map((m) => ({
    role: m.role,
    parts: [{ text: m.parts[0].text }],
  }));

  fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents }),
  })
    .then((res) => {
      if (!res.ok) {
        return res.text().then((t) => Promise.reject(new Error(t || res.statusText)));
      }
      return res.json();
    })
    .then((data) => {
      const text =
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0]
          ? data.candidates[0].content.parts[0].text
          : 'No response generated.';
      if (loadingTextEl) {
        loadingTextEl.textContent = text;
      } else {
        addMessage('ai', text);
      }
      chatHistory.push({
        role: 'model',
        parts: [{ text }],
      });
      saveChatHistory();
    })
    .catch((err) => {
      const errorMsg = err.message || 'Something went wrong. Check your API key and network.';
      if (loadingTextEl) {
        loadingTextEl.textContent = errorMsg;
      } else {
        addMessage('ai', errorMsg);
      }
      chatHistory.pop(); // remove the user message we added so they can retry
    });
}

function getProblemIdFromUrl() {
  const pathname = window.location.pathname;
  const match = pathname.match(/-(\d+)(\?|$)/);
  return match ? match[1] : null;
}

// Handle URL changes and button injection
function handlePageChange() {
  const pathname = window.location.pathname;

  const newProblemId = getProblemIdFromUrl();
  if (newProblemId !== currentProblemId) {
    currentProblemId = newProblemId;
    problemContext = null; // wait for interceptor to send new context
  }
  if (isProblemsPage()) {
    // Only remove chat when pathname changed (navigated to another page/problem)
    if (lastProblemsPathname !== pathname) {
      lastProblemsPathname = pathname;
      removeChatWindow();
    }
    createAIHelpButton();
  } else {
    lastProblemsPathname = '';
    removeAIHelpButton();
  }
}

// MutationObserver to detect SPA navigation
const observer = new MutationObserver((mutations) => {
  handlePageChange();
});

// Start observing when DOM is ready
function init() {
  (function injectInterceptor() {
    if (document.getElementById("az-ai-interceptor")) return;
  
    const script = document.createElement("script");
    script.src = chrome.runtime.getURL("page-interceptor.js");
    script.id = "az-ai-interceptor";
    script.onload = () => script.remove();
  
    (document.head || document.documentElement).appendChild(script);
  })();
  // Initial check
  handlePageChange();

  // Observe changes to the document body and head
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  // Also observe URL changes using popstate event (for back/forward navigation)
  window.addEventListener('popstate', handlePageChange);

  // Observe pushState and replaceState for programmatic navigation
  const originalPushState = history.pushState;
  const originalReplaceState = history.replaceState;

  history.pushState = function(...args) {
    originalPushState.apply(history, args);
    setTimeout(handlePageChange, 100);
  };

  history.replaceState = function(...args) {
    originalReplaceState.apply(history, args);
    setTimeout(handlePageChange, 100);
  };
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
