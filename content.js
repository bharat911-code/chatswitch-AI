// ===== UTILITY FUNCTIONS =====
function getPlatformFromHostname() {
    const hostname = window.location.hostname;
    console.log('[LLM-Scraper] Checking hostname:', hostname);
    if (hostname.includes('claude.ai')) return 'claude';
    if (hostname.includes('chat.openai.com') || hostname.includes('chatgpt.com')) return 'chatgpt';
    if (hostname.includes('perplexity.ai')) return 'perplexity';
    if (hostname.includes('bolt.new')) return 'bolt';
    if (hostname.includes('lovable.dev')) return 'lovable';
    if (hostname.includes('v0.dev')) return 'v0';
    console.log('[LLM-Scraper] Unknown platform for hostname:', hostname);
    return 'unknown';
}

// Debug function to find potential message selectors
function debugFindMessages() {
    const platform = getPlatformFromHostname();
    console.log(`[LLM-Scraper] DEBUG: Looking for messages on ${platform}`);
    
    // Common patterns for user messages
    const commonSelectors = [
        // Claude patterns
        'p.whitespace-pre-wrap.break-words',
        '[data-testid*="user"]',
        '[data-testid*="message"]',
        '.user-message',
        
        // ChatGPT patterns
        'div.user-message-bubble-color > div.whitespace-pre-wrap',
        '[data-testid="user-message"]',
        '.group\\/conversation-turn',
        
        // Perplexity patterns
        'h1.group\\/query.relative.whitespace-pre-line.\\!text-wrap.break-words',
        '.query-text',
        '[data-testid="query"]',
        
        // Generic patterns
        '.message',
        '.chat-message',
        '.user-input',
        '.prompt',
        '[role="gridcell"]',
        'div[data-message-author-role="user"]'
    ];
    
    commonSelectors.forEach(selector => {
        try {
            const elements = document.querySelectorAll(selector);
            if (elements.length > 0) {
                console.log(`[LLM-Scraper] DEBUG: Found ${elements.length} elements with selector: ${selector}`);
                elements.forEach((el, i) => {
                    const text = el.innerText?.trim();
                    if (text && text.length > 0 && text.length < 200) {
                        console.log(`[LLM-Scraper] DEBUG: Element ${i}: "${text.substring(0, 100)}..."`);
                    }
                });
            }
        } catch (e) {
            // Ignore invalid selectors
        }
    });
}

// ===== PLATFORM ADAPTERS =====
const platformAdapters = {
    chatgpt: {
        getMessages: () => {
            // Updated selector for new ChatGPT structure
            const nodes = document.querySelectorAll('div.user-message-bubble-color div.whitespace-pre-wrap');
            return Array.from(nodes).map(node => ({ role: 'user', text: node.innerText }));
        },
        getChatId: () => window.location.pathname,
        pasteIntoInput: (text) => {
            // Try ProseMirror-like structure first, then fallback to textarea
            const pmDiv = document.querySelector('div.ProseMirror[contenteditable="true"]');
            if (pmDiv) {
                const innerP = pmDiv.querySelector('p[data-placeholder]') || pmDiv.querySelector('p');
                if (innerP) {
                    innerP.innerText = text;
                    innerP.dispatchEvent(new InputEvent('input', { bubbles: true }));
                    pmDiv.focus();
                    return;
                }
            }
            // Fallback to classic textarea
            const textarea = document.querySelector('textarea#prompt-textarea');
            if (textarea) {
                textarea.value = text;
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                textarea.focus();
            }
        }
    },
    claude: {
        getMessages: () => {
            // Updated selector for new Claude structure - target the data-testid
            const nodes = document.querySelectorAll('[data-testid="user-message"] p.whitespace-pre-wrap.break-words');
            return Array.from(nodes).map(node => ({ role: 'user', text: node.innerText }));
        },
        getChatId: () => window.location.pathname,
        pasteIntoInput: (text) => {
            // 1. Try the ProseMirror editor by id and class
            let pmDiv = document.querySelector('div.ProseMirror[contenteditable="true"]#prompt-textarea');
            if (!pmDiv) {
                // 2. Try by id only (in case class changes)
                pmDiv = document.querySelector('div[contenteditable="true"]#prompt-textarea');
            }
            if (!pmDiv) {
                // 3. Try by class only (in case id changes)
                pmDiv = document.querySelector('div.ProseMirror[contenteditable="true"]');
            }
            if (pmDiv) {
                // Find the first <p> inside the ProseMirror editor
                let innerP = pmDiv.querySelector('p[data-placeholder]') || pmDiv.querySelector('p');
                if (!innerP) {
                    // If no <p>, try setting directly on the div (rare, but fallback)
                    pmDiv.innerText = text;
                } else {
                    innerP.innerText = text;
                    innerP.dispatchEvent(new InputEvent('input', { bubbles: true }));
                }
                pmDiv.focus();
                return;
            }
            // 4. Fallback: try the textarea (if it exists and is visible)
            const textarea = document.querySelector('textarea[name="prompt-textarea"]:not([style*="display: none"])');
            if (textarea) {
                textarea.value = text;
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                textarea.focus();
            }
        }
    },
    perplexity: {
        getMessages: () => {
            // Updated selector for new Perplexity structure
            const nodes = document.querySelectorAll('h1.group\\/query.relative.whitespace-pre-line.\\!text-wrap.break-words');
            return Array.from(nodes).map(node => ({ role: 'user', text: node.innerText }));
        },
        getChatId: () => window.location.pathname,
        pasteIntoInput: (text) => {
            // Try multiple selectors for Perplexity's input
            let input = document.querySelector('div#ask-input[contenteditable="true"]') || 
                       document.querySelector('div[contenteditable="true"][data-lexical-editor="true"]') ||
                       document.querySelector('div[contenteditable="true"]') ||
                       document.querySelector('textarea[placeholder*="Ask"]');

            if (input) {
                console.log('[LLM-Scraper] Found Perplexity input:', input);
                
                // For Lexical editor, we need to clear and set content properly
                if (input.tagName.toLowerCase() === 'div') {
                    // Clear existing content
                    input.innerHTML = '';
                    
                    // Create a paragraph element with the text
                    const p = document.createElement('p');
                    p.textContent = text;
                    input.appendChild(p);
                    
                    // Focus first to ensure editor is active
                    input.focus();
                    
                    // Trigger multiple events for Lexical
                    input.dispatchEvent(new Event('focus', { bubbles: true }));
                    input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText', data: text }));
                    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
                    input.dispatchEvent(new Event('change', { bubbles: true }));
                    
                    // Set cursor at the end
                    const range = document.createRange();
                    const sel = window.getSelection();
                    range.selectNodeContents(p);
                    range.collapse(false);
                    sel.removeAllRanges();
                    sel.addRange(range);
                } else if (input.tagName.toLowerCase() === 'textarea') {
                    // Fallback for textarea
                    input.value = text;
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                    input.dispatchEvent(new Event('change', { bubbles: true }));
                    input.focus();
                }
                
                console.log('[LLM-Scraper] Perplexity paste completed');
            } else {
                console.log('[LLM-Scraper] No Perplexity input found');
            }
        }
    },
    bolt: {
        getMessages: () => {
            const nodes = document.querySelectorAll('div._MarkdownContent_19116_1');
            return Array.from(nodes).map(node => ({ role: 'user', text: node.innerText }));
        },
        getChatId: () => window.location.pathname,
        pasteIntoInput: (text) => {
            const textarea = document.querySelector('textarea[placeholder="How can Bolt help you today? (or /command)"]');
            if (textarea) {
                textarea.value = text;
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }
    },
    lovable: {
        getMessages: () => {
            const nodes = document.querySelectorAll('div.overflow-wrap-anywhere.bg-secondary');
            return Array.from(nodes).map(node => ({ role: 'user', text: node.innerText }));
        },
        getChatId: () => window.location.pathname,
        pasteIntoInput: (text) => {
            const textarea = document.querySelector('textarea#chatinput[placeholder="Ask Lovable..."]');
            if (textarea) {
                textarea.value = text;
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }
    },
    v0: {
        getMessages: () => {
            // Updated selector for chat bubbles: div.prose.prose-sm.prose-gray
            const nodes = document.querySelectorAll('div.prose.prose-sm.prose-gray');
            return Array.from(nodes).map(node => ({ role: 'user', text: node.innerText }));
        },
        getChatId: () => window.location.pathname,
        pasteIntoInput: (text) => {
            // Updated selector for input: div[contenteditable="true"].tiptap.ProseMirror
            const input = document.querySelector('div[contenteditable="true"].tiptap.ProseMirror');
            if (input) {
                // Find the paragraph element inside the input
                const pElement = input.querySelector('p[data-placeholder]') || input.querySelector('p');
                if (pElement) {
                    pElement.innerText = text;
                    pElement.dispatchEvent(new InputEvent('input', { bubbles: true }));
                    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
                    input.focus();
                }
            }
        }
    }
};

// ===== STATE =====
let injectedFromSource = null;

async function enhancedPasteIntoInput(text) {
    console.log('[LLM-Scraper] Attempting enhanced paste with text:', text);
    const platform = getPlatformFromHostname();
    const adapter = platformAdapters[platform];
    
    if (platform === 'chatgpt') {
        // Use ChatGPT adapter logic
        if (adapter && adapter.pasteIntoInput) {
            adapter.pasteIntoInput(text);
        }
    } else if (platform === 'perplexity') {
        console.log('[LLM-Scraper] Attempting Perplexity paste with text:', text);
        // Use the enhanced Perplexity adapter logic
        if (adapter && adapter.pasteIntoInput) {
            adapter.pasteIntoInput(text);
        } else {
            // Fallback logic for Perplexity
            let input = document.querySelector('div#ask-input[contenteditable="true"]') || 
                       document.querySelector('div[contenteditable="true"][data-lexical-editor="true"]') ||
                       document.querySelector('div[contenteditable="true"]') ||
                       document.querySelector('textarea[placeholder*="Ask"]');
            
            if (input && input.tagName.toLowerCase() === 'div') {
                input.innerHTML = '';
                const p = document.createElement('p');
                p.textContent = text;
                input.appendChild(p);
                input.focus();
                input.dispatchEvent(new Event('focus', { bubbles: true }));
                input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText', data: text }));
                input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
                console.log('[LLM-Scraper] Perplexity fallback paste completed');
            }
        }
    } else if (platform === 'bolt') {
        console.log('[LLM-Scraper] Attempting Bolt paste with text:', text);
        // Try the most robust selector
        let textarea = document.querySelector('textarea[placeholder*="Bolt"]') || document.querySelector('textarea');
        if (textarea) {
            textarea.value = text;
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            textarea.dispatchEvent(new Event('change', { bubbles: true }));
            textarea.focus();
            console.log('[LLM-Scraper] Bolt paste completed');
        } else {
            console.log('[LLM-Scraper] No Bolt textarea found');
        }
    } else if (platform === 'lovable') {
        console.log('[LLM-Scraper] Attempting Lovable paste with text:', text);
        let textarea = document.querySelector('textarea#chatinput[placeholder*="Lovable"]') || document.querySelector('textarea');
        if (textarea) {
            textarea.value = text;
            textarea.dispatchEvent(new Event('input', { bubbles: true }));
            textarea.dispatchEvent(new Event('change', { bubbles: true }));
            textarea.focus();
            console.log('[LLM-Scraper] Lovable paste completed');
        } else {
            console.log('[LLM-Scraper] No Lovable textarea found');
        }
    } else if (platform === 'v0') {
        console.log('[LLM-Scraper] Attempting v0 paste with text:', text);
        let input = document.querySelector('div[contenteditable="true"].tiptap.ProseMirror') || document.querySelector('div[contenteditable="true"]');
        if (input) {
            const pElement = input.querySelector('p[data-placeholder]') || input.querySelector('p') || input;
            pElement.innerText = text;
            pElement.dispatchEvent(new InputEvent('input', { bubbles: true }));
            input.dispatchEvent(new InputEvent('input', { bubbles: true }));
            input.focus();
            console.log('[LLM-Scraper] v0 paste completed');
        } else {
            console.log('[LLM-Scraper] No v0 input found');
        }
    } else if (platform === 'claude') {
        console.log('[LLM-Scraper] Attempting Claude paste with text:', text);
        // Use the Claude adapter's logic, or add a robust version here if needed
        let input = document.querySelector('div.ProseMirror[contenteditable="true"]') || document.querySelector('div[contenteditable="true"]');
        if (input) {
            let innerP = input.querySelector('p') || input;
            innerP.innerText = text;
            innerP.dispatchEvent(new InputEvent('input', { bubbles: true }));
            input.focus();
            console.log('[LLM-Scraper] Claude paste completed');
        } else {
            console.log('[LLM-Scraper] No Claude input found');
        }
    } else {
        // Fallback
        pasteIntoTextarea(text);
    }
}

// ===== GENERIC WRAPPERS =====
function getChatMessages() {
    const platform = getPlatformFromHostname();
    const adapter = platformAdapters[platform];
    console.log('[LLM-Scraper] Getting messages for platform:', platform);
    
    if (!adapter) {
        console.log('[LLM-Scraper] No adapter found for platform:', platform);
        return [];
    }
    if (!adapter.getMessages) {
        console.log('[LLM-Scraper] No getMessages function in adapter for platform:', platform);
        return [];
    }
    
    try {
        const messages = adapter.getMessages();
        console.log('[LLM-Scraper] Found', messages.length, 'messages:', messages);
        
        // If no messages found, run debug function
        if (messages.length === 0) {
            console.log('[LLM-Scraper] No messages found with current selectors, running debug...');
            debugFindMessages();
        }
        
        return messages;
    } catch (error) {
        console.error('[LLM-Scraper] Error getting messages:', error);
        debugFindMessages();
        return [];
    }
}

function getChatId() {
    const platform = getPlatformFromHostname();
    const adapter = platformAdapters[platform];
    return adapter && adapter.getChatId ? adapter.getChatId() : window.location.pathname;
}

function pasteIntoTextarea(text) {
    const platform = getPlatformFromHostname();
    const adapter = platformAdapters[platform];
    if (adapter && adapter.pasteIntoInput) {
        adapter.pasteIntoInput(text);
    }
}

// ===== STORAGE LOGIC =====
function saveNewChat() {
    console.log('[LLM-Scraper] saveNewChat() called');
    const messages = getChatMessages();
    if (messages.length === 0) {
        console.log('[LLM-Scraper] No messages found, skipping save');
        return;
    }

    const chatId = window.location.pathname;
    const platform = getPlatformFromHostname();
    console.log('[LLM-Scraper] Saving chat with ID:', chatId, 'for platform:', platform);

    chrome.storage.local.get({ savedChats: [] }, (data) => {
        let savedChats = data.savedChats;
        const existingChatIndex = savedChats.findIndex(c => c.chatId === chatId && c.source === platform);
        console.log('[LLM-Scraper] Existing chat index:', existingChatIndex);

        const chatData = {
            chatId,
            source: platform,
            timestamp: Date.now(),
            messages
        };

        if (injectedFromSource) {
            chatData.injectedFrom = injectedFromSource;
            injectedFromSource = null; // Reset after use
            console.log('[LLM-Scraper] Chat marked as injected from:', chatData.injectedFrom);
        }

        if (existingChatIndex === -1) {
            savedChats.push(chatData);
            console.log('[LLM-Scraper] Added new chat, total chats:', savedChats.length);
        } else {
            savedChats[existingChatIndex] = { ...savedChats[existingChatIndex], ...chatData };
            console.log('[LLM-Scraper] Updated existing chat');
        }
        chrome.storage.local.set({ savedChats }, () => {
            console.log('[LLM-Scraper] Chat saved to storage successfully');
        });
    });
}

// ===== MESSAGE LISTENER & OBSERVER =====
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('[LLM-Scraper] Received message:', request);
    if (request.action === 'injectAndTrack') {
        enhancedPasteIntoInput(request.pasteContent).then(() => {
            injectedFromSource = request.sourcePlatform; // e.g., 'claude'
            sendResponse({ status: 'success' }); // Optional
        });
        return true; // Keeps the message port open for async
    }
});

// ===== USER INTERACTION EVENT LISTENERS =====

// Observer to detect new messages and save chat
const chatObserver = new MutationObserver((mutations) => {
    let shouldSave = false;
    
    mutations.forEach((mutation) => {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
            // Check if new message-like elements were added
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    const platform = getPlatformFromHostname();
                    
                    // Platform-specific selectors for detecting new messages
                    const messageSelectors = {
                        claude: '[data-testid="user-message"] p.whitespace-pre-wrap.break-words',
                        chatgpt: 'div.user-message-bubble-color div.whitespace-pre-wrap',
                        perplexity: 'h1.group\\/query.relative.whitespace-pre-line.\\!text-wrap.break-words',
                        bolt: 'div._MarkdownContent_19116_1',
                        lovable: 'div.overflow-wrap-anywhere.bg-secondary',
                        v0: 'div.prose.prose-sm.prose-gray'
                    };
                    
                    const selector = messageSelectors[platform];
                    if (selector && (node.matches && node.matches(selector) || node.querySelector && node.querySelector(selector))) {
                        shouldSave = true;
                    }
                }
            });
        }
    });
    
    if (shouldSave) {
        // Debounce to avoid multiple saves
        clearTimeout(window.chatSaveTimeout);
        window.chatSaveTimeout = setTimeout(() => {
            console.log('[LLM-Scraper] New messages detected, saving chat...');
            saveNewChat();
        }, 1000);
    }
});

// Start observing when the page loads
function startChatObserver() {
    const targetNode = document.body;
    if (targetNode) {
        chatObserver.observe(targetNode, {
            childList: true,
            subtree: true
        });
        console.log('[LLM-Scraper] Chat observer started');
    }
}

// Initialize observer when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startChatObserver);
} else {
    startChatObserver();
}

// Also save chat when page is about to unload
window.addEventListener('beforeunload', () => {
    console.log('[LLM-Scraper] Page unloading, saving chat...');
    saveNewChat();
});

// Save chat periodically (every 30 seconds) as backup
setInterval(() => {
    const messages = getChatMessages();
    if (messages.length > 0) {
        console.log('[LLM-Scraper] Periodic save...');
        saveNewChat();
    }
}, 30000);

// Add manual debug command
window.debugLLMScraper = () => {
    console.log('[LLM-Scraper] Manual debug triggered');
    debugFindMessages();
    const messages = getChatMessages();
    console.log('[LLM-Scraper] Current messages:', messages);
};

// Auto-run debug on load to help identify issues
setTimeout(() => {
    console.log('[LLM-Scraper] Auto-running debug check...');
    const messages = getChatMessages();
    if (messages.length === 0) {
        debugFindMessages();
    }
}, 3000);