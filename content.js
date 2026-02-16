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

  // Add click handler (placeholder for now)
  aiHelpButton.addEventListener('click', () => {
    // TODO: Open AI chat interface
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
}

// Handle URL changes and button injection
function handlePageChange() {
  if (isProblemsPage()) {
    createAIHelpButton();
  } else {
    removeAIHelpButton();
  }
}

// MutationObserver to detect SPA navigation
const observer = new MutationObserver((mutations) => {
  handlePageChange();
});

// Start observing when DOM is ready
function init() {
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
