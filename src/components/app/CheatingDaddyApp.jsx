import React, { useState, useEffect, useCallback, useRef } from 'react';
import './CheatingDaddyApp.css'; // For the component styles
import { cheddar } from "../../utils/renderer-module"; 

// Assume these are the React counterparts of the Lit components
import { AppHeader } from './AppHeader';
import { MainView } from '../views/MainView';
import { CustomizeView } from '../views/CustomizeView';
import { HelpView } from '../views/HelpView';
import { HistoryView } from '../views/HistoryView';
import { AssistantView } from '../views/AssistantView';
import { OnboardingView } from '../views/OnboardingView';
import { AdvancedView } from '../views/AdvancedView';

// Utility to safely access Electron's ipcRenderer
const getIpcRenderer = () => window.require?.('electron')?.ipcRenderer;

// --- State Initialization Helper ---
const initializeState = () => ({
    // Initial view: 'onboarding' if not completed, else 'main'
    currentView: localStorage.getItem('onboardingCompleted') ? 'main' : 'onboarding',
    statusText: '',
    startTime: null,
    isRecording: false,
    sessionActive: false,
    selectedProfile: localStorage.getItem('selectedProfile') || 'interview',
    selectedLanguage: localStorage.getItem('selectedLanguage') || 'en-US',
    responses: [],
    currentResponseIndex: -1,
    selectedScreenshotInterval: localStorage.getItem('selectedScreenshotInterval') || '5',
    selectedImageQuality: localStorage.getItem('selectedImageQuality') || 'medium',
    layoutMode: localStorage.getItem('layoutMode') || 'normal',
    advancedMode: localStorage.getItem('advancedMode') === 'true',
    // Internal state that doesn't need to be in properties but is part of the class logic
    _isClickThrough: false,
    _awaitingNewResponse: false,
    _currentResponseIsComplete: true,
    shouldAnimateResponse: false,
});

const CheatingDaddyApp = () => {
    // Initialize all properties as state variables
    const initialState = initializeState();
    const [currentView, setCurrentView] = useState(initialState.currentView);
    const [statusText, setStatusText] = useState(initialState.statusText);
    const [startTime, setStartTime] = useState(initialState.startTime);
    const [isRecording, setIsRecording] = useState(initialState.isRecording);
    const [sessionActive, setSessionActive] = useState(initialState.sessionActive);
    const [selectedProfile, setSelectedProfile] = useState(initialState.selectedProfile);
    const [selectedLanguage, setSelectedLanguage] = useState(initialState.selectedLanguage);
    const [responses, setResponses] = useState(initialState.responses);
    const [currentResponseIndex, setCurrentResponseIndex] = useState(initialState.currentResponseIndex);
    const [selectedScreenshotInterval, setSelectedScreenshotInterval] = useState(initialState.selectedScreenshotInterval);
    const [selectedImageQuality, setSelectedImageQuality] = useState(initialState.selectedImageQuality);
    const [layoutMode, setLayoutMode] = useState(initialState.layoutMode);
    const [advancedMode, setAdvancedMode] = useState(initialState.advancedMode);

    // Internal state variables
    const [_isClickThrough, setIsClickThrough] = useState(initialState._isClickThrough);
    const [_awaitingNewResponse, setAwaitingNewResponse] = useState(initialState._awaitingNewResponse);
    const [_currentResponseIsComplete, setCurrentResponseIsComplete] = useState(initialState._currentResponseIsComplete);
    const [shouldAnimateResponse, setShouldAnimateResponse] = useState(initialState.shouldAnimateResponse);

    // Ref to manage the view container for transition animation
    const viewContainerRef = useRef(null);
    // Ref to hold the main-view component instance for error triggering
    const mainViewRef = useRef(null);

    // --- Methods for State Updates ---

    const updateLayoutMode = useCallback((mode = layoutMode) => {
        if (mode === 'compact') {
            document.documentElement.classList.add('compact-layout');
        } else {
            document.documentElement.classList.remove('compact-layout');
        }
    }, [layoutMode]);

    const setStatus = useCallback((text) => {
        setStatusText(text);

        // Mark response as complete when we get certain status messages
        if (text.includes('Ready') || text.includes('Listening') || text.includes('Error')) {
            setCurrentResponseIsComplete(true);
            // console.log('[setStatus] Marked current response as complete');
        }
    }, []);

    const setResponse = useCallback((response) => {
        // Check if this looks like a filler response
        const isFillerResponse =
            response.length < 30 &&
            (response.toLowerCase().includes('hmm') ||
                response.toLowerCase().includes('okay') ||
                response.toLowerCase().includes('next') ||
                response.toLowerCase().includes('go on') ||
                response.toLowerCase().includes('continue'));

        setResponses(prevResponses => {
            let newResponses = [...prevResponses];

            if (_awaitingNewResponse || newResponses.length === 0) {
                // Always add as new response when explicitly waiting for one
                newResponses = [...newResponses, response];
                setCurrentResponseIndex(newResponses.length - 1);
                setAwaitingNewResponse(false);
                setCurrentResponseIsComplete(false);
                // console.log('[setResponse] Pushed new response:', response);
            } else if (!_currentResponseIsComplete && !isFillerResponse && newResponses.length > 0) {
                // For substantial responses, update the last one (streaming behavior)
                newResponses = [...newResponses.slice(0, newResponses.length - 1), response];
                // console.log('[setResponse] Updated last response:', response);
            } else {
                // For filler responses or when current response is complete, add as new
                newResponses = [...newResponses, response];
                setCurrentResponseIndex(newResponses.length - 1);
                setCurrentResponseIsComplete(false);
                // console.log('[setResponse] Added response as new:', response);
            }

            return newResponses;
        });

        setShouldAnimateResponse(true);
    }, [_awaitingNewResponse, _currentResponseIsComplete]);


    // --- Effect for Layout Mode Initialization and Update ---
    useEffect(() => {
        updateLayoutMode(initialState.layoutMode); // Initialize layout on mount
    }, [updateLayoutMode, initialState.layoutMode]);


    // --- Effect for IPC Listeners (Component Did Mount/Unmount) ---
    useEffect(() => {
        const ipcRenderer = getIpcRenderer();

        if (ipcRenderer) {
            const handleUpdateResponse = (_, response) => setResponse(response);
            const handleUpdateStatus = (_, status) => setStatus(status);
            const handleClickThroughToggled = (_, isEnabled) => setIsClickThrough(isEnabled);

            ipcRenderer.on('update-response', handleUpdateResponse);
            ipcRenderer.on('update-status', handleUpdateStatus);
            ipcRenderer.on('click-through-toggled', handleClickThroughToggled);

            // Cleanup function (Component Will Unmount)
            return () => {
                ipcRenderer.removeAllListeners('update-response');
                ipcRenderer.removeAllListeners('update-status');
                ipcRenderer.removeAllListeners('click-through-toggled');
            };
        }
        return () => { };
    }, [setResponse, setStatus]);


    // --- Effect for Property Changes (Component Did Update) ---
    const prevCurrentViewRef = useRef(currentView);
    const prevSelectedProfileRef = useRef(selectedProfile);
    const prevSelectedLanguageRef = useRef(selectedLanguage);
    const prevSelectedScreenshotIntervalRef = useRef(selectedScreenshotInterval);
    const prevSelectedImageQualityRef = useRef(selectedImageQuality);
    const prevAdvancedModeRef = useRef(advancedMode);

    useEffect(() => {
        const ipcRenderer = getIpcRenderer();

        // 1. View Change Logic
        if (currentView !== prevCurrentViewRef.current) {
            if (ipcRenderer) {
                ipcRenderer.send('view-changed', currentView);
            }

            // Transition animation logic
            if (viewContainerRef.current) {
                viewContainerRef.current.classList.add('entering');
                requestAnimationFrame(() => {
                    viewContainerRef.current.classList.remove('entering');
                });
            }
        }

        // 2. Local Storage Updates
        if (selectedProfile !== prevSelectedProfileRef.current) {
            localStorage.setItem('selectedProfile', selectedProfile);
        }
        if (selectedLanguage !== prevSelectedLanguageRef.current) {
            localStorage.setItem('selectedLanguage', selectedLanguage);
        }
        if (selectedScreenshotInterval !== prevSelectedScreenshotIntervalRef.current) {
            localStorage.setItem('selectedScreenshotInterval', selectedScreenshotInterval);
        }
        if (selectedImageQuality !== prevSelectedImageQualityRef.current) {
            localStorage.setItem('selectedImageQuality', selectedImageQuality);
        }
        if (advancedMode !== prevAdvancedModeRef.current) {
            localStorage.setItem('advancedMode', advancedMode.toString());
        }

        // Update refs for the next render
        prevCurrentViewRef.current = currentView;
        prevSelectedProfileRef.current = selectedProfile;
        prevSelectedLanguageRef.current = selectedLanguage;
        prevSelectedScreenshotIntervalRef.current = selectedScreenshotInterval;
        prevSelectedImageQualityRef.current = selectedImageQuality;
        prevAdvancedModeRef.current = advancedMode;

    }, [
        currentView,
        selectedProfile,
        selectedLanguage,
        selectedScreenshotInterval,
        selectedImageQuality,
        advancedMode
    ]);

    // --- Header Event Handlers ---

    const handleCustomizeClick = () => setCurrentView('customize');
    const handleHelpClick = () => setCurrentView('help');
    const handleHistoryClick = () => setCurrentView('history');
    const handleAdvancedClick = () => setCurrentView('advanced');

    const handleClose = async () => {
        const ipcRenderer = getIpcRenderer();
        if (currentView === 'customize' || currentView === 'help' || currentView === 'history' || currentView === 'advanced') {
            setCurrentView('main');
        } else if (currentView === 'assistant') {
            window.cheddar?.stopCapture();

            if (ipcRenderer) {
                await ipcRenderer.invoke('close-session');
            }
            setSessionActive(false);
            setCurrentView('main');
            // console.log('Session closed');
        } else {
            if (ipcRenderer) {
                await ipcRenderer.invoke('quit-application');
            }
        }
    };

    const handleHideToggle = async () => {
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            await ipcRenderer.invoke('toggle-window-visibility');
        }
    };

    // --- Main View Event Handlers ---

    const handleStart = async () => {
        const apiKey = localStorage.getItem('apiKey')?.trim();
        if (!apiKey || apiKey === '') {
            // Trigger the red blink animation on the API key input
            if (mainViewRef.current && mainViewRef.current.triggerApiKeyError) {
                mainViewRef.current.triggerApiKeyError();
            }
            return;
        }

        await window.cheddar?.initializeGemini(selectedProfile, selectedLanguage);
        window.cheddar?.startCapture(selectedScreenshotInterval, selectedImageQuality);
        setResponses([]);
        setCurrentResponseIndex(-1);
        setStartTime(Date.now());
        setCurrentView('assistant');
    };

    const handleAPIKeyHelp = async () => {
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            await ipcRenderer.invoke('open-external', 'https://cheatingdaddy.com/help/api-key');
        }
    };

    // --- Customize View Event Handlers ---

    const handleProfileChange = (profile) => setSelectedProfile(profile);
    const handleLanguageChange = (language) => setSelectedLanguage(language);
    const handleScreenshotIntervalChange = (interval) => setSelectedScreenshotInterval(interval);
    const handleImageQualityChange = (quality) => setSelectedImageQuality(quality);
    const handleAdvancedModeChange = (mode) => setAdvancedMode(mode);

    const handleBackClick = () => setCurrentView('main');

    // --- Help View Event Handlers ---

    const handleExternalLinkClick = async (url) => {
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            await ipcRenderer.invoke('open-external', url);
        }
    };

    // --- Assistant View Event Handlers ---

    const handleSendText = async (message) => {
        const result = await window.cheddar?.sendTextMessage(message);

        if (!result.success) {
            // console.error('Failed to send message:', result.error);
            setStatus('Error sending message: ' + result.error);
        } else {
            setStatus('Message sent...');
            setAwaitingNewResponse(true);
        }
    };

    const handleResponseIndexChanged = (e) => {
        // In React, event detail is usually passed as a property of the event object, or directly if it's a custom handler
        const index = e?.detail?.index ?? e; // Assuming e is the index or the event
        setCurrentResponseIndex(index);
        setShouldAnimateResponse(false);
    };

    const handleResponseAnimationComplete = () => {
        setShouldAnimateResponse(false);
        setCurrentResponseIs(true);
        // console.log('[response-animation-complete] Marked current response as complete');
    };

    // --- Onboarding Event Handlers ---

    const handleOnboardingComplete = () => {
        setCurrentView('main');
        localStorage.setItem('onboardingCompleted', 'true');
    };

    // --- Layout Mode Handler ---

    const handleLayoutModeChange = async (mode) => {
        setLayoutMode(mode);
        localStorage.setItem('layoutMode', mode);
        updateLayoutMode(mode);

        // Notify main process about layout change for window resizing
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            try {
                await ipcRenderer.invoke('update-sizes');
            } catch (error) {
                // console.error('Failed to update sizes in main process:', error);
            }
        }
    };

    // --- Render Logic ---

    const renderCurrentView = () => {
        // In React, we just render the component directly
        switch (currentView) {
            case 'onboarding':
                return (
                    <OnboardingView
                        onComplete={handleOnboardingComplete}
                        onClose={handleClose}
                    />
                );

            case 'main':
                return (
                    <MainView
                        ref={mainViewRef} // Use ref to access methods if needed
                        onStart={handleStart}
                        onAPIKeyHelp={handleAPIKeyHelp}
                        onLayoutModeChange={handleLayoutModeChange}
                    />
                );

            case 'customize':
                return (
                    <CustomizeView
                        selectedProfile={selectedProfile}
                        selectedLanguage={selectedLanguage}
                        selectedScreenshotInterval={selectedScreenshotInterval}
                        selectedImageQuality={selectedImageQuality}
                        layoutMode={layoutMode}
                        advancedMode={advancedMode}
                        onProfileChange={handleProfileChange}
                        onLanguageChange={handleLanguageChange}
                        onScreenshotIntervalChange={handleScreenshotIntervalChange}
                        onImageQualityChange={handleImageQualityChange}
                        onLayoutModeChange={handleLayoutModeChange}
                        onAdvancedModeChange={handleAdvancedModeChange}
                    />
                );

            case 'help':
                return <HelpView onExternalLinkClick={handleExternalLinkClick} />;

            case 'history':
                return <HistoryView />;

            case 'advanced':
                return <AdvancedView />;

            case 'assistant':
                return (
                    <AssistantView
                        responses={responses}
                        currentResponseIndex={currentResponseIndex}
                        selectedProfile={selectedProfile}
                        onSendText={handleSendText}
                        shouldAnimateResponse={shouldAnimateResponse}
                        onResponseIndexChanged={handleResponseIndexChanged}
                        onResponseAnimationComplete={handleResponseAnimationComplete}
                    />
                );

            default:
                return <div>Unknown view: {currentView}</div>;
        }
    };

    const mainContentClass = `main-content ${currentView === 'assistant' ? 'assistant-view' : currentView === 'onboarding' ? 'onboarding-view' : 'with-border'
        }`;

    return (
        <div className="window-container">
            <div className="container">
                <AppHeader
                    currentView={currentView}
                    statusText={statusText}
                    startTime={startTime}
                    advancedMode={advancedMode}
                    onCustomizeClick={handleCustomizeClick}
                    onHelpClick={handleHelpClick}
                    onHistoryClick={handleHistoryClick}
                    onAdvancedClick={handleAdvancedClick}
                    onCloseClick={handleClose}
                    onBackClick={handleBackClick}
                    onHideToggleClick={handleHideToggle}
                    isClickThrough={_isClickThrough}
                />
                <div className={mainContentClass}>
                    <div className="view-container" ref={viewContainerRef}>
                        {renderCurrentView()}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CheatingDaddyApp;