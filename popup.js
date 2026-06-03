// ===== GLOBAL STATE =====
let currentPlatform = 'recent';
let selectedChatId = null; // Track by chatId + source instead of array index
let detectedPlatform = null;
let isDarkMode = false;
let chats = [];

// ===== UTILITY FUNCTIONS =====
function formatTimestamp(date) {
    const now = new Date();
    const diff = now - date;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${hours}h ago`;
    if (hours < 48) return 'Yesterday';
    return date.toLocaleDateString();
}

function getPlatformName(platform) {
    const platformNames = {
        'chatgpt': 'ChatGPT',
        'claude': 'Claude',
        'perplexity': 'Perplexity',
        'bolt': 'Bolt',
        'lovable': 'Lovable',
        'v0': 'v0'
    };
    return platformNames[platform] || platform;
}

function getChatIdentifier(chat) {
    return `${chat.chatId}-${chat.source}`;
}

const PLATFORM_COLORS = {
    chatgpt: '#16ac86',
    claude: '#d87a5a',
    perplexity: '#31b8c6',
    lovable: '#ec54a3',
    v0: '#000',
    bolt: '#000'
};

function getPlatformColor(platform) {
    return PLATFORM_COLORS[platform] || '#3b82f6';
}

// ===== RENDER FUNCTIONS =====
function renderChats() {
    const container = document.getElementById('chatContainer');
    const emptyState = document.getElementById('emptyState');
    
    // Filter chats based on current platform
    let chatsToShow = chats;
    if (currentPlatform !== 'recent') {
        chatsToShow = chats.filter(chat => chat.source === currentPlatform);
    }
    
    // Show empty state if no chats
    if (chatsToShow.length === 0) {
        container.innerHTML = '';
        emptyState.style.display = 'block';
        return;
    }
    
    emptyState.style.display = 'none';
    
    // Sort by timestamp (newest first)
    chatsToShow.sort((a, b) => b.timestamp - a.timestamp);
    
    // Generate HTML for chat cards
    container.innerHTML = chatsToShow.map((chat) => {
        const chatId = getChatIdentifier(chat);
        const isSelected = selectedChatId === chatId;
        const outlineColor = isSelected ? getPlatformColor(chat.source) : '';
        const btnColor = detectedPlatform ? getPlatformColor(detectedPlatform) : '#3b82f6';

        return `
            <div class="chat-box ${isSelected ? 'selected' : ''}" data-chat-id="${chatId}" style="${isSelected ? `border-color: ${outlineColor};` : ''}">
                ${chat.injectedFrom ? `<div class="injected-from-banner">HAS A CHAT SCRAPED FROM ${getPlatformName(chat.injectedFrom).toUpperCase()}</div>` : ''}
                <div class="chat-header">
                    <div class="user-name">${chat.userName || 'user'}</div>
                    <div class="platform-source">${getPlatformName(chat.source)}</div>
                </div>
                <div class="messages">
                    ${chat.messages.slice(0, 3).map(msg => {
                        return `<div class="message">You: ${msg.text}</div>`;
                    }).join('')}
                    ${chat.messages.length > 3 ? '<div class="message">...</div>' : ''}
                </div>
                <div class="timestamp">${formatTimestamp(new Date(chat.timestamp))}</div>
                ${isSelected && detectedPlatform ? `<button class="mini-inject-btn" data-mini-inject style="background:${btnColor};">Send to ${getPlatformName(detectedPlatform)}</button>` : ''}
            </div>
        `;
    }).join('');
    
    // Add click event listeners to chat boxes
    container.querySelectorAll('.chat-box').forEach(chatBox => {
        chatBox.addEventListener('click', () => {
            const chatId = chatBox.dataset.chatId;
            selectChat(chatId);
        });
    });
    // Add event listener for mini-inject button
    container.querySelectorAll('.mini-inject-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            injectToDetectedPlatform();
        });
    });
}

function updateDetectionBanner() {
    const textEl = document.getElementById('detectionText');
    const btnEl = document.getElementById('injectBtn');
    const btnColor = detectedPlatform ? getPlatformColor(detectedPlatform) : '#3b82f6';
    
    if (selectedChatId !== null && detectedPlatform) {
        textEl.innerHTML = `${getPlatformName(detectedPlatform)} is open <span class="status-dot"></span>`;
        textEl.classList.remove('placeholder');
        btnEl.textContent = `Send to ${getPlatformName(detectedPlatform)}`;
        btnEl.disabled = false;
        btnEl.style.background = btnColor;
    } else {
        textEl.textContent = 'Select a chat from below to inject';
        textEl.classList.add('placeholder');
        btnEl.textContent = 'Select Chat';
        btnEl.disabled = true;
        btnEl.style.background = '#3b82f6';
    }
}

// ===== EVENT HANDLERS =====
function selectChat(chatId) {
    selectedChatId = selectedChatId === chatId ? null : chatId;
    renderChats();
    updateDetectionBanner();
}

function injectToDetectedPlatform() {
    if (selectedChatId === null || !detectedPlatform) return;
    
    // Find the selected chat by its identifier
    const selectedChat = chats.find(chat => getChatIdentifier(chat) === selectedChatId);
    if (!selectedChat) return;
    
    // Use the extension's existing send logic
    const urlPatterns = {
        claude: '*://claude.ai/*',
        chatgpt: '*://chatgpt.com/*',
        bolt: '*://bolt.new/*',
        lovable: '*://lovable.dev/*',
        v0: '*://v0.dev/*',
        perplexity: '*://*.perplexity.ai/*'
    };

    const pattern = urlPatterns[detectedPlatform];
    if (!pattern) {
        alert(`No pattern found for ${detectedPlatform}`);
        return;
    }

    chrome.tabs.query({ url: pattern, active: true, currentWindow: true }, (tabs) => {
        if (tabs.length > 0) {
            // 1. Format the conversation into a simple string for pasting.
            const pasteContent = selectedChat.messages
                .map(msg => `${msg.role === 'assistant' ? 'AI' : 'You'}: ${msg.text}`)
                .join('\n\n');

            // 2. Send a clear, simple message to the content script.
            const message = {
                action: 'injectAndTrack',
                pasteContent: pasteContent,
                sourcePlatform: selectedChat.source // e.g., 'chatgpt'
            };
            
            chrome.tabs.sendMessage(tabs[0].id, message);
            
            // Show success feedback
            const btnEl = document.getElementById('injectBtn');
            const originalText = btnEl.textContent;
            
            btnEl.textContent = 'Sent! ✓';
            btnEl.style.background = '#10b981';
            
            setTimeout(() => {
                btnEl.textContent = originalText;
                btnEl.style.background = getPlatformColor(detectedPlatform);
            }, 2000);
        } else {
            alert(`No ${getPlatformName(detectedPlatform)} tab open!`);
        }
    });
}

function toggleTheme() {
    isDarkMode = !isDarkMode;
    const body = document.body;
    const toggle = document.getElementById('themeToggle');
    
    if (isDarkMode) {
        body.classList.add('dark');
        toggle.textContent = '☀️';
    } else {
        body.classList.remove('dark');
        toggle.textContent = '🌙';
    }
    
    // Save theme preference
    localStorage.setItem('llm-theme', isDarkMode ? 'dark' : 'light');
}

// ===== PLATFORM DETECTION =====
async function detectLLMTab() {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!activeTab) {
        detectedPlatform = null;
        updateDetectionBanner();
        return;
    }

    if (activeTab.url && activeTab.url.includes('claude.ai')) {
        detectedPlatform = 'claude';
    } else if (activeTab.url && (activeTab.url.includes('chatgpt.com') || activeTab.url.includes('chat.openai.com'))) {
        detectedPlatform = 'chatgpt';
    } else if (activeTab.url && activeTab.url.includes('bolt.new')) {
        detectedPlatform = 'bolt';
    } else if (activeTab.url && activeTab.url.includes('lovable.dev')) {
        detectedPlatform = 'lovable';
    } else if (activeTab.url && activeTab.url.includes('v0.dev')) {
        detectedPlatform = 'v0';
    } else if (activeTab.url && (activeTab.url.includes('perplexity.ai'))) {
        detectedPlatform = 'perplexity';
    } else {
        detectedPlatform = null;
    }

    updateDetectionBanner();
}

// ===== INITIALIZATION =====
function initializeApp() {
    // Load theme preference
    const savedTheme = localStorage.getItem('llm-theme');
    if (savedTheme === 'dark') {
        isDarkMode = true;
        document.body.classList.add('dark');
        document.getElementById('themeToggle').textContent = '☀️';
    }
    
    // Load chats from storage
    chrome.storage.local.get({ savedChats: [] }, (data) => {
        chats = data.savedChats.slice().reverse(); // show latest first
        renderChats();
    });
    
    // Set up platform icon click handlers
    document.querySelectorAll('.platform-icon').forEach(icon => {
        icon.addEventListener('click', () => {
            // Remove active class from all icons
            document.querySelectorAll('.platform-icon').forEach(i => i.classList.remove('active'));
            
            // Add active class to clicked icon
            icon.classList.add('active');
            
            // Update current platform and reset selection
            currentPlatform = icon.dataset.platform;
            selectedChatId = null;
            
            // Re-render
            renderChats();
            updateDetectionBanner();
        });
    });

    // Set up button click handlers
    document.getElementById('injectBtn').addEventListener('click', injectToDetectedPlatform);
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);

    // Initial platform detection
    detectLLMTab();
    
    // Re-detect when popup regains focus
    window.addEventListener('focus', detectLLMTab);
}

// Start the app when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeApp);
