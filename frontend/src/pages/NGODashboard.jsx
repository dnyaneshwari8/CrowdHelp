import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fetchNGODashboard, fetchNotifications } from '../services/api';
import Skeleton from '../components/Skeleton';
import { getImageUrl } from '../utils/imageHelper';
import {
    LineElement,
    CategoryScale,
    LinearScale,
    PointElement,
    Tooltip,
    Legend,
    Chart as ChartJS
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import {
    Megaphone,
    IndianRupee,
    TrendingUp,
    Target,
    Sparkles,
    Users,
    ArrowUpRight,
    ArrowDownRight,
    CheckCircle2,
    AlertCircle
} from 'lucide-react';

ChartJS.register(LineElement, CategoryScale, LinearScale, PointElement, Tooltip, Legend);

const NGODashboard = () => {
    const [data, setData] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const loadData = async () => {
            try {
                const [res, notifs] = await Promise.all([
                    fetchNGODashboard(),
                    fetchNotifications()
                ]);
                setData(res?.data || null);
                setNotifications(notifs?.data?.notifications || []);
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load NGO dashboard data.');
            } finally {
                setLoading(false);
            }
        };
        loadData();
    }, []);

    if (loading) {
        return (
            <div style={styles.container}>
                <Skeleton width="300px" height="40px" style={{ marginBottom: '1rem' }} />
                <div style={styles.kpiGrid}>
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="card" style={styles.kpiCard}>
                            <Skeleton height="100px" />
                        </div>
                    ))}
                </div>
                <div className="card" style={styles.sectionCard}>
                    <Skeleton height="320px" />
                </div>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
                <AlertCircle size={40} color="var(--error)" style={{ marginBottom: '1rem' }} />
                <h2>Unable to load dashboard</h2>
                <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem' }}>{error || 'No data available.'}</p>
            </div>
        );
    }

    const monthlyGrowth = Number(data.monthlyGrowth || 0);

    const kpis = [
        {
            label: 'Total Raised',
            value: `₹${(data.totalAmountRaised || 0).toLocaleString('en-IN')}`,
            change: `${monthlyGrowth >= 0 ? '+' : ''}${monthlyGrowth}%`,
            trend: monthlyGrowth >= 0 ? 'up' : 'down',
            icon: <IndianRupee size={24} />,
            color: '#34a853'
        },
        {
            label: 'Active Campaigns',
            value: data.activeCampaigns || 0,
            change: `${data.totalCampaigns || 0} total`,
            trend: 'up',
            icon: <Megaphone size={24} />,
            color: 'var(--primary)'
        },
        {
            label: 'Unique Donors',
            value: data.uniqueDonors || 0,
            change: 'Supporters',
            trend: 'up',
            icon: <Users size={24} />,
            color: '#FF9800'
        },
        {
            label: 'Avg. Donation',
            value: `₹${Math.round((data.totalAmountRaised || 0) / (data.totalDonations || 1)).toLocaleString('en-IN')}`,
            change: `${data.totalDonations || 0} gifts`,
            trend: 'up',
            icon: <TrendingUp size={24} />,
            color: '#9c27b0'
        }
    ];

    const trendPoints = data.trend || [];
    const trendData = {
        labels: trendPoints.map((t) =>
            new Date(t._id.year, t._id.month - 1).toLocaleString('default', { month: 'short', year: '2-digit' })
        ),
        datasets: [
            {
                label: 'Raised (₹)',
                data: trendPoints.map((t) => t.amount),
                fill: true,
                borderColor: '#34a853',
                backgroundColor: 'rgba(52, 168, 83, 0.1)',
                tension: 0.4,
                pointRadius: 4,
                pointBackgroundColor: '#34a853'
            }
        ]
    };

    const chartOptions = {
        responsive: true,
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#1e1f20',
                titleColor: '#fff',
                bodyColor: '#fff',
                borderColor: 'rgba(255,255,255,0.1)',
                borderWidth: 1,
                padding: 12,
                displayColors: false
            }
        },
        scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: 'rgba(255,255,255,0.6)' } },
            x: { grid: { display: false }, ticks: { color: 'rgba(255,255,255,0.6)' } }
        }
    };

    const campaignPerformance = data.campaignPerformance || [];
    const recentDonations = data.recentDonations || [];

    return (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} style={styles.container}>
            <div style={styles.header}>
                <div>
                    <h1 style={styles.title}>
                        Welcome back, <span className="gradient-text">{data.organizationName || 'Partner NGO'}</span>
                    </h1>
                    <p style={styles.subtitle}>Real-time overview of your campaigns and donations.</p>
                </div>
                <div style={styles.headerActions}>
                    <Link to="/ngo/my-campaigns" className="btn btn-primary">Manage Campaigns</Link>
                </div>
            </div>

            <div style={styles.kpiGrid}>
                {kpis.map((kpi, i) => (
                    <div key={i} className="card" style={styles.kpiCard}>
                        <div style={styles.kpiHeader}>
                            <div style={{ ...styles.iconBox, backgroundColor: `${kpi.color}15`, color: kpi.color }}>
                                {kpi.icon}
                            </div>
                            <div style={{ ...styles.trendBadge, color: kpi.trend === 'up' ? 'var(--success)' : 'var(--error)' }}>
                                {kpi.trend === 'up' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                                {kpi.change}
                            </div>
                        </div>
                        <div style={styles.kpiInfo}>
                            <p style={styles.kpiLabel}>{kpi.label}</p>
                            <h3 style={styles.kpiValue}>{kpi.value}</h3>
                        </div>
                    </div>
                ))}
            </div>

            <div style={styles.dashboardGrid}>
                <div style={styles.mainCol}>
                    <div className="card" style={styles.sectionCard}>
                        <div style={styles.sectionHeader}>
                            <h3 style={styles.sectionTitle}>Donation Trend</h3>
                            <span style={{ color: monthlyGrowth >= 0 ? 'var(--success)' : 'var(--error)', fontWeight: '700' }}>
                                {monthlyGrowth >= 0 ? '+' : ''}{monthlyGrowth}% vs last month
                            </span>
                        </div>
                        {trendPoints.length > 0 ? (
                            <Line data={trendData} options={chartOptions} height={90} />
                        ) : (
                            <p style={styles.emptyText}>No completed donations recorded in the last 6 months yet.</p>
                        )}
                    </div>

                    <div className="card" style={styles.sectionCard}>
                        <div style={styles.sectionHeader}>
                            <h3 style={styles.sectionTitle}>Campaign Performance</h3>
                            <Link to="/ngo/my-campaigns" style={styles.viewAll}>View All</Link>
                        </div>
                        <div style={styles.tableWrapper}>
                            {campaignPerformance.length > 0 ? (
                                <table style={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Campaign</th>
                                            <th>Status</th>
                                            <th>Progress</th>
                                            <th>Raised</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {campaignPerformance.map((campaign) => {
                                            const goal = campaign.goalAmount || 1;
                                            const current = campaign.currentAmount || 0;
                                            const progress = Math.min(Math.round((current / goal) * 100), 100);
                                            return (
                                                <tr key={campaign._id} style={styles.tr}>
                                                    <td>
                                                        <div style={styles.campCell}>
                                                            <img src={getImageUrl(campaign.image)} alt={campaign.title} style={styles.campThumb} />
                                                            <div>
                                                                <p style={styles.campTitle}>{campaign.title}</p>
                                                                <p style={styles.campGoal}>Goal: ₹{goal.toLocaleString('en-IN')}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span style={{
                                                            ...styles.statusBadge,
                                                            backgroundColor: campaign.status === 'APPROVED' ? 'rgba(52,168,83,0.12)' : 'rgba(251,188,4,0.12)',
                                                            color: campaign.status === 'APPROVED' ? '#34a853' : '#fbbc04'
                                                        }}>
                                                            {campaign.status}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <div style={styles.progressContainer}>
                                                            <div style={styles.progressBar}>
                                                                <div style={{ ...styles.progressFill, width: `${progress}%` }} />
                                                            </div>
                                                            <span style={styles.progressText}>{progress}%</span>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <p style={styles.raisedAmt}>₹{current.toLocaleString('en-IN')}</p>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <p style={styles.emptyText}>No campaigns created yet.</p>
                            )}
                        </div>
                    </div>

                    <div className="card" style={styles.sectionCard}>
                        <div style={styles.sectionHeader}>
                            <h3 style={styles.sectionTitle}>Recent Donations</h3>
                            <Link to="/ngo/donations" style={styles.viewAll}>View All</Link>
                        </div>
                        <div style={styles.tableWrapper}>
                            {recentDonations.length > 0 ? (
                                <table style={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Donor</th>
                                            <th>Campaign</th>
                                            <th>Amount</th>
                                            <th>Date</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {recentDonations.map((donation) => {
                                            const displayName = donation.isAnonymous
                                                ? 'Anonymous Donor'
                                                : (donation.donorName || donation.userId?.name || 'Donor');
                                            const displayEmail = donation.isAnonymous
                                                ? 'Hidden'
                                                : (donation.donorEmail || donation.userId?.email || '');
                                            return (
                                                <tr key={donation._id} style={styles.tr}>
                                                    <td style={{ padding: '0.9rem 0' }}>
                                                        <div style={styles.donorCell}>
                                                            <div style={styles.donorAvatar}>{displayName.charAt(0).toUpperCase()}</div>
                                                            <div>
                                                                <p style={styles.campTitle}>{displayName}</p>
                                                                <p style={styles.campGoal}>{displayEmail}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td><p style={styles.campTitle}>{donation.campaignId?.title || 'Campaign'}</p></td>
                                                    <td><p style={styles.raisedAmt}>₹{(donation.amount || 0).toLocaleString('en-IN')}</p></td>
                                                    <td><p style={styles.campGoal}>{new Date(donation.createdAt).toLocaleDateString('en-IN')}</p></td>
                                                    <td>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--success)', fontSize: '0.8rem', fontWeight: '700' }}>
                                                            <CheckCircle2 size={14} /> Verified
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <p style={styles.emptyText}>No donations received yet.</p>
                            )}
                        </div>
                    </div>
                </div>

                <div style={styles.sideCol}>
                    <div className="card" style={styles.impactCard}>
                        <h3 style={styles.sectionTitle}>Impact Pulse</h3>
                        <div style={styles.impactList}>
                            {notifications.length > 0 ? (
                                notifications.slice(0, 5).map((notif) => (
                                    <div key={notif._id} style={styles.impactItem}>
                                        <div style={styles.impactIcon}>
                                            {notif.type === 'DONATION_RECEIVED' ? <Users size={16} /> :
                                                notif.type === 'GOAL_ACHIEVED' ? <Target size={16} /> : <Sparkles size={16} />}
                                        </div>
                                        <div>
                                            <p style={styles.impactText}>{notif.message}</p>
                                            <p style={styles.impactTime}>{new Date(notif.createdAt).toLocaleDateString('en-IN')}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p style={styles.emptyText}>No recent activity.</p>
                            )}
                        </div>
                        <Link to="/notifications" className="btn btn-secondary" style={{ width: '100%', marginTop: '1.5rem', textDecoration: 'none' }}>
                            View All Notifications
                        </Link>
                    </div>
                </div>
            </div>
        </motion.div>
    );
};

const styles = {
    container: { display: 'flex', flexDirection: 'column', gap: '2rem' },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' },
    title: { fontSize: '1.9rem', fontWeight: '800', marginBottom: '0.35rem' },
    subtitle: { color: 'var(--text-secondary)', fontSize: '0.95rem', margin: 0 },
    headerActions: { display: 'flex', gap: '1rem', alignItems: 'center' },
    kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1.25rem' },
    kpiCard: { padding: '1.4rem', display: 'flex', flexDirection: 'column', gap: '1rem' },
    kpiHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
    iconBox: { width: '44px', height: '44px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    trendBadge: { display: 'flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.78rem', fontWeight: '700', padding: '0.25rem 0.5rem', borderRadius: '8px', background: 'var(--glass)' },
    kpiInfo: { display: 'flex', flexDirection: 'column', gap: '0.2rem' },
    kpiLabel: { fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-muted)', margin: 0 },
    kpiValue: { fontSize: '1.6rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 },
    dashboardGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' },
    mainCol: { display: 'flex', flexDirection: 'column', gap: '1.5rem', gridColumn: 'span 2' },
    sectionCard: { padding: '1.5rem' },
    sectionHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', gap: '1rem', flexWrap: 'wrap' },
    sectionTitle: { fontSize: '1.1rem', fontWeight: '800', margin: 0 },
    viewAll: { color: 'var(--primary)', fontSize: '0.88rem', fontWeight: '700', textDecoration: 'none' },
    tableWrapper: { overflowX: 'auto' },
    table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
    tr: { borderBottom: '1px solid var(--border)' },
    campCell: { display: 'flex', alignItems: 'center', gap: '0.9rem', padding: '0.85rem 0' },
    campThumb: { width: '44px', height: '44px', borderRadius: '10px', objectFit: 'cover' },
    donorCell: { display: 'flex', alignItems: 'center', gap: '0.8rem' },
    donorAvatar: { width: '36px', height: '36px', borderRadius: '10px', background: 'var(--glass-heavy)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', color: 'var(--primary)' },
    campTitle: { fontSize: '0.92rem', fontWeight: '700', margin: 0, color: 'var(--text-primary)' },
    campGoal: { fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 },
    statusBadge: { padding: '0.28rem 0.7rem', borderRadius: '100px', fontSize: '0.72rem', fontWeight: '800' },
    progressContainer: { display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: '110px' },
    progressBar: { flex: 1, height: '6px', background: 'var(--glass)', borderRadius: '10px', overflow: 'hidden' },
    progressFill: { height: '100%', background: 'var(--gradient-main)', borderRadius: '10px' },
    progressText: { fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-secondary)' },
    raisedAmt: { fontWeight: '700', fontSize: '0.92rem', color: 'var(--text-primary)', margin: 0 },
    sideCol: { display: 'flex', flexDirection: 'column', gap: '1.5rem' },
    impactCard: { padding: '1.5rem' },
    impactList: { display: 'flex', flexDirection: 'column', gap: '1.25rem', marginTop: '1.25rem' },
    impactItem: { display: 'flex', gap: '0.9rem' },
    impactIcon: { width: '32px', height: '32px', borderRadius: '8px', background: 'var(--glass)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', flexShrink: 0 },
    impactText: { fontSize: '0.88rem', fontWeight: '600', margin: 0, color: 'var(--text-primary)', lineHeight: '1.4' },
    impactTime: { fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.2rem 0 0' },
    emptyText: { color: 'var(--text-muted)', fontSize: '0.9rem', padding: '1.5rem 0', textAlign: 'center' }
};

export default NGODashboard;
