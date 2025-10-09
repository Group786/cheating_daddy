import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import './index.css';

// Utility to safely access Electron's ipcRenderer
const getIpcRenderer = () => window.require?.('electron')?.ipcRenderer;

// Placeholder for external utility referenced in original Lit component's connectedCallback.
const resizeLayout = () => {
    // Assuming the main app handles window sizing based on the current view.
    console.log('CustomizeView: resizeLayout called.');
};

// --- Data Definitions ---

const getProfilesData = () => [
    {
        value: 'interview',
        name: 'Job Interview',
        description: 'Get help with answering interview questions',
    },
    {
        value: 'sales',
        name: 'Sales Call',
        description: 'Assist with sales conversations and objection handling',
    },
    {
        value: 'meeting',
        name: 'Business Meeting',
        description: 'Support for professional meetings and discussions',
    },
    {
        value: 'presentation',
        name: 'Presentation',
        description: 'Help with presentations and public speaking',
    },
    {
        value: 'negotiation',
        name: 'Negotiation',
        description: 'Guidance for business negotiations and deals',
    },
    {
        value: 'exam',
        name: 'Exam Assistant',
        description: 'Academic assistance for test-taking and exam questions',
    },
];

const getLanguagesData = () => [
    { value: 'en-US', name: 'English (US)' },
    { value: 'en-GB', name: 'English (UK)' },
    { value: 'en-AU', name: 'English (Australia)' },
    { value: 'en-IN', name: 'English (India)' },
    { value: 'de-DE', name: 'German (Germany)' },
    { value: 'es-US', name: 'Spanish (United States)' },
    { value: 'es-ES', name: 'Spanish (Spain)' },
    { value: 'fr-FR', name: 'French (France)' },
    { value: 'fr-CA', name: 'French (Canada)' },
    { value: 'hi-IN', name: 'Hindi (India)' },
    { value: 'pt-BR', name: 'Portuguese (Brazil)' },
    { value: 'ar-XA', name: 'Arabic (Generic)' },
    { value: 'id-ID', name: 'Indonesian (Indonesia)' },
    { value: 'it-IT', name: 'Italian (Italy)' },
    { value: 'ja-JP', name: 'Japanese (Japan)' },
    { value: 'tr-TR', name: 'Turkish (Turkey)' },
    { value: 'vi-VN', name: 'Vietnamese (Vietnam)' },
    { value: 'bn-IN', name: 'Bengali (India)' },
    { value: 'gu-IN', name: 'Gujarati (India)' },
    { value: 'kn-IN', name: 'Kannada (India)' },
    { value: 'ml-IN', name: 'Malayalam (India)' },
    { value: 'mr-IN', name: 'Marathi (India)' },
    { value: 'ta-IN', name: 'Tamil (India)' },
    { value: 'te-IN', name: 'Telugu (India)' },
    { value: 'nl-NL', name: 'Dutch (Netherlands)' },
    { value: 'ko-KR', name: 'Korean (South Korea)' },
    { value: 'cmn-CN', name: 'Mandarin Chinese (China)' },
    { value: 'pl-PL', name: 'Polish (Poland)' },
    { value: 'ru-RU', name: 'Russian (Russia)' },
    { value: 'th-TH', name: 'Thai (Thailand)' },
];

const getProfileNamesMap = () => ({
    interview: 'Job Interview',
    sales: 'Sales Call',
    meeting: 'Business Meeting',
    presentation: 'Presentation',
    negotiation: 'Negotiation',
    exam: 'Exam Assistant',
});

const getDefaultKeybinds = () => {
    // Check for global cheddar object (Electron context)
    const isMac = window.cheddar?.isMacOS || navigator.platform.includes('Mac');
    return {
        moveUp: isMac ? 'Alt+Up' : 'Ctrl+Up',
        moveDown: isMac ? 'Alt+Down' : 'Ctrl+Down',
        moveLeft: isMac ? 'Alt+Left' : 'Ctrl+Left',
        moveRight: isMac ? 'Alt+Right' : 'Ctrl+Right',
        toggleVisibility: isMac ? 'Cmd+\\' : 'Ctrl+\\',
        toggleClickThrough: isMac ? 'Cmd+M' : 'Ctrl+M',
        nextStep: isMac ? 'Cmd+Enter' : 'Ctrl+Enter',
        previousResponse: isMac ? 'Cmd+[' : 'Ctrl+[',
        nextResponse: isMac ? 'Cmd+]' : 'Ctrl+]',
        scrollUp: isMac ? 'Cmd+Shift+Up' : 'Ctrl+Shift+Up',
        scrollDown: isMac ? 'Cmd+Shift+Down' : 'Ctrl+Shift+Down',
    };
};

const getKeybindActionsData = () => [
    { key: 'moveUp', name: 'Move Window Up', description: 'Move the application window up' },
    { key: 'moveDown', name: 'Move Window Down', description: 'Move the application window down' },
    { key: 'moveLeft', name: 'Move Window Left', description: 'Move the application window left' },
    { key: 'moveRight', name: 'Move Window Right', description: 'Move the application window right' },
    { key: 'toggleVisibility', name: 'Toggle Window Visibility', description: 'Show/hide the application window' },
    { key: 'toggleClickThrough', name: 'Toggle Click-through Mode', description: 'Enable/disable click-through functionality' },
    { key: 'nextStep', name: 'Ask Next Step', description: 'Take screenshot and ask AI for the next step suggestion' },
    { key: 'previousResponse', name: 'Previous Response', description: 'Navigate to the previous AI response' },
    { key: 'nextResponse', name: 'Next Response', description: 'Navigate to the next AI response' },
    { key: 'scrollUp', name: 'Scroll Response Up', description: 'Scroll the AI response content up' },
    { key: 'scrollDown', name: 'Scroll Response Down', description: 'Scroll the AI response content down' },
];

// --- Initial State Loaders ---

const loadKeybinds = () => {
    const defaultKeybinds = getDefaultKeybinds();
    const savedKeybinds = localStorage.getItem('customKeybinds');
    if (savedKeybinds) {
        try {
            return { ...defaultKeybinds, ...JSON.parse(savedKeybinds) };
        } catch (e) {
            console.error('Failed to parse saved keybinds:', e);
        }
    }
    return defaultKeybinds;
};

const loadSetting = (key, defaultValue, parseFunc = (v) => v) => {
    const saved = localStorage.getItem(key);
    return saved !== null ? parseFunc(saved) : defaultValue;
};

// --- Component ---

export const CustomizeView = ({
    selectedProfile,
    selectedLanguage,
    selectedScreenshotInterval,
    selectedImageQuality,
    layoutMode,
    advancedMode,
    onProfileChange,
    onLanguageChange,
    onScreenshotIntervalChange,
    onImageQualityChange,
    onLayoutModeChange,
    onAdvancedModeChange,
}) => {
    // Internal State (Equivalent to Lit properties handled internally)
    const [keybinds, setKeybinds] = useState(loadKeybinds);
    const [googleSearchEnabled, setGoogleSearchEnabled] = useState(
        loadSetting('googleSearchEnabled', true, (v) => v === 'true')
    );
    const [backgroundTransparency, setBackgroundTransparency] = useState(
        loadSetting('backgroundTransparency', 0.8, parseFloat)
    );
    const [fontSize, setFontSize] = useState(loadSetting('fontSize', 20, parseInt));
    
    // Custom Prompt ref (avoids unnecessary re-renders)
    const customPromptRef = useRef(localStorage.getItem('customPrompt') || '');


    // --- Data Caching ---
    const profiles = useMemo(getProfilesData, []);
    const languages = useMemo(getLanguagesData, []);
    const profileNamesMap = useMemo(getProfileNamesMap, []);
    const keybindActions = useMemo(getKeybindActionsData, []);

    const currentProfile = profiles.find((p) => p.value === selectedProfile);
    const currentLanguage = languages.find((l) => l.value === selectedLanguage);


    // --- DOM Update Callbacks ---

    const updateBackgroundTransparency = useCallback((transparency) => {
        const root = document.documentElement;
        const t = transparency; // Use t for brevity internally
        root.style.setProperty('--header-background', `rgba(0, 0, 0, ${t})`);
        root.style.setProperty('--main-content-background', `rgba(0, 0, 0, ${t})`);
        root.style.setProperty('--card-background', `rgba(255, 255, 255, ${t * 0.05})`);
        root.style.setProperty('--input-background', `rgba(0, 0, 0, ${t * 0.375})`);
        root.style.setProperty('--input-focus-background', `rgba(0, 0, 0, ${t * 0.625})`);
        root.style.setProperty('--button-background', `rgba(0, 0, 0, ${t * 0.625})`);
        root.style.setProperty('--preview-video-background', `rgba(0, 0, 0, ${t * 1.125})`);
        root.style.setProperty('--screen-option-background', `rgba(0, 0, 0, ${t * 0.5})`);
        root.style.setProperty('--screen-option-hover-background', `rgba(0, 0, 0, ${t * 0.75})`);
        root.style.setProperty('--scrollbar-background', `rgba(0, 0, 0, ${t * 0.5})`);
    }, []);

    const updateFontSize = useCallback((size) => {
        document.documentElement.style.setProperty('--response-font-size', `${size}px`);
    }, []);


    // --- Lifecycle (connectedCallback) ---

    useEffect(() => {
        // 1. Initial DOM updates
        updateBackgroundTransparency(backgroundTransparency);
        updateFontSize(fontSize);
        
        // 2. Window resize trigger
        resizeLayout();
    }, [backgroundTransparency, fontSize, updateBackgroundTransparency, updateFontSize]);


    // --- Handlers ---

    const handleProfileSelect = useCallback(
        (e) => {
            const value = e.target.value;
            localStorage.setItem('selectedProfile', value);
            onProfileChange(value);
        },
        [onProfileChange]
    );

    const handleLanguageSelect = useCallback(
        (e) => {
            const value = e.target.value;
            localStorage.setItem('selectedLanguage', value);
            onLanguageChange(value);
        },
        [onLanguageChange]
    );

    const handleScreenshotIntervalSelect = useCallback(
        (e) => {
            const value = e.target.value;
            localStorage.setItem('selectedScreenshotInterval', value);
            onScreenshotIntervalChange(value);
        },
        [onScreenshotIntervalChange]
    );

    const handleImageQualitySelect = useCallback(
        (e) => {
            const value = e.target.value;
            onImageQualityChange(value);
        },
        [onImageQualityChange]
    );

    const handleLayoutModeSelect = useCallback(
        (e) => {
            const value = e.target.value;
            localStorage.setItem('layoutMode', value);
            onLayoutModeChange(value);
        },
        [onLayoutModeChange]
    );

    const handleCustomPromptInput = useCallback((e) => {
        const value = e.target.value;
        customPromptRef.current = value;
        localStorage.setItem('customPrompt', value);
    }, []);

    const handleBackgroundTransparencyChange = useCallback(
        (e) => {
            const value = parseFloat(e.target.value);
            setBackgroundTransparency(value);
            localStorage.setItem('backgroundTransparency', value.toString());
            updateBackgroundTransparency(value);
        },
        [updateBackgroundTransparency]
    );

    const handleFontSizeChange = useCallback(
        (e) => {
            const value = parseInt(e.target.value, 10);
            setFontSize(value);
            localStorage.setItem('fontSize', value.toString());
            updateFontSize(value);
        },
        [updateFontSize]
    );

    const saveKeybinds = useCallback(() => {
        localStorage.setItem('customKeybinds', JSON.stringify(keybinds));
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            ipcRenderer.send('update-keybinds', keybinds);
        }
    }, [keybinds]);

    const handleKeybindChange = useCallback(
        (action, value) => {
            setKeybinds((prev) => ({ ...prev, [action]: value }));
            // Save is handled via useEffect to prevent race conditions during input
        },
        []
    );

    // Effect to run saveKeybinds whenever keybinds state updates
    useEffect(() => {
        saveKeybinds();
    }, [keybinds, saveKeybinds]);

    const resetKeybinds = useCallback(() => {
        const defaults = getDefaultKeybinds();
        setKeybinds(defaults);
        localStorage.removeItem('customKeybinds');
        
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            ipcRenderer.send('update-keybinds', defaults);
        }
    }, []);

    const handleKeybindFocus = useCallback((e) => {
        e.target.placeholder = 'Press key combination...';
        e.target.select();
    }, []);

    const handleKeybindInput = useCallback((e) => {
        e.preventDefault();

        const modifiers = [];
        let mainKey = e.key;
        
        // Skip if only modifier keys are pressed
        if (['Control', 'Meta', 'Alt', 'Shift'].includes(e.key) && !e.code) {
             // This is an imperfect check, but aims to match the original Lit behavior
             return;
        }

        if (e.ctrlKey) modifiers.push('Ctrl');
        if (e.metaKey) modifiers.push('Cmd');
        if (e.altKey) modifiers.push('Alt');
        if (e.shiftKey) modifiers.push('Shift');

        // Handle special keys based on code
        switch (e.code) {
            case 'ArrowUp': mainKey = 'Up'; break;
            case 'ArrowDown': mainKey = 'Down'; break;
            case 'ArrowLeft': mainKey = 'Left'; break;
            case 'ArrowRight': mainKey = 'Right'; break;
            case 'Enter': mainKey = 'Enter'; break;
            case 'Space': mainKey = 'Space'; break;
            case 'Backslash': mainKey = '\\'; break;
            case 'KeyS': mainKey = 'S'; break; // Handled by keydown default, but kept for clarity
            case 'KeyM': mainKey = 'M'; break; // Handled by keydown default, but kept for clarity
            default:
                if (e.key.length === 1) {
                    mainKey = e.key.toUpperCase();
                } else if (e.key.length > 1) {
                    mainKey = e.key;
                }
                break;
        }

        // Filter out keys already included as modifiers (e.g., pressing Ctrl+S shouldn't result in Ctrl+Control+S)
        const finalKey = mainKey.replace(/^(Ctrl|Cmd|Alt|Shift)\+/, '');
        
        // Construct keybind string
        const keybind = [...modifiers, finalKey].filter(Boolean).join('+');

        // Get the action from the input's data attribute
        const action = e.target.dataset.action;

        // Update the keybind and visually update the input
        handleKeybindChange(action, keybind);
        e.target.value = keybind;
        e.target.blur();
    }, [handleKeybindChange]);

    const handleGoogleSearchChange = useCallback(async (e) => {
        const checked = e.target.checked;
        setGoogleSearchEnabled(checked);
        localStorage.setItem('googleSearchEnabled', checked.toString());

        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            try {
                await ipcRenderer.invoke('update-google-search-setting', checked);
            } catch (error) {
                console.error('Failed to notify main process:', error);
            }
        }
    }, []);

    const handleAdvancedModeChange = useCallback(
        (e) => {
            const checked = e.target.checked;
            localStorage.setItem('advancedMode', checked.toString());
            onAdvancedModeChange(checked);
        },
        [onAdvancedModeChange]
    );

    const handleAudioModeChange = useCallback((e) => {
        localStorage.setItem('audioMode', e.target.value);
    }, []);

    const handleStealthProfileChange = useCallback((e) => {
        localStorage.setItem('stealthProfile', e.target.value);
        // Replicate original alert behavior
        alert('Restart the application for stealth changes to take full effect.');
    }, []);


    // --- Render ---

    return (
        <div className="settings-container">
            {/* Profile & Behavior Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>AI Profile & Behavior</span>
                </div>

                <div className="form-grid">
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">
                                Profile Type
                                <span className="current-selection">{currentProfile?.name || 'Unknown'}</span>
                            </label>
                            <select className="form-control" value={selectedProfile} onChange={handleProfileSelect}>
                                {profiles.map((profile) => (
                                    <option key={profile.value} value={profile.value}>
                                        {profile.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="form-group full-width">
                        <label className="form-label">Custom AI Instructions</label>
                        <textarea
                            className="form-control"
                            placeholder={`Add specific instructions for how you want the AI to behave during ${profileNamesMap[selectedProfile] || 'this interaction'}...`}
                            defaultValue={customPromptRef.current}
                            rows="4"
                            onInput={handleCustomPromptInput}
                        ></textarea>
                        <div className="form-description">
                            Personalize the AI's behavior with specific instructions that will be added to the
                            {profileNamesMap[selectedProfile] || 'selected profile'} base prompts
                        </div>
                    </div>
                </div>
            </div>

            {/* Audio & Microphone Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>Audio & Microphone</span>
                </div>
                <div className="form-grid">
                    <div className="form-group">
                        <label className="form-label">Audio Mode</label>
                        <select className="form-control" defaultValue={localStorage.getItem('audioMode') || 'speaker_only'} onChange={handleAudioModeChange}>
                            <option value="speaker_only">Speaker Only (Interviewer)</option>
                            <option value="mic_only">Microphone Only (Me)</option>
                            <option value="both">Both Speaker & Microphone</option>
                        </select>
                        <div className="form-description">
                            Choose which audio sources to capture for the AI.
                        </div>
                    </div>
                </div>
            </div>

            {/* Stealth Profile Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>Stealth Profile</span>
                </div>
                <div className="form-grid">
                    <div className="form-group">
                        <label className="form-label">Profile</label>
                        <select className="form-control" defaultValue={localStorage.getItem('stealthProfile') || 'balanced'} onChange={handleStealthProfileChange}>
                            <option value="visible">Visible</option>
                            <option value="balanced">Balanced</option>
                            <option value="ultra">Ultra-Stealth</option>
                        </select>
                        <div className="form-description">
                            Adjusts visibility and detection resistance. A restart is required for changes to apply.
                        </div>
                    </div>
                </div>
            </div>


            {/* Language & Audio Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>Language & Audio</span>
                </div>

                <div className="form-grid">
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">
                                Speech Language
                                <span className="current-selection">{currentLanguage?.name || 'Unknown'}</span>
                            </label>
                            <select className="form-control" value={selectedLanguage} onChange={handleLanguageSelect}>
                                {languages.map((language) => (
                                    <option key={language.value} value={language.value}>
                                        {language.name}
                                    </option>
                                ))}
                            </select>
                            <div className="form-description">Language for speech recognition and AI responses</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Interface Layout Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>Interface Layout</span>
                </div>

                <div className="form-grid">
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">
                                Layout Mode
                                <span className="current-selection">{layoutMode === 'compact' ? 'Compact' : 'Normal'}</span>
                            </label>
                            <select className="form-control" value={layoutMode} onChange={handleLayoutModeSelect}>
                                <option value="normal">Normal</option>
                                <option value="compact">Compact</option>
                            </select>
                            <div className="form-description">
                                {layoutMode === 'compact'
                                    ? 'Smaller window size with reduced padding and font sizes for minimal screen footprint'
                                    : 'Standard layout with comfortable spacing and font sizes'}
                            </div>
                        </div>
                    </div>

                    <div className="form-group full-width">
                        <div className="slider-container">
                            <div className="slider-header">
                                <label className="form-label">Background Transparency</label>
                                <span className="slider-value">{Math.round(backgroundTransparency * 100)}%</span>
                            </div>
                            <input
                                type="range"
                                className="slider-input"
                                min="0"
                                max="1"
                                step="0.01"
                                value={backgroundTransparency}
                                onInput={handleBackgroundTransparencyChange}
                            />
                            <div className="slider-labels">
                                <span>Transparent</span>
                                <span>Opaque</span>
                            </div>
                            <div className="form-description">
                                Adjust the transparency of the interface background elements
                            </div>
                        </div>
                    </div>

                    <div className="form-group full-width">
                        <div className="slider-container">
                            <div className="slider-header">
                                <label className="form-label">Response Font Size</label>
                                <span className="slider-value">{fontSize}px</span>
                            </div>
                            <input
                                type="range"
                                className="slider-input"
                                min="12"
                                max="32"
                                step="1"
                                value={fontSize}
                                onInput={handleFontSizeChange}
                            />
                            <div className="slider-labels">
                                <span>12px</span>
                                <span>32px</span>
                            </div>
                            <div className="form-description">
                                Adjust the font size of AI response text in the assistant view
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Screen Capture Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>Screen Capture Settings</span>
                </div>

                <div className="form-grid">
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">
                                Capture Interval
                                <span className="current-selection">
                                    {selectedScreenshotInterval === 'manual' ? 'Manual' : selectedScreenshotInterval + 's'}
                                </span>
                            </label>
                            <select className="form-control" value={selectedScreenshotInterval} onChange={handleScreenshotIntervalSelect}>
                                <option value="manual">Manual (On demand)</option>
                                <option value="1">Every 1 second</option>
                                <option value="2">Every 2 seconds</option>
                                <option value="5">Every 5 seconds</option>
                                <option value="10">Every 10 seconds</option>
                            </select>
                            <div className="form-description">
                                {selectedScreenshotInterval === 'manual'
                                    ? 'Screenshots will only be taken when you use the "Ask Next Step" shortcut'
                                    : 'Automatic screenshots will be taken at the specified interval'}
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">
                                Image Quality
                                <span className="current-selection">
                                    {selectedImageQuality.charAt(0).toUpperCase() + selectedImageQuality.slice(1)}
                                </span>
                            </label>
                            <select className="form-control" value={selectedImageQuality} onChange={handleImageQualitySelect}>
                                <option value="high">High Quality</option>
                                <option value="medium">Medium Quality</option>
                                <option value="low">Low Quality</option>
                            </select>
                            <div className="form-description">
                                {selectedImageQuality === 'high'
                                    ? 'Best quality, uses more tokens'
                                    : selectedImageQuality === 'medium'
                                      ? 'Balanced quality and token usage'
                                      : 'Lower quality, uses fewer tokens'}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Keyboard Shortcuts Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>Keyboard Shortcuts</span>
                </div>

                <table className="keybinds-table">
                    <thead>
                        <tr>
                            <th>Action</th>
                            <th>Shortcut</th>
                        </tr>
                    </thead>
                    <tbody>
                        {keybindActions.map((action) => (
                            <tr key={action.key}>
                                <td>
                                    <div className="action-name">{action.name}</div>
                                    <div className="action-description">{action.description}</div>
                                </td>
                                <td>
                                    <input
                                        type="text"
                                        className="form-control keybind-input"
                                        value={keybinds[action.key] || ''}
                                        placeholder="Press keys..."
                                        data-action={action.key}
                                        onKeyDown={handleKeybindInput}
                                        onFocus={handleKeybindFocus}
                                        readOnly
                                    />
                                </td>
                            </tr>
                        ))}
                        <tr className="table-reset-row">
                            <td colSpan="2">
                                <button className="reset-keybinds-button" onClick={resetKeybinds}>
                                    Reset to Defaults
                                </button>
                                <div className="form-description" style={{ marginTop: '8px' }}>
                                    Restore all keyboard shortcuts to their default values
                                </div>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>



            {/* Google Search Section */}
            <div className="settings-section">
                <div className="section-title">
                    <span>Google Search</span>
                </div>

                <div className="form-grid">
                    <div className="checkbox-group">
                        <input
                            type="checkbox"
                            className="checkbox-input"
                            id="google-search-enabled"
                            checked={googleSearchEnabled}
                            onChange={handleGoogleSearchChange}
                        />
                        <label htmlFor="google-search-enabled" className="checkbox-label"> Enable Google Search </label>
                    </div>
                    <div className="form-description" style={{ marginLeft: '24px', marginTop: '-8px' }}>
                        Allow the AI to search Google for up-to-date information and facts during conversations
                        <br /><strong>Note:</strong> Changes take effect when starting a new AI session
                    </div>
                </div>
            </div>

            <div className="settings-note">
                💡 Settings are automatically saved as you change them. Changes will take effect immediately or on the next session start.
            </div>

            {/* Advanced Mode Section (Danger Zone) */}
            <div className="settings-section" style={{ borderColor: 'var(--danger-border, rgba(239, 68, 68, 0.3))', background: 'var(--danger-background, rgba(239, 68, 68, 0.05))' }}>
                <div className="section-title" style={{ color: 'var(--danger-color, #ef4444)' }}>
                    <span>⚠️ Advanced Mode</span>
                </div>

                <div className="form-grid">
                    <div className="checkbox-group">
                            <input
                                type="checkbox"
                                className="checkbox-input"
                                id="advanced-mode"
                                checked={advancedMode}
                                onChange={handleAdvancedModeChange}
                            />
                            <label htmlFor="advanced-mode" className="checkbox-label"> Enable Advanced Mode </label>
                        </div>
                        <div className="form-description" style={{ marginLeft: '24px', marginTop: '-8px' }}>
                            Unlock experimental features, developer tools, and advanced configuration options
                            <br /><strong>Note:</strong> Advanced mode adds a new icon to the main navigation bar
                        </div>
                    </div>
                </div>
            </div>
    );
};
