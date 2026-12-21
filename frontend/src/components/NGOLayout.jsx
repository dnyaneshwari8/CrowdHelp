import React, { useState, useEffect } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { fetchNotifications } from '../services/api';
import {
    LayoutDashboard,
    Megaphone,
    IndianRupee,
    BarChart3,
    User,
    ChevronRight,
    Menu,
    X,
    FileText,
    Bell,
    HelpCircle
} from 'lucide-react';

const NGOLayout = () => {
    const { user } = useAuth();
    const location = useLocation();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    useEffect(() => {
        const loadUnread = async () => {
            try {
                const res = await fetchNotifications();
                setUnreadCount(res?.data?.unreadCount || 0);
            } catch {
                // Non-fatal
            }
        };
        loadUnread();
    }, [location.pathname]);

    const menuItems = [
        { path: '/ngo/dashboard', icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
        { path: '/ngo/my-campaigns', icon: <Megaphone size={20} />, label: 'Campaigns' },
        { path: '/ngo/donations', icon: <IndianRupee size={20} />, label: 'Donations' },
        { path: '/ngo/analytics', icon: <BarChart3 size={20} />, label: 'Analytics' },
        { path: '/ngo/documents', icon: <FileText size={20} />, label: 'Documents' }
    ];

    const bottomItems = [
        { path: '/profile', icon: <User size={20} />, label: 'Profile' },
        { path: '/contact', icon: <HelpCircle size={20} />, label: 'Help & Support' }
    ];

    const activeLabel = menuItems.find((m) => m.path === location.pathname)?.label || 'Overview';
    const avatarLetter = (user?.organizationName || user?.name || 'N').charAt(0).toUpperCase();

    return (
        <div style={styles.container}>
            {/* Mobile Header Toggle */}
            <div style={styles.mobileHeader} className="ngo-mobile-header">
                <h3 style={styles.logoText}>{user?.organizationName || 'NGO Hub'}</h3>
                <button
                    type="button"
                    style={styles.mobileToggle}
                    onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    aria-label="Toggle NGO menu"
                >
                    {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
                </button>
            </div>

            {/* Sidebar */}
            <aside
                style={{
                    ...styles.sidebar,
                    transform: isMobileMenuOpen ? 'translateX(0)' : undefined
                }}
                className="ngo-sidebar"
            >
                <div style={styles.sidebarHeader}>
                    <div style={styles.brand}>
                        <div style={styles.logoIcon}>N</div>
                        <h3 style={styles.logoText}>NGO Hub</h3>
                    </div>
                </div>

                <div style={styles.navSection}>
                    <p style={styles.sectionLabel}>Main Menu</p>
                    <nav style={styles.nav}>
                        {menuItems.map((item) => {
                            const isActive = location.pathname === item.path;
                            return (
                                <Link
                                    key={item.path}
                                    to={item.path}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                    style={{
                                        ...styles.navLink,
                                        backgroundColor: isActive ? 'var(--glass-heavy)' : 'transparent',
                                        color: isActive ? 'var(--primary)' : 'var(--text-secondary)'
                                    }}
                                >
                                    <span style={styles.iconBox}>{item.icon}</span>
                                    <span>{item.label}</span>
                                    {isActive && <motion.div layoutId="ngo-active-dot" style={styles.activeDot} />}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                <div style={styles.navSection}>
                    <p style={styles.sectionLabel}>Account</p>
                    <nav style={styles.nav}>
                        {bottomItems.map((item) => (
                            <Link
                                key={item.path}
                                to={item.path}
                                onClick={() => setIsMobileMenuOpen(false)}
                                style={styles.navLink}
                            >
                                <span style={styles.iconBox}>{item.icon}</span>
                                <span>{item.label}</span>
                            </Link>
                        ))}
                    </nav>
                </div>

                <div style={styles.sidebarFooter}>
                    <div style={styles.upgradeCard}>
                        <p style={styles.upgradeTitle}>Verified NGO</p>
                        <p style={styles.upgradeText}>Trusted by the CrowdHelp community.</p>
                    </div>
                </div>
            </aside>

            {/* Mobile Overlay */}
            <AnimatePresence>
                {isMobileMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        style={styles.overlay}
                        onClick={() => setIsMobileMenuOpen(false)}
                    />
                )}
            </AnimatePresence>

            <div style={styles.mainContent} className="ngo-main-content">
                <div style={styles.topBar}>
                    <div style={styles.breadcrumb}>
                        <span>NGO Hub</span>
                        <ChevronRight size={14} />
                        <span style={{ color: 'var(--text-primary)' }}>{activeLabel}</span>
                    </div>
                    <div style={styles.topActions}>
                        <Link to="/notifications" style={styles.iconAction} aria-label="Notifications">
                            <Bell size={18} />
                            {unreadCount > 0 && <span style={styles.badge}>{unreadCount > 9 ? '9+' : unreadCount}</span>}
                        </Link>
                        <Link to="/profile" style={styles.userBadge} title="My Profile">
                            <div style={styles.userAvatar}>{avatarLetter}</div>
                        </Link>
                    </div>
                </div>
                <div style={styles.contentInner}>
                    <Outlet />
                </div>
            </div>
        </div>
    );
};

const styles = {
    container: { display: 'flex', minHeight: 'calc(100vh - 76px)', backgroundColor: 'var(--bg-dark)', position: 'relative' },
    mobileHeader: {
        padding: '1rem 1.25rem',
        backgroundColor: 'var(--bg-surface)',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottom: '1px solid var(--border)',
        width: '100%',
        position: 'sticky',
        top: '72px',
        zIndex: 910
    },
    sidebar: {
        width: '260px',
        background: 'var(--bg-surface)',
        borderRight: '1px solid var(--border)',
        padding: '2rem 1.25rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '2rem',
        position: 'fixed',
        top: '72px',
        left: 0,
        bottom: 0,
        zIndex: 920,
        overflowY: 'auto',
        transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
    },
    sidebarHeader: { marginBottom: '0.25rem' },
    brand: { display: 'flex', alignItems: 'center', gap: '0.75rem' },
    logoIcon: { width: '32px', height: '32px', background: 'var(--gradient-main)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontWeight: '900' },
    logoText: { fontSize: '1.15rem', fontWeight: '800', margin: 0 },
    navSection: { display: 'flex', flexDirection: 'column', gap: '0.75rem' },
    sectionLabel: { fontSize: '0.7rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--text-muted)', paddingLeft: '1rem' },
    nav: { display: 'flex', flexDirection: 'column', gap: '0.35rem' },
    navLink: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.9rem',
        padding: '0.75rem 1rem',
        borderRadius: '12px',
        textDecoration: 'none',
        color: 'var(--text-secondary)',
        transition: 'all 0.2s ease',
        position: 'relative',
        fontSize: '0.93rem',
        fontWeight: '600'
    },
    iconBox: { display: 'flex', alignItems: 'center', justifyContent: 'center' },
    activeDot: { position: 'absolute', right: '12px', width: '6px', height: '6px', background: 'var(--primary)', borderRadius: '50%' },
    sidebarFooter: { marginTop: 'auto' },
    upgradeCard: { background: 'var(--glass)', border: '1px solid var(--border)', padding: '1rem', borderRadius: '16px' },
    upgradeTitle: { fontSize: '0.88rem', fontWeight: '800', marginBottom: '0.25rem' },
    upgradeText: { fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 },
    mainContent: { flex: 1, minHeight: 'calc(100vh - 76px)', display: 'flex', flexDirection: 'column', width: '100%' },
    topBar: { height: '68px', padding: '0 2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', backgroundColor: 'rgba(15, 17, 20, 0.5)', backdropFilter: 'blur(10px)' },
    breadcrumb: { display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-muted)' },
    topActions: { display: 'flex', alignItems: 'center', gap: '1rem' },
    iconAction: { position: 'relative', background: 'var(--glass)', border: '1px solid var(--border)', width: '38px', height: '38px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', textDecoration: 'none' },
    badge: { position: 'absolute', top: '-4px', right: '-4px', background: 'var(--error)', color: '#fff', fontSize: '0.62rem', fontWeight: '800', borderRadius: '999px', padding: '1px 5px' },
    userBadge: { display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none' },
    userAvatar: { width: '38px', height: '38px', background: 'var(--gradient-main)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontWeight: '800' },
    contentInner: { padding: '2rem', flex: 1 },
    overlay: { position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 915 },
    mobileToggle: { background: 'none', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', padding: '0.4rem' }
};

export default NGOLayout;
