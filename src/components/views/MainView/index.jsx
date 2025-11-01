import React, { useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import './index.css';

// Placeholder utilities for Electron context and external functions
const resizeLayout = () => {
    console.log('MainView: resizeLayout called.');
};
const getIpcRenderer = () => window.electron?.ipcRenderer;

// --- Platform Detection ---
const isMacPlatform = () => navigator.platform.toUpperCase().includes('MAC');

// --- Local Storage Helpers ---
const storage = {
    getApiKey: () => localStorage.getItem('apiKey') || '',
    setApiKey: (value) => localStorage.setItem('apiKey', value),
    getLayoutMode: () => localStorage.getItem('layoutMode'),
    clearOnboarding: () => localStorage.removeItem('onboardingCompleted'),
};

// --- Icon Components ---
const CmdIcon = () => (
    <svg width="14px" height="14px" viewBox="0 0 24 24" strokeWidth="2" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M9 6V18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M15 6V18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path
    d="M9 6C9 4.34315 7.65685 3 6 3C4.34315 3 3 4.34315 3 6C3 7.65685 4.34315 9 6 9H18C19.6569 9 21 7.65685 21 6C21 4.34315 19.6569 3 18 3C16.3431 3 15 4.34315 15 6"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    <path
    d="M9 18C9 19.6569 7.65685 21 6 21C4.34315 21 3 19.6569 3 18C3 16.3431 4.34315 15 6 15H18C19.6569 15 21 16.3431 21 18C21 19.6569 19.6569 21 18 21C16.3431 21 15 19.6569 15 18"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    </svg>
);

const EnterIcon = () => (
    <svg width="14px" height="14px" strokeWidth="2" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path
    d="M10.25 19.25L6.75 15.75L10.25 12.25"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    <path
    d="M6.75 15.75H12.75C14.9591 15.75 16.75 13.9591 16.75 11.75V4.75"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    </svg>
);

// --- Start Button Component ---
const StartButtonContent = () => {
    const isMac = isMacPlatform();

    return (
        <>
        Start Session{' '}
        <span className="shortcut-icons">
        {isMac ? (
            <>
            <CmdIcon />
            <EnterIcon />
            </>
        ) : (
            <>
            Ctrl
            <EnterIcon />
            </>
        )}
        </span>
        </>
    );
};

// --- Custom Hooks ---
const useIpcInitializing = (onLayoutModeChange) => {
    const [isInitializing, setIsInitializing] = useState(false);

    useEffect(() => {
        const ipcRenderer = getIpcRenderer();

        const handleInitializingUpdate = (event, initializingStatus) => {
            setIsInitializing(initializingStatus);
        };

        ipcRenderer?.on('session-initializing', handleInitializingUpdate);

        return () => {
            ipcRenderer?.removeListener('session-initializing', handleInitializingUpdate);
        };
    }, []);

    return isInitializing;
};

const useLayoutSetup = (onLayoutModeChange) => {
    useEffect(() => {
        const savedLayoutMode = storage.getLayoutMode();
        if (savedLayoutMode && savedLayoutMode !== 'normal') {
            onLayoutModeChange(savedLayoutMode);
        }
        resizeLayout();
    }, [onLayoutModeChange]);
};

const useKeyboardShortcut = (callback, isEnabled) => {
    useEffect(() => {
        const handleKeydown = (e) => {
            if (!isEnabled) return;

            const isMac = isMacPlatform();
            const isStartShortcut = isMac
            ? e.metaKey && e.key === 'Enter'
            : e.ctrlKey && e.key === 'Enter';

    if (isStartShortcut) {
        e.preventDefault();
        callback();
    }
        };

        document.addEventListener('keydown', handleKeydown);
        return () => document.removeEventListener('keydown', handleKeydown);
    }, [callback, isEnabled]);
};

const useApiKeyError = () => {
    const [showApiKeyError, setShowApiKeyError] = useState(false);

    const triggerError = useCallback(() => {
        setShowApiKeyError(true);
        setTimeout(() => setShowApiKeyError(false), 1000);
    }, []);

    const clearError = useCallback(() => {
        setShowApiKeyError(false);
    }, []);

    return { showApiKeyError, triggerError, clearError };
};

// --- Main Component ---
export const MainView = forwardRef(({
    onStart = () => {},
                                    onAPIKeyHelp = () => {},
                                    onLayoutModeChange = () => {},
                                    isInitializing: propIsInitializing = false,
}, ref) => {
    const [isInitializing, setIsInitializing] = useState(propIsInitializing);
    const { showApiKeyError, triggerError, clearError } = useApiKeyError();

    // IPC and layout setup
    const ipcIsInitializing = useIpcInitializing();
    useLayoutSetup(onLayoutModeChange);

    // Sync prop changes
    useEffect(() => {
        setIsInitializing(propIsInitializing);
    }, [propIsInitializing]);

    // Sync IPC initializing state
    useEffect(() => {
        setIsInitializing(ipcIsInitializing);
    }, [ipcIsInitializing]);

    // Expose imperative method
    useImperativeHandle(ref, () => ({
        triggerApiKeyError: triggerError
    }), [triggerError]);

    // Event handlers
    const handleInput = useCallback((e) => {
        storage.setApiKey(e.target.value);
        if (showApiKeyError) {
            clearError();
        }
    }, [showApiKeyError, clearError]);

    const handleStartClick = useCallback(() => {
        if (!isInitializing) {
            onStart();
        }
    }, [isInitializing, onStart]);

    const handleResetOnboarding = useCallback(() => {
        storage.clearOnboarding();
        window.location.reload();
    }, []);

    // Keyboard shortcut
    useKeyboardShortcut(handleStartClick, !isInitializing);

    return (
        <div className="main-view-container">
        <div className="welcome">Welcome</div>

        <div className="input-group">
        <input
        type="password"
        placeholder="Enter your Gemini API Key"
        defaultValue={storage.getApiKey()}
        onInput={handleInput}
        className={showApiKeyError ? 'api-key-error' : ''}
        />
        <button
        onClick={handleStartClick}
        className={`start-button ${isInitializing ? 'initializing' : ''}`}
        >
        <StartButtonContent />
        </button>
        </div>

        <p className="description">
        Don't have an API key?{' '}
        <span onClick={onAPIKeyHelp} className="link">
        get one here
        </span>
        </p>
        </div>
    );
});
