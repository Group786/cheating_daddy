import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import './index.css';

// --- Utilities ---
const getIpcRenderer = () => window.require?.('electron')?.ipcRenderer;
const resizeLayout = () => {
    console.log('CustomizeView: resizeLayout called.');
};

// --- Platform Detection ---
const isMacOS = () => window.cheddar?.isMacOS || navigator.platform.includes('Mac');

// --- Constants ---
const PROFILES = [
    { value: 'interview', name: 'Job Interview', description: 'Get help with answering interview questions' },
{ value: 'sales', name: 'Sales Call', description: 'Assist with sales conversations and objection handling' },
{ value: 'meeting', name: 'Business Meeting', description: 'Support for professional meetings and discussions' },
{ value: 'presentation', name: 'Presentation', description: 'Help with presentations and public speaking' },
{ value: 'negotiation', name: 'Negotiation', description: 'Guidance for business negotiations and deals' },
{ value: 'exam', name: 'Exam Assistant', description: 'Academic assistance for test-taking and exam questions' },
];

const LANGUAGES = [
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

const PROFILE_NAMES = {
    interview: 'Job Interview',
    sales: 'Sales Call',
    meeting: 'Business Meeting',
    presentation: 'Presentation',
    negotiation: 'Negotiation',
    exam: 'Exam Assistant',
};

const KEYBIND_ACTIONS = [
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

const AUDIO_MODES = [
    { value: 'speaker_only', label: 'Speaker Only (Interviewer)' },
    { value: 'mic_only', label: 'Microphone Only (Me)' },
    { value: 'both', label: 'Both Speaker & Microphone' },
];

const STEALTH_PROFILES = [
    { value: 'visible', label: 'Visible' },
{ value: 'balanced', label: 'Balanced' },
{ value: 'ultra', label: 'Ultra-Stealth' },
];

const LAYOUT_MODES = [
    { value: 'normal', label: 'Normal' },
{ value: 'compact', label: 'Compact' },
];

const IMAGE_QUALITIES = [
    { value: 'high', label: 'High Quality' },
{ value: 'medium', label: 'Medium Quality' },
{ value: 'low', label: 'Low Quality' },
];

const SCREENSHOT_INTERVALS = [
    { value: 'manual', label: 'Manual (On demand)' },
    { value: '1', label: 'Every 1 second' },
{ value: '2', label: 'Every 2 seconds' },
{ value: '5', label: 'Every 5 seconds' },
{ value: '10', label: 'Every 10 seconds' },
];

// --- Keybind Helpers ---
const getDefaultKeybinds = () => {
    const isMac = isMacOS();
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

const parseKeybindEvent = (e) => {
    const modifiers = [];
    let mainKey = e.key;

    if (['Control', 'Meta', 'Alt', 'Shift'].includes(e.key) && !e.code) {
        return null;
    }

    if (e.ctrlKey) modifiers.push('Ctrl');
    if (e.metaKey) modifiers.push('Cmd');
    if (e.altKey) modifiers.push('Alt');
    if (e.shiftKey) modifiers.push('Shift');

    const keyMap = {
        'ArrowUp': 'Up',
        'ArrowDown': 'Down',
        'ArrowLeft': 'Left',
        'ArrowRight': 'Right',
        'Enter': 'Enter',
        'Space': 'Space',
        'Backslash': '\\',
    };

    mainKey = keyMap[e.code] || (e.key.length === 1 ? e.key.toUpperCase() : e.key);
    const finalKey = mainKey.replace(/^(Ctrl|Cmd|Alt|Shift)\+/, '');

    return [...modifiers, finalKey].filter(Boolean).join('+');
};

// --- Storage Helpers ---
const storage = {
    get: (key, defaultValue, parser = (v) => v) => {
        const saved = localStorage.getItem(key);
        return saved !== null ? parser(saved) : defaultValue;
    },
    set: (key, value) => localStorage.setItem(key, value.toString()),
    getKeybinds: () => {
        const defaults = getDefaultKeybinds();
        const saved = localStorage.getItem('customKeybinds');
        if (saved) {
            try {
                return { ...defaults, ...JSON.parse(saved) };
            } catch (e) {
                console.error('Failed to parse saved keybinds:', e);
            }
        }
        return defaults;
    },
};

// --- CSS Variable Updaters ---
const updateBackgroundTransparency = (t) => {
    const root = document.documentElement;
    const vars = {
        '--header-background': `rgba(0, 0, 0, ${t})`,
        '--main-content-background': `rgba(0, 0, 0, ${t})`,
        '--card-background': `rgba(255, 255, 255, ${t * 0.05})`,
        '--input-background': `rgba(0, 0, 0, ${t * 0.375})`,
        '--input-focus-background': `rgba(0, 0, 0, ${t * 0.625})`,
        '--button-background': `rgba(0, 0, 0, ${t * 0.625})`,
        '--preview-video-background': `rgba(0, 0, 0, ${t * 1.125})`,
        '--screen-option-background': `rgba(0, 0, 0, ${t * 0.5})`,
        '--screen-option-hover-background': `rgba(0, 0, 0, ${t * 0.75})`,
        '--scrollbar-background': `rgba(0, 0, 0, ${t * 0.5})`,
    };
    Object.entries(vars).forEach(([prop, value]) => root.style.setProperty(prop, value));
};

const updateFontSize = (size) => {
    document.documentElement.style.setProperty('--response-font-size', `${size}px`);
};

// --- Helper Functions ---
const getImageQualityDescription = (quality) => {
    const descriptions = {
        high: 'Best quality, uses more tokens',
        medium: 'Balanced quality and token usage',
        low: 'Lower quality, uses fewer tokens',
    };
    return descriptions[quality] || '';
};

const getScreenshotIntervalDescription = (interval) => {
    return interval === 'manual'
    ? 'Screenshots will only be taken when you use the "Ask Next Step" shortcut'
    : 'Automatic screenshots will be taken at the specified interval';
};

const getLayoutModeDescription = (mode) => {
    return mode === 'compact'
    ? 'Smaller window size with reduced padding and font sizes for minimal screen footprint'
    : 'Standard layout with comfortable spacing and font sizes';
};

// --- UI Components ---
const SectionTitle = ({ children, danger = false }) => (
    <div className="section-title" style={danger ? { color: 'var(--danger-color, #ef4444)' } : {}}>
    <span>{children}</span>
    </div>
);

const FormLabel = ({ children, currentSelection }) => (
    <label className="form-label">
    {children}
    {currentSelection && <span className="current-selection">{currentSelection}</span>}
    </label>
);

const FormDescription = ({ children, style }) => (
    <div className="form-description" style={style}>
    {children}
    </div>
);

const SelectField = ({ label, value, onChange, options, description, currentSelection }) => (
    <div className="form-group">
    <FormLabel currentSelection={currentSelection}>{label}</FormLabel>
    <select className="form-control" value={value} onChange={onChange}>
    {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
        {opt.label || opt.name}
        </option>
    ))}
    </select>
    {description && <FormDescription>{description}</FormDescription>}
    </div>
);

const SliderField = ({ label, value, onChange, min, max, step, unit = '', minLabel, maxLabel, description }) => (
    <div className="form-group full-width">
    <div className="slider-container">
    <div className="slider-header">
    <FormLabel>{label}</FormLabel>
    <span className="slider-value">
    {unit === '%' ? Math.round(value * 100) : value}{unit}
    </span>
    </div>
    <input
    type="range"
    className="slider-input"
    min={min}
    max={max}
    step={step}
    value={value}
    onInput={onChange}
    />
    <div className="slider-labels">
    <span>{minLabel}</span>
    <span>{maxLabel}</span>
    </div>
    {description && <FormDescription>{description}</FormDescription>}
    </div>
    </div>
);

const CheckboxField = ({ id, checked, onChange, label, description }) => (
    <>
    <div className="checkbox-group">
    <input
    type="checkbox"
    className="checkbox-input"
    id={id}
    checked={checked}
    onChange={onChange}
    />
    <label htmlFor={id} className="checkbox-label">
    {label}
    </label>
    </div>
    {description && (
        <FormDescription style={{ marginLeft: '24px', marginTop: '-8px' }}>
        {description}
        </FormDescription>
    )}
    </>
);

const KeybindRow = ({ action, keybind, onKeyDown, onFocus }) => (
    <tr>
    <td>
    <div className="action-name">{action.name}</div>
    <div className="action-description">{action.description}</div>
    </td>
    <td>
    <input
    type="text"
    className="form-control keybind-input"
    value={keybind}
    placeholder="Press keys..."
    data-action={action.key}
    onKeyDown={onKeyDown}
    onFocus={onFocus}
    readOnly
    />
    </td>
    </tr>
);

// --- Custom Hooks ---
const useKeybinds = () => {
    const [keybinds, setKeybinds] = useState(storage.getKeybinds);

    const saveKeybinds = useCallback((binds) => {
        localStorage.setItem('customKeybinds', JSON.stringify(binds));
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            ipcRenderer.send('update-keybinds', binds);
        }
    }, []);

    const updateKeybind = useCallback((action, value) => {
        setKeybinds((prev) => {
            const updated = { ...prev, [action]: value };
            saveKeybinds(updated);
            return updated;
        });
    }, [saveKeybinds]);

    const resetKeybinds = useCallback(() => {
        const defaults = getDefaultKeybinds();
        setKeybinds(defaults);
        localStorage.removeItem('customKeybinds');
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            ipcRenderer.send('update-keybinds', defaults);
        }
    }, []);

    return { keybinds, updateKeybind, resetKeybinds };
};

const useSetting = (key, defaultValue, parser = (v) => v) => {
    const [value, setValue] = useState(() => storage.get(key, defaultValue, parser));

    const updateValue = useCallback((newValue) => {
        setValue(newValue);
        storage.set(key, newValue);
    }, [key]);

    return [value, updateValue];
};

// --- Section Components ---
const ProfileSection = ({ selectedProfile, onProfileChange, customPromptRef, onCustomPromptInput }) => {
    const currentProfile = PROFILES.find((p) => p.value === selectedProfile);

    return (
        <div className="settings-section">
        <SectionTitle>AI Profile & Behavior</SectionTitle>
        <div className="form-grid">
        <div className="form-row">
        <SelectField
        label="Profile Type"
        value={selectedProfile}
        onChange={onProfileChange}
        options={PROFILES}
        currentSelection={currentProfile?.name || 'Unknown'}
        />
        </div>
        <div className="form-group full-width">
        <FormLabel>Custom AI Instructions</FormLabel>
        <textarea
        className="form-control"
        placeholder={`Add specific instructions for how you want the AI to behave during ${PROFILE_NAMES[selectedProfile] || 'this interaction'}...`}
        defaultValue={customPromptRef.current}
        rows="4"
        onInput={onCustomPromptInput}
        />
        <FormDescription>
        Personalize the AI's behavior with specific instructions that will be added to the{' '}
        {PROFILE_NAMES[selectedProfile] || 'selected profile'} base prompts
        </FormDescription>
        </div>
        </div>
        </div>
    );
};

const AudioSection = ({ onAudioModeChange }) => (
    <div className="settings-section">
    <SectionTitle>Audio & Microphone</SectionTitle>
    <div className="form-grid">
    <SelectField
    label="Audio Mode"
    defaultValue={storage.get('audioMode', 'speaker_only')}
    onChange={onAudioModeChange}
    options={AUDIO_MODES}
    description="Choose which audio sources to capture for the AI."
    />
    </div>
    </div>
);

const StealthSection = ({ onStealthProfileChange }) => (
    <div className="settings-section">
    <SectionTitle>Stealth Profile</SectionTitle>
    <div className="form-grid">
    <SelectField
    label="Profile"
    defaultValue={storage.get('stealthProfile', 'balanced')}
    onChange={onStealthProfileChange}
    options={STEALTH_PROFILES}
    description="Adjusts visibility and detection resistance. A restart is required for changes to apply."
    />
    </div>
    </div>
);

const LanguageSection = ({ selectedLanguage, onLanguageChange }) => {
    const currentLanguage = LANGUAGES.find((l) => l.value === selectedLanguage);

    return (
        <div className="settings-section">
        <SectionTitle>Language & Audio</SectionTitle>
        <div className="form-grid">
        <div className="form-row">
        <SelectField
        label="Speech Language"
        value={selectedLanguage}
        onChange={onLanguageChange}
        options={LANGUAGES}
        currentSelection={currentLanguage?.name || 'Unknown'}
        description="Language for speech recognition and AI responses"
        />
        </div>
        </div>
        </div>
    );
};

const InterfaceSection = ({ layoutMode, backgroundTransparency, fontSize, onLayoutModeChange, onTransparencyChange, onFontSizeChange }) => (
    <div className="settings-section">
    <SectionTitle>Interface Layout</SectionTitle>
    <div className="form-grid">
    <div className="form-row">
    <SelectField
    label="Layout Mode"
    value={layoutMode}
    onChange={onLayoutModeChange}
    options={LAYOUT_MODES}
    currentSelection={layoutMode === 'compact' ? 'Compact' : 'Normal'}
    description={getLayoutModeDescription(layoutMode)}
    />
    </div>
    <SliderField
    label="Background Transparency"
    value={backgroundTransparency}
    onChange={onTransparencyChange}
    min={0}
    max={1}
    step={0.01}
    unit="%"
    minLabel="Transparent"
    maxLabel="Opaque"
    description="Adjust the transparency of the interface background elements"
    />
    <SliderField
    label="Response Font Size"
    value={fontSize}
    onChange={onFontSizeChange}
    min={12}
    max={32}
    step={1}
    unit="px"
    minLabel="12px"
    maxLabel="32px"
    description="Adjust the font size of AI response text in the assistant view"
    />
    </div>
    </div>
);

const ScreenCaptureSection = ({ selectedScreenshotInterval, selectedImageQuality, onScreenshotIntervalChange, onImageQualityChange }) => (
    <div className="settings-section">
    <SectionTitle>Screen Capture Settings</SectionTitle>
    <div className="form-grid">
    <div className="form-row">
    <SelectField
    label="Capture Interval"
    value={selectedScreenshotInterval}
    onChange={onScreenshotIntervalChange}
    options={SCREENSHOT_INTERVALS}
    currentSelection={selectedScreenshotInterval === 'manual' ? 'Manual' : selectedScreenshotInterval + 's'}
    description={getScreenshotIntervalDescription(selectedScreenshotInterval)}
    />
    <SelectField
    label="Image Quality"
    value={selectedImageQuality}
    onChange={onImageQualityChange}
    options={IMAGE_QUALITIES}
    currentSelection={selectedImageQuality.charAt(0).toUpperCase() + selectedImageQuality.slice(1)}
    description={getImageQualityDescription(selectedImageQuality)}
    />
    </div>
    </div>
    </div>
);

const KeyboardShortcutsSection = ({ keybinds, onKeybindChange, onKeybindFocus, onResetKeybinds }) => (
    <div className="settings-section">
    <SectionTitle>Keyboard Shortcuts</SectionTitle>
    <table className="keybinds-table">
    <thead>
    <tr>
    <th>Action</th>
    <th>Shortcut</th>
    </tr>
    </thead>
    <tbody>
    {KEYBIND_ACTIONS.map((action) => (
        <KeybindRow
        key={action.key}
        action={action}
        keybind={keybinds[action.key] || ''}
        onKeyDown={onKeybindChange}
        onFocus={onKeybindFocus}
        />
    ))}
    <tr className="table-reset-row">
    <td colSpan="2">
    <button className="reset-keybinds-button" onClick={onResetKeybinds}>
    Reset to Defaults
    </button>
    <FormDescription style={{ marginTop: '8px' }}>
    Restore all keyboard shortcuts to their default values
    </FormDescription>
    </td>
    </tr>
    </tbody>
    </table>
    </div>
);

const GoogleSearchSection = ({ googleSearchEnabled, onGoogleSearchChange }) => (
    <div className="settings-section">
    <SectionTitle>Google Search</SectionTitle>
    <div className="form-grid">
    <CheckboxField
    id="google-search-enabled"
    checked={googleSearchEnabled}
    onChange={onGoogleSearchChange}
    label="Enable Google Search"
    description={
        <>
        Allow the AI to search Google for up-to-date information and facts during conversations
        <br />
        <strong>Note:</strong> Changes take effect when starting a new AI session
        </>
    }
    />
    </div>
    </div>
);

const AdvancedModeSection = ({ advancedMode, onAdvancedModeChange }) => (
    <div
    className="settings-section"
    style={{
        borderColor: 'var(--danger-border, rgba(239, 68, 68, 0.3))',
                                                                         background: 'var(--danger-background, rgba(239, 68, 68, 0.05))',
    }}
    >
    <SectionTitle danger>⚠️ Advanced Mode</SectionTitle>
    <div className="form-grid">
    <CheckboxField
    id="advanced-mode"
    checked={advancedMode}
    onChange={onAdvancedModeChange}
    label="Enable Advanced Mode"
    description={
        <>
        Unlock experimental features, developer tools, and advanced configuration options
        <br />
        <strong>Note:</strong> Advanced mode adds a new icon to the main navigation bar
        </>
    }
    />
    </div>
    </div>
);

// --- Main Component ---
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
    const customPromptRef = useRef(storage.get('customPrompt', ''));
    const { keybinds, updateKeybind, resetKeybinds } = useKeybinds();
    const [googleSearchEnabled, setGoogleSearchEnabled] = useSetting('googleSearchEnabled', true, (v) => v === 'true');
    const [backgroundTransparency, setBackgroundTransparency] = useSetting('backgroundTransparency', 0.8, parseFloat);
    const [fontSize, setFontSize] = useSetting('fontSize', 20, parseInt);

    useEffect(() => {
        updateBackgroundTransparency(backgroundTransparency);
        updateFontSize(fontSize);
        resizeLayout();
    }, [backgroundTransparency, fontSize]);

    // --- Handlers ---
    const handleProfileSelect = useCallback((e) => {
        const value = e.target.value;
        storage.set('selectedProfile', value);
        onProfileChange(value);
    }, [onProfileChange]);

    const handleLanguageSelect = useCallback((e) => {
        const value = e.target.value;
        storage.set('selectedLanguage', value);
        onLanguageChange(value);
    }, [onLanguageChange]);

    const handleScreenshotIntervalSelect = useCallback((e) => {
        const value = e.target.value;
        storage.set('selectedScreenshotInterval', value);
        onScreenshotIntervalChange(value);
    }, [onScreenshotIntervalChange]);

    const handleImageQualitySelect = useCallback((e) => {
        onImageQualityChange(e.target.value);
    }, [onImageQualityChange]);

    const handleLayoutModeSelect = useCallback((e) => {
        const value = e.target.value;
        storage.set('layoutMode', value);
        onLayoutModeChange(value);
    }, [onLayoutModeChange]);

    const handleCustomPromptInput = useCallback((e) => {
        customPromptRef.current = e.target.value;
        storage.set('customPrompt', e.target.value);
    }, []);

    const handleBackgroundTransparencyChange = useCallback((e) => {
        const value = parseFloat(e.target.value);
        setBackgroundTransparency(value);
        updateBackgroundTransparency(value);
    }, [setBackgroundTransparency]);

    const handleFontSizeChange = useCallback((e) => {
        const value = parseInt(e.target.value, 10);
        setFontSize(value);
        updateFontSize(value);
    }, [setFontSize]);

    const handleKeybindInput = useCallback((e) => {
        e.preventDefault();
        const keybind = parseKeybindEvent(e);
        if (!keybind) return;

        const action = e.target.dataset.action;
        updateKeybind(action, keybind);
        e.target.value = keybind;
        e.target.blur();
    }, [updateKeybind]);

    const handleKeybindFocus = useCallback((e) => {
        e.target.placeholder = 'Press key combination...';
        e.target.select();
    }, []);

    const handleGoogleSearchChange = useCallback(async (e) => {
        const checked = e.target.checked;
        setGoogleSearchEnabled(checked);

        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            try {
                await ipcRenderer.invoke('update-google-search-setting', checked);
            } catch (error) {
                console.error('Failed to notify main process:', error);
            }
        }
    }, [setGoogleSearchEnabled]);

    const handleAdvancedModeChange = useCallback((e) => {
        const checked = e.target.checked;
        storage.set('advancedMode', checked);
        onAdvancedModeChange(checked);
    }, [onAdvancedModeChange]);

    const handleAudioModeChange = useCallback((e) => {
        storage.set('audioMode', e.target.value);
    }, []);

    const handleStealthProfileChange = useCallback((e) => {
        storage.set('stealthProfile', e.target.value);
        alert('Restart the application for stealth changes to take full effect.');
    }, []);

    return (
        <div className="settings-container">
        <ProfileSection
        selectedProfile={selectedProfile}
        onProfileChange={handleProfileSelect}
        customPromptRef={customPromptRef}
        onCustomPromptInput={handleCustomPromptInput}
        />
        <AudioSection onAudioModeChange={handleAudioModeChange} />
        <StealthSection onStealthProfileChange={handleStealthProfileChange} />
        <LanguageSection selectedLanguage={selectedLanguage} onLanguageChange={handleLanguageSelect} />
        <InterfaceSection
        layoutMode={layoutMode}
        backgroundTransparency={backgroundTransparency}
        fontSize={fontSize}
        onLayoutModeChange={handleLayoutModeSelect}
        onTransparencyChange={handleBackgroundTransparencyChange}
        onFontSizeChange={handleFontSizeChange}
        />
        <ScreenCaptureSection
        selectedScreenshotInterval={selectedScreenshotInterval}
        selectedImageQuality={selectedImageQuality}
        onScreenshotIntervalChange={handleScreenshotIntervalSelect}
        onImageQualityChange={handleImageQualitySelect}
        />
        <KeyboardShortcutsSection
        keybinds={keybinds}
        onKeybindChange={handleKeybindInput}
        onKeybindFocus={handleKeybindFocus}
        onResetKeybinds={resetKeybinds}
        />
        <GoogleSearchSection
        googleSearchEnabled={googleSearchEnabled}
        onGoogleSearchChange={handleGoogleSearchChange}
        />
        <div className="settings-note">
        💡 Settings are automatically saved as you change them. Changes will take effect immediately or on the next session start.
        </div>
        <AdvancedModeSection
        advancedMode={advancedMode}
        onAdvancedModeChange={handleAdvancedModeChange}
        />
        </div>
    );
};
