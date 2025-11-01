import React, { useState, useEffect, useCallback, useMemo } from 'react';
import './index.css';

// Placeholder utilities for Electron context and external functions
const resizeLayout = () => {
    console.log('HistoryView: resizeLayout called.');
};

const cheddar = window.cheddar || {
    getAllConversationSessions: async () => {
        console.warn("cheddar.getAllConversationSessions() is a placeholder.");
        return [];
    }
};

// --- Constants ---
const PROFILE_NAMES = {
    interview: 'Job Interview',
    sales: 'Sales Call',
    meeting: 'Business Meeting',
    presentation: 'Presentation',
    negotiation: 'Negotiation',
    exam: 'Exam Assistant',
};

const TABS = {
    SESSIONS: 'sessions',
    SAVED: 'saved',
};

// --- Storage Helpers ---
const storage = {
    getSavedResponses: () => {
        try {
            return JSON.parse(localStorage.getItem('savedResponses') || '[]');
        } catch (e) {
            console.error('Failed to load saved responses:', e);
            return [];
        }
    },
    setSavedResponses: (responses) => {
        localStorage.setItem('savedResponses', JSON.stringify(responses));
    },
};

// --- Date/Time Formatters ---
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

// --- Session Helpers ---
const getSessionPreview = (session) => {
    if (!session.conversationHistory || session.conversationHistory.length === 0) {
        return 'No conversation yet';
    }

    const firstTurn = session.conversationHistory[0];
    const preview = firstTurn.transcription || firstTurn.ai_response || 'Empty conversation';
    return preview.length > 100 ? preview.substring(0, 100) + '...' : preview;
};

const flattenConversationHistory = (session) => {
    const messages = [];
    const { conversationHistory, sessionId } = session;

    if (conversationHistory) {
        conversationHistory.forEach((turn, index) => {
            if (turn.transcription) {
                messages.push({
                    id: `${sessionId}-user-${index}`,
                    type: 'user',
                    content: turn.transcription,
                    timestamp: turn.timestamp,
                });
            }
            if (turn.ai_response) {
                messages.push({
                    id: `${sessionId}-ai-${index}`,
                    type: 'ai',
                    content: turn.ai_response,
                    timestamp: turn.timestamp,
                });
            }
        });
    }

    return messages;
};

// --- Icon Components ---
const BackIcon = () => (
    <svg
    width="16px"
    height="16px"
    strokeWidth="1.7"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    color="currentColor"
    >
    <path
    d="M15 6L9 12L15 18"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    />
    </svg>
);

const DeleteIcon = () => (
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
    />
    </svg>
);

// --- UI Components ---
const EmptyState = ({ title, message }) => (
    <div className="empty-state">
    <div className="empty-state-title">{title}</div>
    <div>{message}</div>
    </div>
);

const SessionItem = ({ session, onClick }) => (
    <div
    className="session-item"
    onClick={() => onClick(session)}
    >
    <div className="session-header">
    <div className="session-date">{formatDate(session.timestamp)}</div>
    <div className="session-time">{formatTime(session.timestamp)}</div>
    </div>
    <div className="session-preview">{getSessionPreview(session)}</div>
    </div>
);

const SavedResponseItem = ({ saved, index, onDelete }) => (
    <div className="saved-response-item">
    <div className="saved-response-header">
    <div>
    <div className="saved-response-profile">
    {PROFILE_NAMES[saved.profile] || saved.profile}
    </div>
    <div className="saved-response-date">
    {formatTimestamp(saved.timestamp)}
    </div>
    </div>
    <button
    className="delete-button"
    onClick={() => onDelete(index)}
    title="Delete saved response"
    >
    <DeleteIcon />
    </button>
    </div>
    <div className="saved-response-content">{saved.response}</div>
    </div>
);

const ConversationLegend = () => (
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
);

const Message = ({ message }) => (
    <div className={`message ${message.type}`}>
    {message.content}
    </div>
);

// --- Custom Hooks ---
const useSessions = () => {
    const [sessions, setSessions] = useState([]);
    const [loading, setLoading] = useState(true);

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

    useEffect(() => {
        loadSessions();
    }, [loadSessions]);

    return { sessions, loading, loadSessions };
};

const useSavedResponses = () => {
    const [savedResponses, setSavedResponses] = useState(() => storage.getSavedResponses());

    const deleteSavedResponse = useCallback((index) => {
        setSavedResponses(prevResponses => {
            const newResponses = prevResponses.filter((_, i) => i !== index);
            storage.setSavedResponses(newResponses);
            return newResponses;
        });
    }, []);

    return { savedResponses, deleteSavedResponse };
};

// --- View Components ---
const SessionsListView = ({ sessions, loading, onSessionClick }) => {
    if (loading) {
        return <div className="loading">Loading conversation history...</div>;
    }

    if (sessions.length === 0) {
        return (
            <EmptyState
            title="No conversations yet"
            message="Start a session to see your conversation history here"
            />
        );
    }

    return (
        <div className="sessions-list">
        {sessions.map(session => (
            <SessionItem
            key={session.sessionId}
            session={session}
            onClick={onSessionClick}
            />
        ))}
        </div>
    );
};

const SavedResponsesView = ({ savedResponses, onDelete }) => {
    if (savedResponses.length === 0) {
        return (
            <EmptyState
            title="No saved responses"
            message="Use the save button during conversations to save important responses"
            />
        );
    }

    return (
        <div className="sessions-list">
        {savedResponses.map((saved, index) => (
            <SavedResponseItem
            key={index}
            saved={saved}
            index={index}
            onDelete={onDelete}
            />
        ))}
        </div>
    );
};

const ConversationView = ({ session, onBack }) => {
    const messages = useMemo(() => flattenConversationHistory(session), [session]);

    return (
        <>
        <div className="back-header">
        <button className="back-button" onClick={onBack}>
        <BackIcon />
        Back to Sessions
        </button>
        <ConversationLegend />
        </div>
        <div className="conversation-view">
        {messages.length > 0 ? (
            messages.map(message => (
                <Message key={message.id} message={message} />
            ))
        ) : (
            <EmptyState message="No conversation data available" />
        )}
        </div>
        </>
    );
};

const TabsBar = ({ activeTab, onTabChange, savedCount }) => (
    <div className="tabs-container">
    <button
    className={`tab ${activeTab === TABS.SESSIONS ? 'active' : ''}`}
    onClick={() => onTabChange(TABS.SESSIONS)}
    >
    Conversation History
    </button>
    <button
    className={`tab ${activeTab === TABS.SAVED ? 'active' : ''}`}
    onClick={() => onTabChange(TABS.SAVED)}
    >
    Saved Responses ({savedCount})
    </button>
    </div>
);

// --- Main Component ---
export const HistoryView = () => {
    const [selectedSession, setSelectedSession] = useState(null);
    const [activeTab, setActiveTab] = useState(TABS.SESSIONS);

    const { sessions, loading } = useSessions();
    const { savedResponses, deleteSavedResponse } = useSavedResponses();

    useEffect(() => {
        resizeLayout();
    }, []);

    const handleSessionClick = useCallback((session) => {
        setSelectedSession(session);
    }, []);

    const handleBackClick = useCallback(() => {
        setSelectedSession(null);
    }, []);

    return (
        <div className="history-container">
        {selectedSession ? (
            <ConversationView
            session={selectedSession}
            onBack={handleBackClick}
            />
        ) : (
            <>
            <TabsBar
            activeTab={activeTab}
            onTabChange={setActiveTab}
            savedCount={savedResponses.length}
            />
            {activeTab === TABS.SESSIONS ? (
                <SessionsListView
                sessions={sessions}
                loading={loading}
                onSessionClick={handleSessionClick}
                />
            ) : (
                <SavedResponsesView
                savedResponses={savedResponses}
                onDelete={deleteSavedResponse}
                />
            )}
            </>
        )}
        </div>
    );
};
