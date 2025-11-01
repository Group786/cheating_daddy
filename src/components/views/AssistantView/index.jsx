import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import './index.css';

// --- Utilities ---
const getIpcRenderer = () => window.require?.('electron')?.ipcRenderer;

// --- Constants ---
const PROFILE_NAMES = {
    interview: 'Job Interview',
    sales: 'Sales Call',
    meeting: 'Business Meeting',
    presentation: 'Presentation',
    negotiation: 'Negotiation',
    exam: 'Exam Assistant',
};

const ANIMATION_DELAY_MS = 100;
const SCROLL_AMOUNT_RATIO = 0.3;
const AUTO_SCROLL_DELAY_MS = 300;

const TAGS_TO_SKIP = ['PRE'];

// --- Storage Helpers ---
const storage = {
    getSavedResponses: () => {
        try {
            return JSON.parse(localStorage.getItem('savedResponses') || '[]');
        } catch (e) {
            return [];
        }
    },
    setSavedResponses: (responses) => {
        localStorage.setItem('savedResponses', JSON.stringify(responses));
    },
    getFontSize: () => {
        const fontSize = localStorage.getItem('fontSize');
        return fontSize !== null ? parseInt(fontSize, 10) || 20 : 20;
    },
};

// --- Markdown & Word Wrapping ---
const shouldWrapNode = (node) => {
    return (
        node.nodeType === Node.TEXT_NODE &&
        node.textContent.trim() &&
        !TAGS_TO_SKIP.includes(node.parentNode?.tagName)
    );
};

const createWordSpan = (word) => {
    const span = document.createElement('span');
    span.setAttribute('data-word', '');
    span.textContent = word;
    return span;
};

const wrapTextNode = (node) => {
    const words = node.textContent.split(/(\s+)/);
    const frag = document.createDocumentFragment();

    words.forEach(word => {
        if (word.trim()) {
            frag.appendChild(createWordSpan(word));
        } else {
            frag.appendChild(document.createTextNode(word));
        }
    });

    if (node.parentNode) {
        node.parentNode.replaceChild(frag, node);
    }
};

const wrapWordsRecursive = (node) => {
    if (shouldWrapNode(node)) {
        wrapTextNode(node);
    } else if (node.nodeType === Node.ELEMENT_NODE && !TAGS_TO_SKIP.includes(node.tagName)) {
        Array.from(node.childNodes).forEach(wrapWordsRecursive);
    }
};

const wrapWordsInSpans = (html) => {
    if (typeof DOMParser === 'undefined') return html;

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    Array.from(doc.body.childNodes).forEach(wrapWordsRecursive);

    return doc.body.innerHTML;
};

const renderMarkdown = (content) => {
    if (typeof window !== 'undefined' && window.marked) {
        try {
            window.marked.setOptions({
                breaks: true,
                gfm: true,
                sanitize: false,
            });
            const rendered = window.marked.parse(content);
            return wrapWordsInSpans(rendered);
        } catch (error) {
            console.warn('Error parsing markdown:', error);
            return content;
        }
    }
    console.log('Marked not available, using plain text');
    return content;
};

// --- Animation Helpers ---
const applyVisibleClass = (words, count) => {
    for (let i = 0; i < count && i < words.length; i++) {
        words[i].classList.add('visible');
    }
};

const animateWords = (words, startIndex, onComplete) => {
    for (let i = startIndex; i < words.length; i++) {
        words[i].classList.remove('visible');
        setTimeout(() => {
            words[i].classList.add('visible');
            if (i === words.length - 1) {
                onComplete();
            }
        }, (i - startIndex) * ANIMATION_DELAY_MS);
    }
};

const showAllWords = (words) => {
    words.forEach(word => word.classList.add('visible'));
};

// --- DOM Helpers ---
const setFontSize = (size) => {
    document.documentElement.style.setProperty('--response-font-size', `${size}px`);
};

const scrollToBottom = (container, animated) => {
    setTimeout(() => {
        if (container) {
            container.scrollTop = container.scrollHeight;
        }
    }, animated ? AUTO_SCROLL_DELAY_MS : 0);
};

// --- Response Helpers ---
const getDefaultResponse = (profile) => {
    return `Hey, I'm listening to your ${PROFILE_NAMES[profile] || 'session'}?`;
};

const isValidResponseIndex = (index) => {
    return index >= 0;
};

// --- Icon Components ---
const PreviousIcon = () => (
    <svg
    width="24px"
    height="24px"
    strokeWidth="1.7"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    color="#ffffff"
    >
    <path
    d="M15 6L9 12L15 18"
    stroke="#ffffff"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    </svg>
);

const NextIcon = () => (
    <svg
    width="24px"
    height="24px"
    strokeWidth="1.7"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    color="#ffffff"
    >
    <path
    d="M9 6L15 12L9 18"
    stroke="#ffffff"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    </svg>
);

const SaveIcon = () => (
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
    />
    <path
    d="M15 22V13H9V22"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    <path
    d="M9 3V8H15"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    </svg>
);

// --- UI Components ---
const NavigationButton = ({ onClick, disabled, title, children }) => (
    <button
    className="nav-button"
    onClick={onClick}
    disabled={disabled}
    title={title}
    >
    {children}
    </button>
);

const SaveButton = ({ onClick, isSaved, disabled }) => (
    <button
    className={`save-button ${isSaved ? 'saved' : ''}`}
    onClick={onClick}
    title={isSaved ? 'Response saved' : 'Save this response'}
    disabled={disabled}
    >
    <SaveIcon />
    </button>
);

const ResponseCounter = ({ current, total }) => {
    if (total === 0) return null;
    return <span className="response-counter">{current + 1}/{total}</span>;
};

const TextInput = ({ inputRef, onKeyDown, placeholder = "Type a message to the AI..." }) => (
    <input
    type="text"
    id="textInput"
    ref={inputRef}
    placeholder={placeholder}
    onKeyDown={onKeyDown}
    />
);

// --- Custom Hooks ---
const useResponseContent = (responses, currentIndex, profile) => {
    return useMemo(() => {
        if (responses.length > 0 && isValidResponseIndex(currentIndex)) {
            return responses[currentIndex];
        }
        return getDefaultResponse(profile);
    }, [responses, currentIndex, profile]);
};

const useResponseCounter = (total, currentIndex) => {
    return useMemo(() => {
        return total > 0 ? { current: currentIndex, total } : null;
    }, [total, currentIndex]);
};

const useSavedResponses = () => {
    const [savedResponses, setSavedResponses] = useState(storage.getSavedResponses);

    const isResponseSaved = useCallback((response) => {
        return savedResponses.some(saved => saved.response === response);
    }, [savedResponses]);

    const saveResponse = useCallback((response, profile) => {
        const newSaved = [
            ...savedResponses,
            {
                response,
                timestamp: new Date().toISOString(),
                                     profile,
            },
        ];
        setSavedResponses(newSaved);
        storage.setSavedResponses(newSaved);
    }, [savedResponses]);

    return { savedResponses, isResponseSaved, saveResponse };
};

const useResponseAnimation = (
    container,
    content,
    shouldAnimate,
    currentIndex,
    onComplete
) => {
    const lastAnimatedCountRef = useRef(0);
    const prevContentRef = useRef(null);

    const updateContent = useCallback(() => {
        if (!container) return;

        // Prevent unnecessary re-renders
        if (prevContentRef.current === content) return;
        prevContentRef.current = content;

        const renderedContent = renderMarkdown(content);
        container.innerHTML = renderedContent;

        const words = container.querySelectorAll('[data-word]');

        // Reset animation count for new response
        if (lastAnimatedCountRef.current === words.length && currentIndex !== -1) {
            lastAnimatedCountRef.current = 0;
        }

        if (shouldAnimate) {
            applyVisibleClass(words, lastAnimatedCountRef.current);
            animateWords(words, lastAnimatedCountRef.current, onComplete);
            lastAnimatedCountRef.current = words.length;
        } else {
            showAllWords(words);
            lastAnimatedCountRef.current = words.length;
        }
    }, [container, content, shouldAnimate, currentIndex, onComplete]);

    return updateContent;
};

const useScrollToBottom = (container, shouldScroll, isLatest, isAnimated) => {
    useEffect(() => {
        if (shouldScroll && isLatest) {
            scrollToBottom(container, isAnimated);
        }
    }, [container, shouldScroll, isLatest, isAnimated]);
};

const useIpcListeners = (handlers) => {
    useEffect(() => {
        const ipcRenderer = getIpcRenderer();
        if (!ipcRenderer) return;

        const listeners = [
            ['navigate-previous-response', handlers.onPrevious],
            ['navigate-next-response', handlers.onNext],
            ['scroll-response-up', handlers.onScrollUp],
            ['scroll-response-down', handlers.onScrollDown],
        ];

        listeners.forEach(([event, handler]) => {
            ipcRenderer.on(event, handler);
        });

        return () => {
            listeners.forEach(([event, handler]) => {
                ipcRenderer.removeListener(event, handler);
            });
        };
    }, [handlers]);
};

// --- Main Component ---
export const AssistantView = ({
    responses = [],
    currentResponseIndex = -1,
    selectedProfile = 'interview',
    onSendText = () => {},
                              shouldAnimateResponse = false,
                              onResponseIndexChanged = () => {},
                              onResponseAnimationComplete = () => {},
}) => {
    const responseContainerRef = useRef(null);
    const textInputRef = useRef(null);

    const { savedResponses, isResponseSaved, saveResponse } = useSavedResponses();
    const currentResponse = useResponseContent(responses, currentResponseIndex, selectedProfile);
    const responseCounter = useResponseCounter(responses.length, currentResponseIndex);

    // --- Navigation Handlers ---
    const navigateToPreviousResponse = useCallback(() => {
        if (currentResponseIndex > 0) {
            onResponseIndexChanged(currentResponseIndex - 1);
        }
    }, [currentResponseIndex, onResponseIndexChanged]);

    const navigateToNextResponse = useCallback(() => {
        if (currentResponseIndex < responses.length - 1) {
            onResponseIndexChanged(currentResponseIndex + 1);
        }
    }, [currentResponseIndex, responses.length, onResponseIndexChanged]);

    // --- Scroll Handlers ---
    const scrollResponseBy = useCallback((delta) => {
        const container = responseContainerRef.current;
        if (container) {
            const scrollAmount = container.clientHeight * SCROLL_AMOUNT_RATIO;
            container.scrollTop = Math.max(0, container.scrollTop + delta * scrollAmount);
        }
    }, []);

    const scrollResponseUp = useCallback(() => scrollResponseBy(-1), [scrollResponseBy]);
    const scrollResponseDown = useCallback(() => scrollResponseBy(1), [scrollResponseBy]);

    // --- Text Input Handlers ---
    const handleSendText = useCallback(async () => {
        const input = textInputRef.current;
        if (input && input.value.trim()) {
            const message = input.value.trim();
            input.value = '';
            await onSendText(message);
        }
    }, [onSendText]);

    const handleTextKeydown = useCallback((e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendText();
        }
    }, [handleSendText]);

    // --- Save Handler ---
    const handleSaveResponse = useCallback(() => {
        if (currentResponse && !isResponseSaved(currentResponse)) {
            saveResponse(currentResponse, selectedProfile);
        }
    }, [currentResponse, isResponseSaved, saveResponse, selectedProfile]);

    // --- Animation & Content Updates ---
    const updateContent = useResponseAnimation(
        responseContainerRef.current,
        currentResponse,
        shouldAnimateResponse,
        currentResponseIndex,
        onResponseAnimationComplete
    );

    useEffect(() => {
        updateContent();
    }, [updateContent]);

    useScrollToBottom(
        responseContainerRef.current,
        true,
        currentResponseIndex === responses.length - 1,
        shouldAnimateResponse
    );

    // --- IPC Setup ---
    useIpcListeners({
        onPrevious: navigateToPreviousResponse,
        onNext: navigateToNextResponse,
        onScrollUp: scrollResponseUp,
        onScrollDown: scrollResponseDown,
    });

    // --- Font Size Setup ---
    useEffect(() => {
        setFontSize(storage.getFontSize());
    }, []);

    // --- Render ---
    const isSaved = isResponseSaved(currentResponse);

    return (
        <>
        <div
        className="response-container"
        id="responseContainer"
        ref={responseContainerRef}
        />

        <div className="text-input-container">
        <NavigationButton
        onClick={navigateToPreviousResponse}
        disabled={currentResponseIndex <= 0}
        title="Previous Response"
        >
        <PreviousIcon />
        </NavigationButton>

        {responseCounter && (
            <ResponseCounter
            current={responseCounter.current}
            total={responseCounter.total}
            />
        )}

        <SaveButton
        onClick={handleSaveResponse}
        isSaved={isSaved}
        disabled={!currentResponse}
        />

        <TextInput
        inputRef={textInputRef}
        onKeyDown={handleTextKeydown}
        />

        <NavigationButton
        onClick={navigateToNextResponse}
        disabled={currentResponseIndex >= responses.length - 1}
        title="Next Response"
        >
        <NextIcon />
        </NavigationButton>
        </div>
        </>
    );
};
