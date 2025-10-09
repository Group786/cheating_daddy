import React, { useState, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import './index.css';

// Placeholder utilities for Electron context and external functions
const resizeLayout = () => {
    // Assuming the main app handles window sizing
    console.log('MainView: resizeLayout called.');
};
const getIpcRenderer = () => window.electron?.ipcRenderer;

// We use forwardRef and useImperativeHandle to expose the triggerApiKeyError method, 
// mimicking the LitElement class method being called externally.
export const MainView = forwardRef(({
    onStart = () => {},
    onAPIKeyHelp = () => {},
    onLayoutModeChange = () => {},
    isInitializing: propIsInitializing = false, // Prop from parent (CheatingDaddyApp)
}, ref) => {
    const [isInitializing, setIsInitializing] = useState(propIsInitializing);
    const [showApiKeyError, setShowApiKeyError] = useState(false);
    
    // --- Lifecycle and IPC Setup ---

    useEffect(() => {
        const ipcRenderer = getIpcRenderer();

        // 1. IPC Listener: Update initializing state
        const handleInitializingUpdate = (event, initializingStatus) => {
            setIsInitializing(initializingStatus);
        };

        ipcRenderer?.on('session-initializing', handleInitializingUpdate);

        // 2. Initial setup: Load layout mode and resize window
        const loadLayoutMode = () => {
            const savedLayoutMode = localStorage.getItem('layoutMode');
            if (savedLayoutMode && savedLayoutMode !== 'normal') {
                onLayoutModeChange(savedLayoutMode);
            }
        };

        loadLayoutMode();
        resizeLayout();

        // 3. Cleanup
        return () => {
            ipcRenderer?.removeListener('session-initializing', handleInitializingUpdate);
        };
    }, [onLayoutModeChange]);
    
    // Update internal isInitializing state when prop changes from parent
    useEffect(() => {
        setIsInitializing(propIsInitializing);
    }, [propIsInitializing]);


    // --- Exposed Imperative Method (Used by CheatingDaddyApp) ---

    // Expose method to parent component via ref
    useImperativeHandle(ref, () => ({
        triggerApiKeyError: () => {
            setShowApiKeyError(true);
            // Remove the error class after 1 second
            setTimeout(() => {
                setShowApiKeyError(false);
            }, 1000);
        }
    }));


    // --- Event Handlers ---
    
    const handleInput = useCallback((e) => {
        localStorage.setItem('apiKey', e.target.value);
        // Clear error state when user starts typing
        if (showApiKeyError) {
            setShowApiKeyError(false);
        }
    }, [showApiKeyError]);
    
    const handleStartClick = useCallback(() => {
        if (isInitializing) {
            return;
        }
        onStart();
    }, [isInitializing, onStart]);

    const handleAPIKeyHelpClick = useCallback(() => {
        onAPIKeyHelp();
    }, [onAPIKeyHelp]);

    const handleResetOnboarding = useCallback(() => {
        localStorage.removeItem('onboardingCompleted');
        // Refresh the page to trigger onboarding
        window.location.reload();
    }, []);

    // Handle global keyboard shortcut (Ctrl+Enter / Cmd+Enter)
    useEffect(() => {
        const handleKeydown = (e) => {
            const isMac = navigator.platform.toUpperCase().includes('MAC');
            const isStartShortcut = isMac ? e.metaKey && e.key === 'Enter' : e.ctrlKey && e.key === 'Enter';

            if (isStartShortcut) {
                e.preventDefault();
                handleStartClick();
            }
        };

        document.addEventListener('keydown', handleKeydown);
        return () => {
            document.removeEventListener('keydown', handleKeydown);
        };
    }, [handleStartClick]);


    // --- Render Helpers ---

    const getStartButtonContent = () => {
        const isMac = navigator.platform.toUpperCase().includes('MAC');

        const cmdIcon = (
            <svg width="14px" height="14px" viewBox="0 0 24 24" strokeWidth="2" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M9 6V18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
                <path d="M15 6V18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
                <path
                    d="M9 6C9 4.34315 7.65685 3 6 3C4.34315 3 3 4.34315 3 6C3 7.65685 4.34315 9 6 9H18C19.6569 9 21 7.65685 21 6C21 4.34315 19.6569 3 18 3C16.3431 3 15 4.34315 15 6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                ></path>
                <path
                    d="M9 18C9 19.6569 7.65685 21 6 21C4.34315 21 3 19.6569 3 18C3 16.3431 4.34315 15 6 15H18C19.6569 15 21 16.3431 21 18C21 19.6569 19.6569 21 18 21C16.3431 21 15 19.6569 15 18"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                ></path>
            </svg>
        );

        const enterIcon = (
            <svg width="14px" height="14px" strokeWidth="2" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path
                    d="M10.25 19.25L6.75 15.75L10.25 12.25"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                ></path>
                <path
                    d="M6.75 15.75H12.75C14.9591 15.75 16.75 13.9591 16.75 11.75V4.75"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                ></path>
            </svg>
        );

        if (isMac) {
            return <>Start Session <span className="shortcut-icons">{cmdIcon}{enterIcon}</span></>;
        } else {
            return <>Start Session <span className="shortcut-icons">Ctrl{enterIcon}</span></>;
        }
    };


    // --- Main Render ---
    return (
        <div className="main-view-container"> {/* Added a wrapper class matching the host CSS */}
            <div className="welcome">Welcome</div>

            <div className="input-group">
                <input
                    type="password"
                    placeholder="Enter your Gemini API Key"
                    defaultValue={localStorage.getItem('apiKey') || ''}
                    onInput={handleInput}
                    className={showApiKeyError ? 'api-key-error' : ''}
                />
                <button onClick={handleStartClick} className={`start-button ${isInitializing ? 'initializing' : ''}`}>
                    {getStartButtonContent()}
                </button>
            </div>
            <p className="description">
                Don't have an API key?
                <span onClick={handleAPIKeyHelpClick} className="link">get one here</span>
            </p>
        </div>
    );
});
