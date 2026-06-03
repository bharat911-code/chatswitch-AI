// utils.js
// Shared utility functions for LLM chat extension

/**
 * Returns a string identifier for the current platform based on the hostname.
 */
export function getPlatformIdentifier() {
    if (window.location.hostname.includes('chatgpt.com') || window.location.hostname.includes('chat.openai.com')) return 'chatgpt';
    if (window.location.hostname.includes('claude.ai')) return 'claude';
    if (window.location.hostname.includes('perplexity.ai')) return 'perplexity';
    if (window.location.hostname.includes('bolt.new')) return 'bolt';
    if (window.location.hostname.includes('lovable.dev')) return 'lovable';
    if (window.location.hostname.includes('v0.dev')) return 'v0';
    return 'unknown';
}
