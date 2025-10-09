import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import './index.css';

// Utility to safely access Electron's ipcRenderer
const getIpcRenderer = () => window.require?.('electron')?.ipcRenderer;

// --- Utility Functions (equivalent to Lit methods) ---

/**
 * Wraps every word in the given HTML string with a <span data-word> for animation purposes.
 * @param {string} html - The HTML string content.
 * @returns {string} The HTML string with words wrapped in spans.
 */
function wrapWordsInSpans(html) {
    // Note: We rely on the global marked instance and DOMParser being available.
    if (typeof DOMParser === 'undefined') return html;

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const tagsToSkip = ['PRE'];

    function wrap(node) {
        if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() && !tagsToSkip.includes(node.parentNode?.tagName)) {
            // Split by one or more whitespace characters, capturing the separator
            const words = node.textContent.split(/(\s+)/);
            const frag = document.createDocumentFragment();
            words.forEach(word => {
                if (word.trim()) {
                    const span = document.createElement('span');
                    span.setAttribute('data-word', '');
                    span.textContent = word;
                    frag.appendChild(span);
                } else {
                    // Re-add whitespace text nodes
                    frag.appendChild(document.createTextNode(word));
                }
            });
            // Guard against parentNode being null after replacement
            if (node.parentNode) {
                node.parentNode.replaceChild(frag, node);
            }
        } else if (node.nodeType === Node.ELEMENT_NODE && !tagsToSkip.includes(node.tagName)) {
            Array.from(node.childNodes).forEach(wrap);
        }
    }
    Array.from(doc.body.childNodes).forEach(wrap);
    return doc.body.innerHTML;
}

/**
 * Renders Markdown content and prepares it for animation.
 * @param {string} content - The raw markdown content.
 * @returns {string} The HTML string with word spans.
 */
function renderMarkdown(content) {
    if (typeof window !== 'undefined' && window.marked) {
        try {
            window.marked.setOptions({
                breaks: true,
                gfm: true,
                sanitize: false,
            });
            let rendered = window.marked.parse(content);
            // This is the key step: wrapping words for animation
            rendered = wrapWordsInSpans(rendered);
            return rendered;
        } catch (error) {
            console.warn('Error parsing markdown:', error);
            return content;
        }
    }
    console.log('Marked not available, using plain text');
    return content;
}

// --- React Component ---

export const AssistantView = ({
    responses = [],
    currentResponseIndex: propCurrentResponseIndex = -1,
    selectedProfile = 'interview',
    onSendText = () => {},
    shouldAnimateResponse = false,
    onResponseIndexChanged = () => {}, // Event for parent component
    onResponseAnimationComplete = () => {}, // Event for parent component
}) => {
    // State to track internal values from Lit component
    const [savedResponses, setSavedResponses] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem('savedResponses') || '[]');
        } catch (e) {
            return [];
        }
    });

    // We use a ref for DOM manipulation and internal state management
    const responseContainerRef = useRef(null);
    const textInputRef = useRef(null);
    const lastAnimatedWordCountRef = useRef(0);
    const prevResponseContentRef = useRef(null);

    // --- Data & Helpers ---

    const getProfileNames = useMemo(() => {
        return {
            interview: 'Job Interview',
            sales: 'Sales Call',
            meeting: 'Business Meeting',
            presentation: 'Presentation',
            negotiation: 'Negotiation',
            exam: 'Exam Assistant',
        };
    }, []);

    const getCurrentResponse = useMemo(() => {
        return responses.length > 0 && propCurrentResponseIndex >= 0
            ? responses[propCurrentResponseIndex]
            : `Hey, I'm listening to your ${getProfileNames[selectedProfile] || 'session'}?`;
    }, [responses, propCurrentResponseIndex, selectedProfile, getProfileNames]);

    const getResponseCounter = useMemo(() => {
        return responses.length > 0 ? `${propCurrentResponseIndex + 1}/${responses.length}` : '';
    }, [responses, propCurrentResponseIndex]);

    const isResponseSaved = useMemo(() => {
        return savedResponses.some(saved => saved.response === getCurrentResponse);
    }, [savedResponses, getCurrentResponse]);

    // --- Actions & Handlers ---

    const loadFontSize = useCallback(() => {
        const fontSize = localStorage.getItem('fontSize');
        if (fontSize !== null) {
            const fontSizeValue = parseInt(fontSize, 10) || 20;
            document.documentElement.style.setProperty('--response-font-size', `${fontSizeValue}px`);
        }
    }, []);

    const navigateToPreviousResponse = useCallback(() => {
        if (propCurrentResponseIndex > 0) {
            const newIndex = propCurrentResponseIndex - 1;
            onResponseIndexChanged(newIndex); // Notify parent component
        }
    }, [propCurrentResponseIndex, onResponseIndexChanged]);

    const navigateToNextResponse = useCallback(() => {
        if (propCurrentResponseIndex < responses.length - 1) {
            const newIndex = propCurrentResponseIndex + 1;
            onResponseIndexChanged(newIndex); // Notify parent component
        }
    }, [propCurrentResponseIndex, responses.length, onResponseIndexChanged]);

    const scrollResponseBy = useCallback((delta) => {
        const container = responseContainerRef.current;
        if (container) {
            const scrollAmount = container.clientHeight * 0.3;
            container.scrollTop = Math.max(0, container.scrollTop + delta * scrollAmount);
        }
    }, []);
    
    const scrollResponseUp = useCallback(() => scrollResponseBy(-1), [scrollResponseBy]);
    const scrollResponseDown = useCallback(() => scrollResponseBy(1), [scrollResponseBy]);
    
    const handleSendText = useCallback(async () => {
        const input = textInputRef.current;
        if (input && input.value.trim()) {
            const message = input.value.trim();
            input.value = ''; // Clear input
            await onSendText(message);
        }
    }, [onSendText]);

    const handleTextKeydown = useCallback((e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendText();
        }
    }, [handleSendText]);

    const saveCurrentResponse = useCallback(() => {
        if (getCurrentResponse && !isResponseSaved) {
            const newSavedResponses = [
                ...savedResponses,
                {
                    response: getCurrentResponse,
                    timestamp: new Date().toISOString(),
                    profile: selectedProfile,
                },
            ];
            setSavedResponses(newSavedResponses);
            localStorage.setItem('savedResponses', JSON.stringify(newSavedResponses));
        }
    }, [getCurrentResponse, isResponseSaved, savedResponses, selectedProfile]);

    // --- DOM Update and Animation Logic (Replacing Lit's updated/updateResponseContent) ---
    
    const updateResponseContent = useCallback(() => {
        const container = responseContainerRef.current;
        if (!container) {
            console.log('Response container not found');
            return;
        }

        const currentResponse = getCurrentResponse;
        
        // Only re-render if the content has actually changed (essential for performance/state stability)
        if (prevResponseContentRef.current === currentResponse) {
             return;
        }
        prevResponseContentRef.current = currentResponse;


        const renderedResponse = renderMarkdown(currentResponse);
        container.innerHTML = renderedResponse; // Use innerHTML for Markdown content

        const words = container.querySelectorAll('[data-word]');
        
        // Reset word count ref if index changed (start new animation)
        if (lastAnimatedWordCountRef.current === words.length && propCurrentResponseIndex !== -1) {
             lastAnimatedWordCountRef.current = 0;
        }
        
        if (shouldAnimateResponse) {
            // Apply 'visible' class to previously animated words immediately
            for (let i = 0; i < lastAnimatedWordCountRef.current && i < words.length; i++) {
                words[i].classList.add('visible');
            }
            
            // Animate new words
            for (let i = lastAnimatedWordCountRef.current; i < words.length; i++) {
                words[i].classList.remove('visible');
                setTimeout(() => {
                    words[i].classList.add('visible');
                    // Check if this is the last word in the current batch
                    if (i === words.length - 1) {
                        onResponseAnimationComplete();
                    }
                }, (i - lastAnimatedWordCountRef.current) * 100);
            }
            lastAnimatedWordCountRef.current = words.length;
        } else {
            // No animation: show all words immediately
            words.forEach(word => word.classList.add('visible'));
            lastAnimatedWordCountRef.current = words.length;
        }
    }, [getCurrentResponse, shouldAnimateResponse, propCurrentResponseIndex, onResponseAnimationComplete]);

    // Effect for handling content updates (replaces Lit's updated lifecycle)
    useEffect(() => {
        updateResponseContent();
        // Since responses change, we might need to scroll to bottom if it's the latest response
        if (propCurrentResponseIndex === responses.length - 1) {
            // Minor delay to ensure animation has started/completed
            setTimeout(() => {
                const container = responseContainerRef.current;
                if (container) {
                    container.scrollTop = container.scrollHeight;
                }
            }, shouldAnimateResponse ? 300 : 0);
        }
    }, [responses, propCurrentResponseIndex, shouldAnimateResponse, updateResponseContent]);


    // Effect for mounting/unmounting (replaces Lit's connectedCallback/disconnectedCallback)
    useEffect(() => {
        loadFontSize();

        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            // Set up IPC listeners
            ipcRenderer.on('navigate-previous-response', navigateToPreviousResponse);
            ipcRenderer.on('navigate-next-response', navigateToNextResponse);
            ipcRenderer.on('scroll-response-up', scrollResponseUp);
            ipcRenderer.on('scroll-response-down', scrollResponseDown);
        }

        // Cleanup function
        return () => {
            if (ipcRenderer) {
                ipcRenderer.removeListener('navigate-previous-response', navigateToPreviousResponse);
                ipcRenderer.removeListener('navigate-next-response', navigateToNextResponse);
                ipcRenderer.removeListener('scroll-response-up', scrollResponseUp);
                ipcRenderer.removeListener('scroll-response-down', scrollResponseDown);
            }
        };
    }, [navigateToPreviousResponse, navigateToNextResponse, scrollResponseUp, scrollResponseDown, loadFontSize]);


    // --- Render ---

    const responseCounter = getResponseCounter;
    const isSaved = isResponseSaved;

    return (
        <>
            <div className="response-container" id="responseContainer" ref={responseContainerRef}>
                {/* Content is managed imperatively via ref and dangerouslySetInnerHTML */}
            </div>

            <div className="text-input-container">
                <button
                    className="nav-button"
                    onClick={navigateToPreviousResponse}
                    disabled={propCurrentResponseIndex <= 0}
                    title="Previous Response"
                >
                    <svg
                        width="24px"
                        height="24px"
                        strokeWidth="1.7"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        color="#ffffff"
                    >
                        <path d="M15 6L9 12L15 18" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"></path>
                    </svg>
                </button>

                {responses.length > 0 && <span className="response-counter">{responseCounter}</span>}

                <button
                    className={`save-button ${isSaved ? 'saved' : ''}`}
                    onClick={saveCurrentResponse}
                    title={isSaved ? 'Response saved' : 'Save this response'}
                    disabled={!getCurrentResponse}
                >
                    <svg
                        width="24px"
                        height="24px"
                        strokeWidth="1.7"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                    >
                        <path
                            d="M5 20V5C5 3.89543 5.89543 3 7 3H16.1716C16.702 3 17.2107 3.21071 17.5858 3.58579L19.4142 5.41421C19.7893 5.78929 20 6.29799 20 6.82843V20C20 21.1046 19.1046 22 18 22H7C5.89543 22 5 21 5 20Z"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        ></path>
                        <path d="M15 22V13H9V22" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"></path>
                        <path d="M9 3V8H15" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"></path>
                    </svg>
                </button>

                <input
                    type="text"
                    id="textInput"
                    ref={textInputRef}
                    placeholder="Type a message to the AI..."
                    onKeyDown={handleTextKeydown}
                />

                <button
                    className="nav-button"
                    onClick={navigateToNextResponse}
                    disabled={propCurrentResponseIndex >= responses.length - 1}
                    title="Next Response"
                >
                    <svg
                        width="24px"
                        height="24px"
                        strokeWidth="1.7"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        color="#ffffff"
                    >
                        <path d="M9 6L15 12L9 18" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"></path>
                    </svg>
                </button>
            </div>
        </>
    );
};
