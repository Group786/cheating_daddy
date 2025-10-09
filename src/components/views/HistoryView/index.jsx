import React, { useState, useEffect, useCallback, useMemo } from 'react';
import './index.css';

// Placeholder utilities for Electron context and external functions
const resizeLayout = () => {
    // Assuming the main app handles window sizing
    console.log('HistoryView: resizeLayout called.');
};
const cheddar = window.cheddar || { 
    getAllConversationSessions: async () => { 
        console.warn("cheddar.getAllConversationSessions() is a placeholder.");
        return []; 
    } 
};

export const HistoryView = () => {
    // --- State Initialization ---
    
    // Load saved responses initially from localStorage
    const loadSavedResponses = () => {
        try {
            return JSON.parse(localStorage.getItem('savedResponses') || '[]');
        } catch (e) {
            console.error('Failed to load saved responses:', e);
            return [];
        }
    };

    const [sessions, setSessions] = useState([]);
    const [selectedSession, setSelectedSession] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('sessions');
    const [savedResponses, setSavedResponses] = useState(loadSavedResponses);

    // --- Utility Methods ---

    const getProfileNames = useMemo(() => ({
        interview: 'Job Interview',
        sales: 'Sales Call',
        meeting: 'Business Meeting',
        presentation: 'Presentation',
        negotiation: 'Negotiation',
        exam: 'Exam Assistant',
    }), []);

    const formatDate = (timestamp) => {
        const date = new Date(timestamp);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    const formatTime = (timestamp) => {
        const date = new Date(timestamp);
        return date.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const formatTimestamp = (timestamp) => {
        const date = new Date(timestamp);
        return date.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const getSessionPreview = useCallback((session) => {
        if (!session.conversationHistory || session.conversationHistory.length === 0) {
            return 'No conversation yet';
        }

        const firstTurn = session.conversationHistory[0];
        const preview = firstTurn.transcription || firstTurn.ai_response || 'Empty conversation';
        return preview.length > 100 ? preview.substring(0, 100) + '...' : preview;
    }, []);

    // --- Data Loading & Event Handlers ---

    const loadSessions = useCallback(async () => {
        try {
            setLoading(true);
            const loadedSessions = await cheddar.getAllConversationSessions();
            setSessions(loadedSessions);
        } catch (error) {
            console.error('Error loading conversation sessions:', error);
            setSessions([]);
        } finally {
            setLoading(false);
        }
    }, []);

    const handleSessionClick = useCallback((session) => {
        setSelectedSession(session);
    }, []);

    const handleBackClick = useCallback(() => {
        setSelectedSession(null);
    }, []);

    const handleTabClick = useCallback((tab) => {
        setActiveTab(tab);
    }, []);

    const deleteSavedResponse = useCallback((index) => {
        setSavedResponses(prevResponses => {
            const newResponses = prevResponses.filter((_, i) => i !== index);
            localStorage.setItem('savedResponses', JSON.stringify(newResponses));
            return newResponses;
        });
    }, []);

    // --- Lifecycle (Component Did Mount) ---

    useEffect(() => {
        // 1. Initial Data Load
        loadSessions();
        
        // 2. Resize window for this view (replicates Lit's connectedCallback)
        resizeLayout();
    }, [loadSessions]);

    // --- Render Methods ---

    const renderSessionsList = () => {
        if (loading) {
            return <div className="loading">Loading conversation history...</div>;
        }

        if (sessions.length === 0) {
            return (
                <div className="empty-state">
                    <div className="empty-state-title">No conversations yet</div>
                    <div>Start a session to see your conversation history here</div>
                </div>
            );
        }

        return (
            <div className="sessions-list">
                {sessions.map(session => (
                    <div 
                        key={session.sessionId}
                        className="session-item" 
                        onClick={() => handleSessionClick(session)}
                    >
                        <div className="session-header">
                            <div className="session-date">{formatDate(session.timestamp)}</div>
                            <div className="session-time">{formatTime(session.timestamp)}</div>
                        </div>
                        <div className="session-preview">{getSessionPreview(session)}</div>
                    </div>
                ))}
            </div>
        );
    };

    const renderSavedResponses = () => {
        if (savedResponses.length === 0) {
            return (
                <div className="empty-state">
                    <div className="empty-state-title">No saved responses</div>
                    <div>Use the save button during conversations to save important responses</div>
                </div>
            );
        }

        return (
            <div className="sessions-list">
                {savedResponses.map((saved, index) => (
                    <div key={index} className="saved-response-item">
                        <div className="saved-response-header">
                            <div>
                                <div className="saved-response-profile">{getProfileNames[saved.profile] || saved.profile}</div>
                                <div className="saved-response-date">{formatTimestamp(saved.timestamp)}</div>
                            </div>
                            <button className="delete-button" onClick={() => deleteSavedResponse(index)} title="Delete saved response">
                                <svg
                                    width="16px"
                                    height="16px"
                                    strokeWidth="1.7"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    xmlns="http://www.w3.org/2000/svg"
                                >
                                    <path
                                        d="M6 6L18 18M6 18L18 6"
                                        stroke="currentColor"
                                        strokeWidth="1.7"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    ></path>
                                </svg>
                            </button>
                        </div>
                        <div className="saved-response-content">{saved.response}</div>
                    </div>
                ))}
            </div>
        );
    };

    const renderConversationView = () => {
        if (!selectedSession) return null;

        const { conversationHistory } = selectedSession;

        // Flatten the conversation turns into individual messages
        const messages = [];
        if (conversationHistory) {
            conversationHistory.forEach((turn, index) => {
                if (turn.transcription) {
                    messages.push({
                        id: `${selectedSession.sessionId}-user-${index}`,
                        type: 'user',
                        content: turn.transcription,
                        timestamp: turn.timestamp,
                    });
                }
                if (turn.ai_response) {
                    messages.push({
                        id: `${selectedSession.sessionId}-ai-${index}`,
                        type: 'ai',
                        content: turn.ai_response,
                        timestamp: turn.timestamp,
                    });
                }
            });
        }

        return (
            <>
                <div className="back-header">
                    <button className="back-button" onClick={handleBackClick}>
                        <svg
                            width="16px"
                            height="16px"
                            strokeWidth="1.7"
                            viewBox="0 0 24 24"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            color="currentColor"
                        >
                            <path d="M15 6L9 12L15 18" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"></path>
                        </svg>
                        Back to Sessions
                    </button>
                    <div className="legend">
                        <div className="legend-item">
                            <div className="legend-dot user"></div>
                            <span>Them</span>
                        </div>
                        <div className="legend-item">
                            <div className="legend-dot ai"></div>
                            <span>Suggestion</span>
                        </div>
                    </div>
                </div>
                <div className="conversation-view">
                    {messages.length > 0
                        ? messages.map(message => (
                            <div key={message.id} className={`message ${message.type}`}>
                                {message.content}
                            </div>
                        ))
                        : <div className="empty-state">No conversation data available</div>}
                </div>
            </>
        );
    };

    return (
        <div className="history-container">
            {selectedSession ? (
                renderConversationView()
            ) : (
                <>
                    <div className="tabs-container">
                        <button 
                            className={`tab ${activeTab === 'sessions' ? 'active' : ''}`} 
                            onClick={() => handleTabClick('sessions')}
                        >
                            Conversation History
                        </button>
                        <button 
                            className={`tab ${activeTab === 'saved' ? 'active' : ''}`} 
                            onClick={() => handleTabClick('saved')}
                        >
                            Saved Responses ({savedResponses.length})
                        </button>
                    </div>
                    {activeTab === 'sessions' ? renderSessionsList() : renderSavedResponses()}
                </>
            )}
        </div>
    );
};
