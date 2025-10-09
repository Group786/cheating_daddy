// We explicitly remove the top-level 'import { ipcRenderer } from "electron";'
// and rely on window.require() only when in the Electron environment.

// Utility to safely get ipcRenderer
const getIpcRenderer = () => {
    // Check if the environment is a Electron Renderer process with Node integration enabled
    if (typeof window !== 'undefined' && window.require) {
        try {
            // Lazily require ipcRenderer using the Node API available in Electron
            return window.require('electron').ipcRenderer;
        } catch (e) {
            console.error("Failed to require Electron IPC in renderer.", e);
            return null;
        }
    }
    return null; // Return null if not in Electron
};

// Utility to safely get platform info
const getPlatform = () => {
    if (typeof process !== 'undefined' && process.platform) {
        return process.platform;
    }
    // Default to a common platform if unavailable 
    return 'win32'; 
}

// Placeholder for external React-provided state setters/getters
let reactAppSetters = {
    setStatus: (text) => console.log('setStatus placeholder:', text),
    setResponse: (response) => console.log('setResponse placeholder:', response),
    getCurrentView: () => 'main',
    getLayoutMode: () => 'normal',
    handleStart: () => console.log('handleStart placeholder'),
};

// Initialize random display name for UI components
window.randomDisplayName = null;

const ipc = getIpcRenderer(); // Get IPC once

if (ipc) {
    // Request random display name from main process (Electron context only)
    ipc
        .invoke('get-random-display-name')
        .then(name => {
            window.randomDisplayName = name;
            console.log('Set random display name:', name);
        })
        .catch(err => {
            console.warn('Could not get random display name:', err);
            window.randomDisplayName = 'System Monitor';
        });
}

let mediaStream = null;
let screenshotInterval = null;
let audioContext = null;
let audioProcessor = null;
let micAudioProcessor = null;
const SAMPLE_RATE = 24000;
const AUDIO_CHUNK_DURATION = 0.1; // seconds
const BUFFER_SIZE = 4096; 

let hiddenVideo = null;
let offscreenCanvas = null;
let offscreenContext = null;
let currentImageQuality = 'medium'; 

const platform = getPlatform();
const isLinux = platform === 'linux';
const isMacOS = platform === 'darwin';

// --- Token Tracking System (Unchanged) ---
let tokenTracker = {
    tokens: [],
    audioStartTime: null,
    addTokens(count, type = 'image') {
        const now = Date.now();
        this.tokens.push({ timestamp: now, count: count, type: type });
        this.cleanOldTokens();
    },
    calculateImageTokens(width, height) {
        if (width <= 384 && height <= 384) return 258;
        const tilesX = Math.ceil(width / 768);
        const tilesY = Math.ceil(height / 768);
        return tilesX * tilesY * 258;
    },
    trackAudioTokens() {
        if (!this.audioStartTime) {
            this.audioStartTime = Date.now();
            return;
        }
        const now = Date.now();
        const elapsedSeconds = (now - this.audioStartTime) / 1000;
        const audioTokens = Math.floor(elapsedSeconds * 32);
        if (audioTokens > 0) {
            this.addTokens(audioTokens, 'audio');
            this.audioStartTime = now;
        }
    },
    cleanOldTokens() {
        const oneMinuteAgo = Date.now() - 60 * 1000;
        this.tokens = this.tokens.filter(token => token.timestamp > oneMinuteAgo);
    },
    getTokensInLastMinute() {
        this.cleanOldTokens();
        return this.tokens.reduce((total, token) => total + token.count, 0);
    },
    shouldThrottle() {
        const throttleEnabled = localStorage.getItem('throttleTokens') === 'true';
        if (!throttleEnabled) return false;
        const maxTokensPerMin = parseInt(localStorage.getItem('maxTokensPerMin') || '1000000', 10);
        const throttleAtPercent = parseInt(localStorage.getItem('throttleAtPercent') || '75', 10);
        const currentTokens = this.getTokensInLastMinute();
        const throttleThreshold = Math.floor((maxTokensPerMin * throttleAtPercent) / 100);
        console.log(`Token check: ${currentTokens}/${maxTokensPerMin} (throttle at ${throttleThreshold})`);
        return currentTokens >= throttleThreshold;
    },
    reset() {
        this.tokens = [];
        this.audioStartTime = null;
    },
};

// Track audio tokens every few seconds
setInterval(() => {
    tokenTracker.trackAudioTokens();
}, 2000);
// --- End Token Tracking ---


function convertFloat32ToInt16(float32Array) {
    const int16Array = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
        const s = Math.max(-1, Math.min(1, float32Array[i]));
        int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return int16Array;
}

function arrayBufferToBase64(buffer) {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

async function initializeGemini(profile = 'interview', language = 'en-US') {
    const apiKey = localStorage.getItem('apiKey')?.trim();
    if (apiKey && ipc) {
        const success = await ipc.invoke('initialize-gemini', apiKey, localStorage.getItem('customPrompt') || '', profile, language);
        if (success) {
            reactAppSetters.setStatus('Live');
        } else {
            reactAppSetters.setStatus('error');
        }
    }
}

// Listen for status updates (Now calls the injected setStatus)
if (ipc) {
    ipc.on('update-status', (event, status) => {
        console.log('Status update:', status);
        reactAppSetters.setStatus(status);
    });
}


async function startCapture(screenshotIntervalSeconds = 5, imageQuality = 'medium') {
    currentImageQuality = imageQuality;
    tokenTracker.reset();
    console.log('🎯 Token tracker reset for new capture session');
    
    // Ensure ipc exists before using it
    if (!ipc) {
        console.error("IPC not available. Cannot start capture.");
        reactAppSetters.setStatus('error');
        return;
    }

    const audioMode = localStorage.getItem('audioMode') || 'speaker_only';

    try {
        if (isMacOS) {
            console.log('Starting macOS capture with SystemAudioDump...');
            const audioResult = await ipc.invoke('start-macos-audio');
            if (!audioResult.success) {
                throw new Error('Failed to start macOS audio capture: ' + audioResult.error);
            }
            mediaStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1, width: { ideal: 1920 }, height: { ideal: 1080 }, }, audio: false, });
            console.log('macOS screen capture started - audio handled by SystemAudioDump');

            if (audioMode === 'mic_only' || audioMode === 'both') {
                let micStream = null;
                try {
                    micStream = await navigator.mediaDevices.getUserMedia({ audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, }, video: false, });
                    console.log('macOS microphone capture started');
                    setupLinuxMicProcessing(micStream);
                } catch (micError) {
                    console.warn('Failed to get microphone access on macOS:', micError);
                }
            }
        } else if (isLinux) {
            try {
                mediaStream = await navigator.mediaDevices.getDisplayMedia({
                    video: { frameRate: 1, width: { ideal: 1920 }, height: { ideal: 1080 }, },
                    audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false, },
                });
                console.log('Linux system audio capture via getDisplayMedia succeeded');
                setupLinuxSystemAudioProcessing();
            } catch (systemAudioError) {
                console.warn('System audio via getDisplayMedia failed, trying screen-only capture:', systemAudioError);
                mediaStream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 1, width: { ideal: 1920 }, height: { ideal: 1080 }, }, audio: false, });
            }

            if (audioMode === 'mic_only' || audioMode === 'both') {
                let micStream = null;
                try {
                    micStream = await navigator.mediaDevices.getUserMedia({ audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, }, video: false, });
                    console.log('Linux microphone capture started');
                    setupLinuxMicProcessing(micStream);
                } catch (micError) {
                    console.warn('Failed to get microphone access on Linux:', micError);
                }
            }
            console.log('Linux capture started - system audio:', mediaStream.getAudioTracks().length > 0, 'microphone mode:', audioMode);
        } else {
            mediaStream = await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: 1, width: { ideal: 1920 }, height: { ideal: 1080 }, },
                audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, },
            });
            console.log('Windows capture started with loopback audio');
            setupWindowsLoopbackProcessing();

            if (audioMode === 'mic_only' || audioMode === 'both') {
                let micStream = null;
                try {
                    micStream = await navigator.mediaDevices.getUserMedia({ audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, }, video: false, });
                    console.log('Windows microphone capture started');
                    setupLinuxMicProcessing(micStream);
                } catch (micError) {
                    console.warn('Failed to get microphone access on Windows:', micError);
                }
            }
        }

        console.log('MediaStream obtained:', { hasVideo: mediaStream.getVideoTracks().length > 0, hasAudio: mediaStream.getAudioTracks().length > 0, videoTrack: mediaStream.getVideoTracks()[0]?.getSettings(), });

        if (screenshotIntervalSeconds === 'manual' || screenshotIntervalSeconds === 'Manual') {
            console.log('Manual mode enabled - screenshots will be captured on demand only');
        } else {
            const intervalMilliseconds = parseInt(screenshotIntervalSeconds) * 1000;
            screenshotInterval = setInterval(() => captureScreenshot(imageQuality), intervalMilliseconds);
            setTimeout(() => captureScreenshot(imageQuality), 100);
        }
    } catch (err) {
        console.error('Error starting capture:', err);
        reactAppSetters.setStatus('error');
    }
}

function setupLinuxMicProcessing(micStream) {
    if (!ipc) return;
    const micAudioContext = new AudioContext({ sampleRate: SAMPLE_RATE });
    const micSource = micAudioContext.createMediaStreamSource(micStream);
    const micProcessor = micAudioContext.createScriptProcessor(BUFFER_SIZE, 1, 1);
    let audioBuffer = [];
    const samplesPerChunk = SAMPLE_RATE * AUDIO_CHUNK_DURATION;

    micProcessor.onaudioprocess = async e => {
        const inputData = e.inputBuffer.getChannelData(0);
        audioBuffer.push(...inputData);
        while (audioBuffer.length >= samplesPerChunk) {
            const chunk = audioBuffer.splice(0, samplesPerChunk);
            const pcmData16 = convertFloat32ToInt16(chunk);
            const base64Data = arrayBufferToBase64(pcmData16.buffer);
            await ipc.invoke('send-mic-audio-content', { data: base64Data, mimeType: 'audio/pcm;rate=24000', });
        }
    };
    micSource.connect(micProcessor);
    micProcessor.connect(micAudioContext.destination);
    micAudioProcessor = micProcessor;
}

function setupLinuxSystemAudioProcessing() {
    if (!ipc) return;
    audioContext = new AudioContext({ sampleRate: SAMPLE_RATE });
    const source = audioContext.createMediaStreamSource(mediaStream);
    audioProcessor = audioContext.createScriptProcessor(BUFFER_SIZE, 1, 1);
    let audioBuffer = [];
    const samplesPerChunk = SAMPLE_RATE * AUDIO_CHUNK_DURATION;

    audioProcessor.onaudioprocess = async e => {
        const inputData = e.inputBuffer.getChannelData(0);
        audioBuffer.push(...inputData);
        while (audioBuffer.length >= samplesPerChunk) {
            const chunk = audioBuffer.splice(0, samplesPerChunk);
            const pcmData16 = convertFloat32ToInt16(chunk);
            const base64Data = arrayBufferToBase64(pcmData16.buffer);
            await ipc.invoke('send-audio-content', { data: base64Data, mimeType: 'audio/pcm;rate=24000', });
        }
    };
    source.connect(audioProcessor);
    audioProcessor.connect(audioContext.destination);
}

function setupWindowsLoopbackProcessing() {
    if (!ipc) return;
    audioContext = new AudioContext({ sampleRate: SAMPLE_RATE });
    const source = audioContext.createMediaStreamSource(mediaStream);
    audioProcessor = audioContext.createScriptProcessor(BUFFER_SIZE, 1, 1);
    let audioBuffer = [];
    const samplesPerChunk = SAMPLE_RATE * AUDIO_CHUNK_DURATION;

    audioProcessor.onaudioprocess = async e => {
        const inputData = e.inputBuffer.getChannelData(0);
        audioBuffer.push(...inputData);
        while (audioBuffer.length >= samplesPerChunk) {
            const chunk = audioBuffer.splice(0, samplesPerChunk);
            const pcmData16 = convertFloat32ToInt16(chunk);
            const base64Data = arrayBufferToBase64(pcmData16.buffer);
            await ipc.invoke('send-audio-content', { data: base64Data, mimeType: 'audio/pcm;rate=24000', });
        }
    };
    source.connect(audioProcessor);
    audioProcessor.connect(audioContext.destination);
}

async function captureScreenshot(imageQuality = 'medium', isManual = false) {
    console.log(`Capturing ${isManual ? 'manual' : 'automated'} screenshot...`);
    if (!mediaStream) return;
    
    if (!ipc) {
        console.error("IPC not available. Cannot capture screenshot.");
        return;
    }

    if (!isManual && tokenTracker.shouldThrottle()) {
        console.log('⚠️ Automated screenshot skipped due to rate limiting');
        return;
    }

    if (!hiddenVideo) {
        hiddenVideo = document.createElement('video');
        hiddenVideo.srcObject = mediaStream;
        hiddenVideo.muted = true;
        hiddenVideo.playsInline = true;
        await hiddenVideo.play();

        await new Promise(resolve => {
            if (hiddenVideo.readyState >= 2) return resolve();
            hiddenVideo.onloadedmetadata = () => resolve();
        });

        offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.width = hiddenVideo.videoWidth;
        offscreenCanvas.height = hiddenVideo.videoHeight;
        offscreenContext = offscreenCanvas.getContext('2d');
    }

    if (hiddenVideo.readyState < 2) {
        console.warn('Video not ready yet, skipping screenshot');
        return;
    }

    offscreenContext.drawImage(hiddenVideo, 0, 0, offscreenCanvas.width, offscreenCanvas.height);

    const imageData = offscreenContext.getImageData(0, 0, 1, 1);
    const isBlank = imageData.data.every((value, index) => index === 3 ? true : value === 0);

    if (isBlank) {
        console.warn('Screenshot appears to be blank/black');
    }

    let qualityValue;
    switch (imageQuality) {
        case 'high': qualityValue = 0.9; break;
        case 'medium': qualityValue = 0.7; break;
        case 'low': qualityValue = 0.5; break;
        default: qualityValue = 0.7; 
    }

    offscreenCanvas.toBlob(
        async blob => {
            if (!blob) { console.error('Failed to create blob from canvas'); return; }

            const reader = new FileReader();
            reader.onloadend = async () => {
                const base64data = reader.result.split(',')[1];

                if (!base64data || base64data.length < 100) { console.error('Invalid base64 data generated'); return; }

                const result = await ipc.invoke('send-image-content', { data: base64data, });

                if (result.success) {
                    const imageTokens = tokenTracker.calculateImageTokens(offscreenCanvas.width, offscreenCanvas.height);
                    tokenTracker.addTokens(imageTokens, 'image');
                    console.log(`📊 Image sent successfully - ${imageTokens} tokens used (${offscreenCanvas.width}x${offscreenCanvas.height})`);
                } else {
                    console.error('Failed to send image:', result.error);
                }
            };
            reader.readAsDataURL(blob);
        },
        'image/jpeg',
        qualityValue
    );
}

async function captureManualScreenshot(imageQuality = null) {
    console.log('Manual screenshot triggered');
    const quality = imageQuality || currentImageQuality;
    await captureScreenshot(quality, true);
    await new Promise(resolve => setTimeout(resolve, 2000));
    await sendTextMessage(`Help me on this page, give me the answer no bs, complete answer.
        So if its a code question, give me the approach in few bullet points, then the entire code. Also if theres anything else i need to know, tell me.
        If its a question about the website, give me the answer no bs, complete answer.
        If its a mcq question, give me the answer no bs, complete answer.
        `);
}


function stopCapture() {
    if (screenshotInterval) { clearInterval(screenshotInterval); screenshotInterval = null; }
    if (audioProcessor) { audioProcessor.disconnect(); audioProcessor = null; }
    if (micAudioProcessor) { micAudioProcessor.disconnect(); micAudioProcessor = null; }
    if (audioContext) { audioContext.close(); audioContext = null; }
    if (mediaStream) { mediaStream.getTracks().forEach(track => track.stop()); mediaStream = null; }
    if (isMacOS && ipc) { ipc.invoke('stop-macos-audio').catch(err => { console.error('Error stopping macOS audio:', err); }); }
    if (hiddenVideo) { hiddenVideo.pause(); hiddenVideo.srcObject = null; hiddenVideo = null; }
    offscreenCanvas = null;
    offscreenContext = null;
}

async function sendTextMessage(text) {
    if (!ipc) { console.error("IPC not available. Cannot send text message."); return { success: false, error: 'IPC not available' }; }
    if (!text || text.trim().length === 0) { console.warn('Cannot send empty text message'); return { success: false, error: 'Empty message' }; }

    try {
        const result = await ipc.invoke('send-text-message', text);
        if (result.success) { console.log('Text message sent successfully'); } else { console.error('Failed to send text message:', result.error); }
        return result;
    } catch (error) {
        console.error('Error sending text message:', error);
        return { success: false, error: error.message };
    }
}

// --- IndexedDB Conversation Storage (Unchanged logic) ---
let conversationDB = null;
async function initConversationStorage() { 
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ConversationHistory', 1);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            conversationDB = request.result;
            resolve(conversationDB);
        };

        request.onupgradeneeded = event => {
            const db = event.target.result;

            // Create sessions store
            if (!db.objectStoreNames.contains('sessions')) {
                const sessionStore = db.createObjectStore('sessions', { keyPath: 'sessionId' });
                sessionStore.createIndex('timestamp', 'timestamp', { unique: false });
            }
        };
    });
}
async function saveConversationSession(sessionId, conversationHistory) {
    if (!conversationDB) {
        await initConversationStorage();
    }

    const transaction = conversationDB.transaction(['sessions'], 'readwrite');
    const store = transaction.objectStore('sessions');

    const sessionData = {
        sessionId: sessionId,
        timestamp: parseInt(sessionId),
        conversationHistory: conversationHistory,
        lastUpdated: Date.now(),
    };

    return new Promise((resolve, reject) => {
        const request = store.put(sessionData);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}
async function getConversationSession(sessionId) {
    if (!conversationDB) {
        await initConversationStorage();
    }

    const transaction = conversationDB.transaction(['sessions'], 'readonly');
    const store = transaction.objectStore('sessions');

    return new Promise((resolve, reject) => {
        const request = store.get(sessionId);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}
async function getAllConversationSessions() { 
    if (!conversationDB) { await initConversationStorage(); }
    const transaction = conversationDB.transaction(['sessions'], 'readonly');
    const store = transaction.objectStore('sessions');
    const index = store.index('timestamp');

    return new Promise((resolve, reject) => {
        const request = index.getAll();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const sessions = request.result.sort((a, b) => b.timestamp - a.timestamp);
            resolve(sessions);
        };
    });
}

if (ipc) {
    // Listen for conversation data from main process
    ipc.on('save-conversation-turn', async (event, data) => {
        try {
            await saveConversationSession(data.sessionId, data.fullHistory);
            console.log('Conversation session saved:', data.sessionId);
        } catch (error) {
            console.error('Error saving conversation session:', error);
        }
    });

    // Listen for emergency erase command from main process
    ipc.on('clear-sensitive-data', () => {
        console.log('Clearing renderer-side sensitive data...');
        localStorage.removeItem('apiKey');
        localStorage.removeItem('customPrompt');
    });
}


// Initialize conversation storage when renderer loads
initConversationStorage().catch(console.error);

// Handle shortcuts based on current view (Now uses reactAppSetters)
function handleShortcut(shortcutKey) {
    const currentView = reactAppSetters.getCurrentView();

    if (shortcutKey === 'ctrl+enter' || shortcutKey === 'cmd+enter') {
        if (currentView === 'main') {
            reactAppSetters.handleStart();
        } else {
            reactAppSetters.captureManualScreenshot();
        }
    }
}


// --- Exported Cheddar Object (The new interface) ---
export const cheddar = {
    // New function to inject React's state setters/getters
    injectAppSetters: (setters) => {
        reactAppSetters = { ...reactAppSetters, ...setters };
    },

    // UI State functions now call the injected functions
    getCurrentView: () => reactAppSetters.getCurrentView(),
    getLayoutMode: () => reactAppSetters.getLayoutMode(),
    setStatus: text => reactAppSetters.setStatus(text),
    setResponse: response => reactAppSetters.setResponse(response),

    // Core functionality
    initializeGemini,
    startCapture,
    stopCapture,
    sendTextMessage,
    handleShortcut,
    captureManualScreenshot: captureManualScreenshot, // Expose for direct call

    // Conversation history functions
    getAllConversationSessions,
    getConversationSession,
    initConversationStorage,

    // Content protection function
    getContentProtection: () => {
        const contentProtection = localStorage.getItem('contentProtection');
        return contentProtection !== null ? contentProtection === 'true' : true;
    },

    // Platform detection
    isLinux: isLinux,
    isMacOS: isMacOS,

    // Legacy/Global access (still useful for other Electron utilities)
    element: () => null,
    e: () => null,
};

// Make it globally available (Legacy for other Electron code that might expect it)
window.cheddar = cheddar;
