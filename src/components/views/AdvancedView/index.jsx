import React, { useState, useEffect, useCallback, useMemo } from 'react';
import './index.css';

// Utility to safely access Electron's ipcRenderer
const getIpcRenderer = () => window.require?.('electron')?.ipcRenderer;

// Placeholder for external utility referenced in original Lit component's connectedCallback.
// This is typically an Electron IPC call to resize the window, which is often handled 
// by the main CheatingDaddyApp, but we include a placeholder to replicate the call.
const resizeLayout = () => {
    // In a real application, this would import and execute a specific resize function.
    // Assuming the main app handles window sizing based on the current view.
    console.log('AdvancedView: resizeLayout called.');
};

// --- Initial State Loading ---
const loadInitialSettings = () => {
    const throttleTokens = localStorage.getItem('throttleTokens');
    const maxTokensPerMin = localStorage.getItem('maxTokensPerMin');
    const throttleAtPercent = localStorage.getItem('throttleAtPercent');
    const contentProtection = localStorage.getItem('contentProtection');

    return {
        // Data management
        isClearing: false,
        statusMessage: '',
        statusType: '',

        // Rate limiting
        throttleTokens: throttleTokens !== null ? throttleTokens === 'true' : true,
        maxTokensPerMin: maxTokensPerMin !== null ? parseInt(maxTokensPerMin, 10) || 1000000 : 1000000,
        throttleAtPercent: throttleAtPercent !== null ? parseInt(throttleAtPercent, 10) || 75 : 75,
        
        // Content protection
        contentProtection: contentProtection !== null ? contentProtection === 'true' : true,
    };
};

export const AdvancedView = () => {
    const initialSettings = useMemo(loadInitialSettings, []);

    const [isClearing, setIsClearing] = useState(initialSettings.isClearing);
    const [statusMessage, setStatusMessage] = useState(initialSettings.statusMessage);
    const [statusType, setStatusType] = useState(initialSettings.statusType);
    const [throttleTokens, setThrottleTokens] = useState(initialSettings.throttleTokens);
    const [maxTokensPerMin, setMaxTokensPerMin] = useState(initialSettings.maxTokensPerMin);
    const [throttleAtPercent, setThrottleAtPercent] = useState(initialSettings.throttleAtPercent);
    const [contentProtection, setContentProtection] = useState(initialSettings.contentProtection);

    // --- Lifecycle Methods (connectedCallback) ---
    useEffect(() => {
        // Replicates connectedCallback logic
        resizeLayout();
    }, []);

    // --- Data Management Methods ---

    const clearLocalData = useCallback(async () => {
        if (isClearing) return;

        setIsClearing(true);
        setStatusMessage('');
        setStatusType('');

        try {
            // Clear localStorage and sessionStorage
            localStorage.clear();
            sessionStorage.clear();

            // Clear IndexedDB databases
            const databases = await indexedDB.databases();
            const clearPromises = databases.map(db => {
                return new Promise((resolve, reject) => {
                    const deleteReq = indexedDB.deleteDatabase(db.name);
                    deleteReq.onsuccess = () => resolve();
                    deleteReq.onerror = () => reject(deleteReq.error);
                    deleteReq.onblocked = () => {
                        console.warn(`Deletion of database ${db.name} was blocked`);
                        resolve();
                    };
                });
            });

            await Promise.all(clearPromises);

            // Clear caches
            if ('caches' in window) {
                const cacheNames = await caches.keys();
                await Promise.all(cacheNames.map(name => caches.delete(name)));
            }

            setStatusMessage(`✅ Successfully cleared all local data (${databases.length} databases, localStorage, sessionStorage, and caches)`);
            setStatusType('success');

            // Notify user that app will close
            setTimeout(() => {
                setStatusMessage('🔄 Closing application...');
                setTimeout(async () => {
                    // Close the entire application via Electron IPC
                    const ipcRenderer = getIpcRenderer();
                    if (ipcRenderer) {
                        await ipcRenderer.invoke('quit-application');
                    }
                }, 1000);
            }, 2000);
        } catch (error) {
            console.error('Error clearing data:', error);
            setStatusMessage(`❌ Error clearing data: ${error.message}`);
            setStatusType('error');
        } finally {
            // Note: In success case, this is never reached because the app quits.
            setIsClearing(false);
        }
    }, [isClearing]);

    // --- Rate Limiting Methods ---

    const handleThrottleTokensChange = useCallback((e) => {
        const checked = e.target.checked;
        setThrottleTokens(checked);
        localStorage.setItem('throttleTokens', checked.toString());
    }, []);

    const handleMaxTokensChange = useCallback((e) => {
        const value = parseInt(e.target.value, 10);
        if (!isNaN(value) && value > 0) {
            setMaxTokensPerMin(value);
            localStorage.setItem('maxTokensPerMin', value.toString());
        }
    }, []);

    const handleThrottlePercentChange = useCallback((e) => {
        const value = parseInt(e.target.value, 10);
        if (!isNaN(value) && value >= 0 && value <= 100) {
            setThrottleAtPercent(value);
            localStorage.setItem('throttleAtPercent', value.toString());
        }
    }, []);

    const resetRateLimitSettings = useCallback(() => {
        setThrottleTokens(true);
        setMaxTokensPerMin(1000000);
        setThrottleAtPercent(75);

        localStorage.removeItem('throttleTokens');
        localStorage.removeItem('maxTokensPerMin');
        localStorage.removeItem('throttleAtPercent');
    }, []);

    // --- Content Protection Methods ---

    const handleContentProtectionChange = useCallback(async (e) => {
        const checked = e.target.checked;
        setContentProtection(checked);
        localStorage.setItem('contentProtection', checked.toString());
        
        // Update the window's content protection in real-time
        const ipcRenderer = getIpcRenderer();
        if (ipcRenderer) {
            try {
                await ipcRenderer.invoke('update-content-protection', checked);
            } catch (error) {
                console.error('Failed to update content protection:', error);
            }
        }
    }, []);


    // --- JSX Render ---
    return (
        <div className="advanced-container">
            {/* Content Protection Section */}
            <div className="advanced-section">
                <div className="section-title">
                    <span>🔒 Content Protection</span>
                </div>
                <div className="advanced-description">
                    Content protection makes the application window invisible to screen sharing and recording software. 
                    This is useful for privacy when sharing your screen, but may interfere with certain display setups like DisplayLink.
                </div>

                <div className="form-grid">
                    <div className="checkbox-group">
                        <input
                            type="checkbox"
                            className="checkbox-input"
                            id="content-protection"
                            checked={contentProtection}
                            onChange={handleContentProtectionChange}
                        />
                        <label htmlFor="content-protection" className="checkbox-label">
                            Enable content protection (stealth mode)
                        </label>
                    </div>
                    <div className="form-description" style={{ marginLeft: '22px' }}>
                        {contentProtection 
                            ? 'The application is currently invisible to screen sharing and recording software.' 
                            : 'The application is currently visible to screen sharing and recording software.'}
                    </div>
                </div>
            </div>

            {/* Rate Limiting Section */}
            <div className="advanced-section">
                <div className="section-title">
                    <span>⏱️ Rate Limiting</span>
                </div>

                <div className="rate-limit-warning">
                    <span className="rate-limit-warning-icon">⚠️</span>
                    <span
                        ><strong>Warning:</strong> Don't mess with these settings if you don't know what this is about. Incorrect rate limiting
                        settings may cause the application to stop working properly or hit API limits unexpectedly.</span
                    >
                </div>

                <div className="form-grid">
                    <div className="checkbox-group">
                        <input
                            type="checkbox"
                            className="checkbox-input"
                            id="throttle-tokens"
                            checked={throttleTokens}
                            onChange={handleThrottleTokensChange}
                        />
                        <label htmlFor="throttle-tokens" className="checkbox-label"> Throttle tokens when close to rate limit </label>
                    </div>

                    <div className={`rate-limit-controls ${throttleTokens ? 'enabled' : ''}`}>
                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Max Allowed Tokens Per Minute</label>
                                <input
                                    type="number"
                                    className="form-control"
                                    value={maxTokensPerMin}
                                    min="1000"
                                    max="10000000"
                                    step="1000"
                                    onChange={handleMaxTokensChange}
                                    disabled={!throttleTokens}
                                />
                                <div className="form-description">Maximum number of tokens allowed per minute before throttling kicks in</div>
                            </div>

                            <div className="form-group">
                                <label className="form-label">Throttle At Percent</label>
                                <input
                                    type="number"
                                    className="form-control"
                                    value={throttleAtPercent}
                                    min="1"
                                    max="99"
                                    step="1"
                                    onChange={handleThrottlePercentChange}
                                    disabled={!throttleTokens}
                                />
                                <div className="form-description">
                                    Start throttling when this percentage of the limit is reached ({throttleAtPercent}% =
                                    {Math.floor((maxTokensPerMin * throttleAtPercent) / 100)} tokens)
                                </div>
                            </div>
                        </div>

                        <div className="rate-limit-reset">
                            <button className="action-button" onClick={resetRateLimitSettings} disabled={!throttleTokens}>
                                Reset to Defaults
                            </button>
                            <div className="form-description" style={{ marginTop: '8px' }}>Reset rate limiting settings to default values</div>
                        </div>
                    </div>
                </div>
            </div>



            {/* Data Management Section */}
            <div className="advanced-section danger-section">
                <div className="section-title danger">
                    <span>🗑️ Data Management</span>
                </div>
                <div className="danger-box">
                    <span className="danger-icon">⚠️</span>
                    <span><strong>Important:</strong> This action will permanently delete all local data and cannot be undone.</span>
                </div>

                <div>
                    <button className="action-button danger-button" onClick={clearLocalData} disabled={isClearing}>
                        {isClearing ? '🔄 Clearing...' : '🗑️ Clear All Local Data'}
                    </button>

                    {statusMessage && (
                        <div className={`status-message ${statusType === 'success' ? 'status-success' : 'status-error'}`}>
                            {statusMessage}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
