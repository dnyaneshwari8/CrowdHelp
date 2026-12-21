import React, { useState, useEffect } from 'react';
import {
    fetchNotifications,
    markNotificationsAsRead,
    markOneNotificationAsRead
} from '../services/api';
import Spinner from '../components/Spinner';
import { Bell, CheckCheck, Sparkles, Target, Users, Building2, AlertCircle } from 'lucide-react';

const Notifications = () => {
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        loadNotifications();
    }, []);

    const loadNotifications = async () => {
        setError('');
        try {
            const res = await fetchNotifications();
            setNotifications(res?.data?.notifications || []);
            setUnreadCount(res?.data?.unreadCount || 0);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to load notifications.');
        } finally {
            setLoading(false);
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await markNotificationsAsRead();
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
            setUnreadCount(0);
        } catch (err) {
            setError(err.response?.data?.message || 'Could not mark notifications as read.');
        }
    };

    const handleMarkOneRead = async (id) => {
        try {
            await markOneNotificationAsRead(id);
            setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
            setUnreadCount((prev) => Math.max(prev - 1, 0));
        } catch {
            // Non-fatal
        }
    };

    const getIcon = (type) => {
        switch (type) {
            case 'DONATION_RECEIVED':
                return <Users size={18} color="var(--success)" />;
            case 'GOAL_ACHIEVED':
                return <Target size={18} color="#fbbc04" />;
            case 'APPLICATION_STATUS':
                return <Building2 size={18} color="var(--primary)" />;
            default:
                return <Sparkles size={18} color="var(--primary)" />;
        }
    };

    if (loading) return <Spinner message="Loading notifications..." />;

    return (
        <div style={styles.container}>
            <div style={styles.header}>
                <div>
                    <h1 style={styles.title}>Notifications</h1>
                    <p style={styles.subtitle}>
                        {unreadCount > 0 ? `${unreadCount} unread update(s)` : 'You are all caught up.'}
                    </p>
                </div>
                {unreadCount > 0 && (
                    <button onClick={handleMarkAllRead} className="btn btn-secondary">
                        <CheckCheck size={18} /> Mark All Read
                    </button>
                )}
            </div>

            {error && (
                <div style={styles.errorBox}>
                    <AlertCircle size={18} /> <span>{error}</span>
                </div>
            )}

            <div style={styles.list}>
                {notifications.length > 0 ? (
                    notifications.map((n) => (
                        <div
                            key={n._id}
                            className="card"
                            onClick={() => !n.isRead && handleMarkOneRead(n._id)}
                            style={{
                                ...styles.item,
                                borderLeft: n.isRead ? '1px solid var(--border)' : '4px solid var(--primary)',
                                opacity: n.isRead ? 0.78 : 1,
                                cursor: n.isRead ? 'default' : 'pointer'
                            }}
                        >
                            <div style={styles.iconBox}>{getIcon(n.type)}</div>
                            <div style={{ flex: 1 }}>
                                <div style={styles.itemTop}>
                                    <h3 style={styles.itemTitle}>{n.title}</h3>
                                    <span style={styles.time}>
                                        {new Date(n.createdAt).toLocaleString('en-IN')}
                                    </span>
                                </div>
                                <p style={styles.message}>{n.message}</p>
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="card" style={styles.empty}>
                        <Bell size={44} color="var(--text-muted)" />
                        <h3>No notifications yet</h3>
                        <p>Updates about your donations, campaigns, and applications will appear here.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

const styles = {
    container: { maxWidth: '900px', margin: '0 auto', padding: '4rem 1.5rem 6rem' },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' },
    title: { fontSize: '2.25rem', fontWeight: '800', marginBottom: '0.25rem' },
    subtitle: { color: 'var(--text-secondary)', fontSize: '0.95rem' },
    errorBox: { display: 'flex', alignItems: 'center', gap: '0.6rem', background: 'rgba(234,67,53,0.1)', border: '1px solid var(--error)', color: 'var(--error)', padding: '0.9rem 1.2rem', borderRadius: '14px', marginBottom: '1.5rem' },
    list: { display: 'flex', flexDirection: 'column', gap: '1rem' },
    item: { display: 'flex', gap: '1.25rem', alignItems: 'flex-start', padding: '1.5rem' },
    iconBox: { width: '42px', height: '42px', borderRadius: '12px', background: 'var(--glass-heavy)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    itemTop: { display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.35rem' },
    itemTitle: { fontSize: '1.05rem', fontWeight: '700', margin: 0 },
    time: { fontSize: '0.78rem', color: 'var(--text-muted)' },
    message: { color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0, lineHeight: '1.5' },
    empty: { textAlign: 'center', padding: '4rem 2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem', color: 'var(--text-secondary)' }
};

export default Notifications;
