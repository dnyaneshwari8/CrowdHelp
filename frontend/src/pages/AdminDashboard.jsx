import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Users, 
    Megaphone, 
    IndianRupee, 
    ShieldCheck, 
    Activity, 
    TrendingUp, 
    Search,
    Download,
    Lock,
    Unlock,
    ExternalLink,
    Filter,
    MoreVertical,
    CheckCircle2,
    XCircle,
    ArrowUpRight,
    ArrowDownRight,
    LayoutDashboard,
    AlertCircle,
    PlusCircle
} from 'lucide-react';
import { 
    fetchAllUsers, 
    fetchAllDonations, 
    fetchAdvancedAnalytics, 
    toggleBlockUser, 
    fetchAuditLogs,
    exportDonations 
} from '../services/api';
import Skeleton from '../components/Skeleton';
import DashboardLayout from '../components/DashboardLayout';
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

ChartJS.register(
    LineElement, 
    CategoryScale, 
    LinearScale, 
    PointElement, 
    Tooltip, 
    Legend
);

const AdminDashboard = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const [users, setUsers] = useState([]);
    const [donations, setDonations] = useState([]);
    const [analytics, setAnalytics] = useState(null);
    const [auditLogs, setAuditLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [exporting, setExporting] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [roleFilter, setRoleFilter] = useState('ALL');
    const initialTab = searchParams.get('tab') || 'overview';
    const [activeTab, setActiveTab] = useState(
        ['overview', 'users', 'donations', 'audit'].includes(initialTab) ? initialTab : 'overview'
    );

    useEffect(() => {
        const tabParam = searchParams.get('tab');
        if (tabParam && ['overview', 'users', 'donations', 'audit'].includes(tabParam)) {
            setActiveTab(tabParam);
        } else if (!tabParam) {
            setActiveTab('overview');
        }
    }, [searchParams]);

    const handleTabChange = (tabId) => {
        setActiveTab(tabId);
        if (tabId === 'overview') {
            setSearchParams({});
        } else {
            setSearchParams({ tab: tabId });
        }
    };

    useEffect(() => {
        const loadData = async () => {
            try {
                const [usersRes, donationsRes, analyticsRes, logsRes] = await Promise.all([
                    fetchAllUsers(),
                    fetchAllDonations(),
                    fetchAdvancedAnalytics(),
                    fetchAuditLogs()
                ]);
                setUsers(usersRes?.data?.users || []);
                setDonations(donationsRes?.data?.donations || []);
                setAnalytics(analyticsRes?.data || null);
                setAuditLogs(logsRes?.data?.logs || []);
            } catch (err) {
                setError(err.response?.data?.message || 'Error loading admin dashboard data.');
            } finally {
                setLoading(false);
            }
        };
        loadData();
    }, []);

    const handleBlockToggle = async (userId) => {
        try {
            await toggleBlockUser(userId);
            const [usersRes, logsRes] = await Promise.all([fetchAllUsers(), fetchAuditLogs()]);
            setUsers(usersRes.data.users);
            setAuditLogs(logsRes.data.logs);
        } catch (error) {
            alert(error.response?.data?.message || 'Action failed');
        }
    };

    const handleExport = async () => {
        setExporting(true);
        try {
            await exportDonations();
        } catch (error) {
            alert('Export failed. Please try again.');
        } finally {
            setExporting(false);
        }
    };

    const filteredUsers = users.filter((u) => {
        const q = searchTerm.toLowerCase();
        const matchesSearch =
            (u.name || '').toLowerCase().includes(q) ||
            (u.email || '').toLowerCase().includes(q) ||
            (u.role || '').toLowerCase().includes(q);
        const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
        return matchesSearch && matchesRole;
    });

    if (loading) return (
        <DashboardLayout role="ADMIN">
            <div style={styles.container}>
                <header style={styles.header}>
                    <div>
                        <Skeleton width="300px" height="40px" style={{ marginBottom: '1rem' }} />
                        <Skeleton width="450px" height="20px" />
                    </div>
                </header>
                <div style={styles.kpiGrid}>
                    {[1,2,3,4].map(i => (
                        <div key={i} className="card" style={styles.kpiCard}>
                            <Skeleton height="150px" />
                        </div>
                    ))}
                </div>
                <div className="card" style={{ marginTop: '2rem', padding: '2rem' }}>
                    <Skeleton height="500px" />
                </div>
            </div>
        </DashboardLayout>
    );

    const kpis = analytics ? [
        { label: 'Total Raised', value: `₹${analytics.totalAmountRaised.toLocaleString()}`, sub: 'Lifetime platform revenue', icon: <IndianRupee size={20}/>, color: 'var(--primary)', trend: `+${analytics.monthlyGrowth}%` },
        { label: 'Active Users', value: users.length, sub: `${users.filter(u => u.role === 'USER').length} donors registered`, icon: <Users size={20}/>, color: 'var(--success)', trend: 'Active' },
        { label: 'Partner NGOs', value: analytics.totalNGOs, sub: `${analytics.pendingNGOs} pending apps`, icon: <ShieldCheck size={20}/>, color: 'var(--warning)', trend: `${analytics.pendingNGOs > 0 ? 'Action Needed' : 'Verified'}` },
        { label: 'Total Campaigns', value: analytics.totalCampaigns, sub: `${analytics.pendingCampaigns} pending approval`, icon: <Megaphone size={20}/>, color: 'var(--info)', trend: 'Live' }
    ] : [];

    const trendData = {
        labels: analytics?.trend.map(t => {
            const date = new Date(t._id.year, t._id.month - 1);
            return date.toLocaleString('default', { month: 'short' });
        }) || [],
        datasets: [
            {
                label: 'Donations (₹)',
                data: analytics?.trend.map(t => t.amount) || [],
                fill: true,
                borderColor: '#4285f4',
                backgroundColor: 'rgba(66, 133, 244, 0.1)',
                tension: 0.4,
                pointRadius: 4,
                pointBackgroundColor: '#4285f4'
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
            y: {
                beginAtZero: true,
                grid: { color: 'rgba(255,255,255,0.05)' },
                ticks: { color: 'rgba(255,255,255,0.5)', font: { size: 10 } }
            },
            x: {
                grid: { display: false },
                ticks: { color: 'rgba(255,255,255,0.5)', font: { size: 10 } }
            }
        }
    };

    return (
        <DashboardLayout role="ADMIN">
            <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                style={styles.container}
            >
                <header style={styles.header}>
                    <div style={styles.headerTitle}>
                        <div style={styles.headerBadge}><LayoutDashboard size={14}/> System Admin</div>
                        <h1 style={styles.title}>Admin <span className="gradient-text">Dashboard</span></h1>
                        <p style={styles.subtitle}>Real-time overview of platform activity, donations, and growth.</p>
                    </div>
                    <div style={styles.headerActions}>
                        <Link to="/admin/campaigns" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none' }}>
                            <PlusCircle size={18} /> Manage Campaigns
                        </Link>
                        <button onClick={handleExport} disabled={exporting} className="btn btn-secondary">
                            <Download size={18} /> {exporting ? 'Exporting...' : 'Export CSV'}
                        </button>
                    </div>
                </header>

                {error && (
                    <div style={{ background: 'rgba(234,67,53,0.1)', border: '1px solid var(--error)', color: 'var(--error)', padding: '0.9rem 1.2rem', borderRadius: '12px' }}>
                        {error}
                    </div>
                )}

            {/* KPI Cards */}
            <div style={styles.kpiGrid}>
                {kpis.map((kpi, i) => (
                    <motion.div 
                        key={i}
                        whileHover={{ y: -5 }}
                        className="card" 
                        style={styles.kpiCard}
                    >
                        <div style={styles.kpiTop}>
                            <div style={{...styles.iconWrapper, background: `${kpi.color}15`, color: kpi.color}}>
                                {kpi.icon}
                            </div>
                            <span style={{...styles.trend, color: kpi.trend.includes('+') ? 'var(--success)' : 'var(--error)'}}>
                                {kpi.trend} {kpi.trend.includes('+') ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>}
                            </span>
                        </div>
                        <div style={styles.kpiBottom}>
                            <h3 style={styles.kpiValue}>{kpi.value}</h3>
                            <p style={styles.kpiLabel}>{kpi.label}</p>
                            <p style={styles.kpiSub}>{kpi.sub}</p>
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* Tab Navigation */}
            <div style={styles.tabContainer}>
                <div style={styles.tabs}>
                    {[
                        { id: 'overview', label: 'Overview', icon: <Activity size={18}/> },
                        { id: 'users', label: 'User Management', icon: <Users size={18}/> },
                        { id: 'donations', label: 'Financials', icon: <IndianRupee size={18}/> },
                        { id: 'audit', label: 'Security Logs', icon: <ShieldCheck size={18}/> }
                    ].map(tab => (
                        <button 
                            key={tab.id}
                            onClick={() => handleTabChange(tab.id)}
                            style={{
                                ...styles.tabItem,
                                color: activeTab === tab.id ? 'var(--primary)' : 'var(--text-secondary)',
                                borderBottomColor: activeTab === tab.id ? 'var(--primary)' : 'transparent'
                            }}
                        >
                            {tab.icon} {tab.label}
                        </button>
                    ))}
                </div>
            </div>

            <AnimatePresence mode="wait">
                <motion.div 
                    key={activeTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                    style={styles.tabContent}
                >
                    {activeTab === 'overview' && (
                        <div style={styles.overviewGrid}>
                            <div className="card" style={styles.sectionCard}>
                                <div style={styles.sectionHeader}>
                                    <h3 style={styles.sectionTitle}>Donation Trend</h3>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <TrendingUp size={16} color="var(--success)"/>
                                        <span style={{color: 'var(--success)', fontWeight: '700'}}>+{analytics?.monthlyGrowth}%</span>
                                        <span style={{color: 'var(--text-muted)', fontSize: '0.85rem'}}>vs last month</span>
                                    </div>
                                </div>
                                <div style={{ marginBottom: '2rem' }}>
                                    <Line data={trendData} options={chartOptions} height={80} />
                                </div>
                            </div>

                            <div className="card" style={styles.sectionCard}>
                                <div style={styles.sectionHeader}>
                                    <h3 style={styles.sectionTitle}>Action Queue</h3>
                                    <span style={styles.alertCount}>
                                        {(analytics?.pendingNGOs || 0) + (analytics?.pendingCampaigns || 0) + (analytics?.openSupportMessages || 0)} Pending
                                    </span>
                                </div>
                                <div style={styles.alertList}>
                                    <Link to="/admin/ngo-applications" style={{ ...styles.alertItem, textDecoration: 'none', color: 'inherit' }}>
                                        <div style={{ ...styles.alertIcon, color: 'var(--warning)' }}><AlertCircle size={18}/></div>
                                        <div>
                                            <p style={styles.alertTitle}>{analytics?.pendingNGOs || 0} pending NGO application(s)</p>
                                            <p style={styles.alertTime}>Review organization verifications</p>
                                        </div>
                                    </Link>
                                    <Link to="/admin/campaign-approvals" style={{ ...styles.alertItem, textDecoration: 'none', color: 'inherit' }}>
                                        <div style={{ ...styles.alertIcon, color: 'var(--primary)' }}><Megaphone size={18}/></div>
                                        <div>
                                            <p style={styles.alertTitle}>{analytics?.pendingCampaigns || 0} pending campaign approval(s)</p>
                                            <p style={styles.alertTime}>Moderate submitted fundraising drives</p>
                                        </div>
                                    </Link>
                                    <Link to="/admin/support" style={{ ...styles.alertItem, textDecoration: 'none', color: 'inherit' }}>
                                        <div style={{ ...styles.alertIcon, color: 'var(--error)' }}><Activity size={18}/></div>
                                        <div>
                                            <p style={styles.alertTitle}>{analytics?.openSupportMessages || 0} new support message(s)</p>
                                            <p style={styles.alertTime}>Respond to user inquiries</p>
                                        </div>
                                    </Link>
                                </div>
                                <div style={styles.statsRow}>
                                    <div style={styles.miniStat}>
                                        <p style={styles.miniLabel}>This Month</p>
                                        <p style={{ ...styles.miniValue, color: 'var(--success)' }}>₹{(analytics?.monthlyAmount || 0).toLocaleString('en-IN')}</p>
                                    </div>
                                    <div style={styles.miniStat}>
                                        <p style={styles.miniLabel}>Donations (Mo.)</p>
                                        <p style={styles.miniValue}>{analytics?.monthlyCount || 0}</p>
                                    </div>
                                    <div style={styles.miniStat}>
                                        <p style={styles.miniLabel}>Unique Donors</p>
                                        <p style={styles.miniValue}>{analytics?.totalDonors || 0}</p>
                                    </div>
                                </div>
                            </div>

                            <div className="card" style={{ ...styles.sectionCard, gridColumn: '1 / -1' }}>
                                <div style={styles.sectionHeader}>
                                    <h3 style={styles.sectionTitle}>Top Campaigns</h3>
                                    <Link to="/admin/campaigns" style={{ color: 'var(--primary)', fontWeight: '700', textDecoration: 'none', fontSize: '0.88rem' }}>Manage All</Link>
                                </div>
                                <div style={styles.tableWrapper}>
                                    <table style={styles.table}>
                                        <thead>
                                            <tr>
                                                <th>Campaign</th>
                                                <th>Raised</th>
                                                <th>Goal</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(analytics?.campaignStats || []).map(camp => (
                                                <tr key={camp._id} style={styles.tr}>
                                                    <td style={{ fontWeight: '600', padding: '0.85rem 0' }}>{camp.title}</td>
                                                    <td>
                                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                            <span style={{ color: 'var(--success)', fontWeight: '700' }}>₹{(camp.currentAmount || 0).toLocaleString('en-IN')}</span>
                                                            <div style={styles.ngoProgress}>
                                                                <div style={{ 
                                                                    ...styles.ngoFill, 
                                                                    width: `${Math.min(((camp.currentAmount || 0) / (camp.goalAmount || 1)) * 100, 100)}%` 
                                                                }}></div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td style={{ color: 'var(--text-muted)' }}>₹{(camp.goalAmount || 0).toLocaleString('en-IN')}</td>
                                                    <td>
                                                        <span style={{ 
                                                            ...styles.statusBadge, 
                                                            backgroundColor: camp.status === 'APPROVED' || camp.status === 'COMPLETED' ? 'rgba(52, 168, 83, 0.1)' : 'rgba(251, 188, 4, 0.1)', 
                                                            color: camp.status === 'APPROVED' || camp.status === 'COMPLETED' ? 'var(--success)' : 'var(--warning)' 
                                                        }}>
                                                            {camp.status || 'UNKNOWN'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'users' && (
                        <div className="card" style={styles.sectionCard}>
                            <div style={styles.tableTop}>
                                <div style={styles.searchWrapper}>
                                    <Search size={18} />
                                    <input 
                                        type="text" 
                                        placeholder="Search users by name, email or role..." 
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        style={styles.searchInput}
                                    />
                                </div>
                                <div style={styles.tableFilters}>
                                    <select
                                        value={roleFilter}
                                        onChange={(e) => setRoleFilter(e.target.value)}
                                        style={{ ...styles.filterBtn, padding: '0.65rem 1rem', width: 'auto' }}
                                    >
                                        <option value="ALL">All Roles</option>
                                        <option value="USER">Donors</option>
                                        <option value="NGO">NGOs</option>
                                        <option value="ADMIN">Admins</option>
                                    </select>
                                </div>
                            </div>
                            
                            <div style={styles.tableWrapper}>
                                <table style={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Member</th>
                                            <th>Account Status</th>
                                            <th>Role</th>
                                            <th>Joined</th>
                                            <th>Security</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredUsers.map(u => (
                                            <tr key={u._id} style={styles.tr}>
                                                <td>
                                                    <div style={styles.userCell}>
                                                        <div style={styles.userAvatarSmall}>{(u.name || u.email || 'U').charAt(0).toUpperCase()}</div>
                                                        <div>
                                                            <p style={styles.userName}>{u.name}</p>
                                                            <p style={styles.userEmail}>{u.email}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span style={{
                                                        ...styles.statusBadge,
                                                        backgroundColor: u.isBlocked ? 'rgba(234, 67, 53, 0.1)' : 'rgba(52, 168, 83, 0.1)',
                                                        color: u.isBlocked ? 'var(--error)' : 'var(--success)'
                                                    }}>
                                                        {u.isBlocked ? 'Blocked' : 'Active'}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span style={styles.roleBadge}>{u.role}</span>
                                                </td>
                                                <td>{u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : 'N/A'}</td>
                                                <td>
                                                    <button 
                                                        onClick={() => handleBlockToggle(u._id)}
                                                        style={{...styles.actionBtn, color: u.isBlocked ? 'var(--success)' : 'var(--error)'}}
                                                    >
                                                        {u.isBlocked ? <Unlock size={18}/> : <Lock size={18}/>}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'donations' && (
                        <div className="card" style={styles.sectionCard}>
                            <h3 style={styles.sectionTitle}>Transaction History</h3>
                            <div style={styles.tableWrapper}>
                                <table style={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>Donor</th>
                                            <th>Campaign</th>
                                            <th>Amount</th>
                                            <th>Status</th>
                                            <th>Date</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {donations.map(d => (
                                            <tr key={d._id} style={styles.tr}>
                                                <td>
                                                    <div style={styles.userCell}>
                                                        <div>
                                                            <p style={styles.userName}>{d.donorName}</p>
                                                            <p style={styles.userEmail}>{d.donorEmail}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>{d.campaignId?.title || 'General'}</td>
                                                <td>₹{d.amount.toLocaleString()}</td>
                                                <td>
                                                    <span style={{ 
                                                        ...styles.statusBadge, 
                                                        backgroundColor: d.status === 'completed' ? 'rgba(52, 168, 83, 0.1)' : 'rgba(251, 188, 4, 0.1)',
                                                        color: d.status === 'completed' ? 'var(--success)' : 'var(--warning)'
                                                    }}>
                                                        {d.status}
                                                    </span>
                                                </td>
                                                <td>{new Date(d.createdAt).toLocaleDateString()}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'audit' && (
                        <div className="card" style={styles.sectionCard}>
                            <div style={styles.sectionHeader}>
                                <h3 style={styles.sectionTitle}>System Security Audit Logs</h3>
                            </div>
                            <div style={styles.auditList}>
                                {auditLogs.map(log => (
                                    <div key={log._id} style={styles.auditItem}>
                                        <div style={styles.auditIcon}><Activity size={16}/></div>
                                        <div style={styles.auditMain}>
                                            <p style={styles.auditAction}>{log.action.replace(/_/g, ' ')}</p>
                                            <p style={styles.auditDetails}>{log.details}</p>
                                            <p style={styles.auditMeta}>
                                                <strong>{log.performedBy?.name || 'System'}</strong> • {new Date(log.createdAt).toLocaleString()}
                                            </p>
                                        </div>
                                        <div style={styles.auditTag}>{log.action.split('_')[0]}</div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>
            </motion.div>
        </DashboardLayout>
    );
};

const styles = {
    container: { display: 'flex', flexDirection: 'column', gap: '2.5rem', padding: '1rem 0 4rem' },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
    headerTitle: { textAlign: 'left' },
    headerBadge: { display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.8rem', background: 'var(--glass)', border: '1px solid var(--border)', borderRadius: '100px', fontSize: '0.75rem', fontWeight: '800', color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem' },
    title: { fontSize: '2.5rem', fontWeight: '900', marginBottom: '0.5rem' },
    subtitle: { color: 'var(--text-secondary)', fontSize: '1rem' },
    headerActions: { display: 'flex', gap: '1rem' },
    kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.5rem' },
    kpiCard: { padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' },
    kpiTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    iconWrapper: { width: '44px', height: '44px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    trend: { fontSize: '0.8rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.2rem' },
    kpiBottom: { display: 'flex', flexDirection: 'column', gap: '0.2rem' },
    kpiValue: { fontSize: '1.75rem', fontWeight: '800', margin: 0 },
    kpiLabel: { fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0 },
    kpiSub: { fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 },
    tabContainer: { borderBottom: '1px solid var(--border)' },
    tabs: { display: 'flex', gap: '2rem' },
    tabItem: { background: 'none', border: 'none', borderBottom: '2px solid transparent', padding: '1rem 0.5rem', cursor: 'pointer', fontSize: '0.95rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.75rem', transition: 'all 0.2s' },
    tabContent: { marginTop: '0.5rem' },
    overviewGrid: { display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '1.5rem' },
    sectionCard: { padding: '1.75rem' },
    sectionHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.75rem' },
    sectionTitle: { fontSize: '1.1rem', fontWeight: '800', margin: 0 },
    chartPlaceholder: { height: '240px', background: 'var(--glass)', borderRadius: '20px', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem' },
    statsRow: { display: 'flex', justifyContent: 'space-around', padding: '1rem', background: 'var(--glass)', borderRadius: '16px' },
    miniStat: { textAlign: 'center' },
    miniLabel: { fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' },
    miniValue: { fontSize: '1.1rem', fontWeight: '800' },
    alertCount: { background: 'var(--error)', color: '#fff', fontSize: '0.7rem', fontWeight: '800', padding: '0.25rem 0.6rem', borderRadius: '100px' },
    alertList: { display: 'flex', flexDirection: 'column', gap: '1.25rem' },
    alertItem: { display: 'flex', gap: '1rem', alignItems: 'flex-start' },
    alertIcon: { width: '36px', height: '36px', background: 'var(--glass)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    alertTitle: { fontSize: '0.9rem', fontWeight: '600', margin: 0, lineHeight: '1.4' },
    alertTime: { fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 },
    divider: { height: '1px', background: 'var(--border)', margin: '1.5rem 0' },
    ngoList: { display: 'flex', flexDirection: 'column', gap: '1.25rem' },
    ngoItem: { display: 'flex', alignItems: 'center', gap: '1rem' },
    ngoAvatar: { width: '36px', height: '36px', background: 'var(--glass-heavy)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', color: 'var(--primary)' },
    ngoName: { fontSize: '0.9rem', fontWeight: '700', margin: 0 },
    ngoProgress: { height: '6px', background: 'var(--glass)', borderRadius: '10px', marginTop: '0.4rem', overflow: 'hidden' },
    ngoFill: { height: '100%', background: 'var(--gradient-main)', borderRadius: '10px' },
    ngoValue: { fontSize: '0.9rem', fontWeight: '700', color: 'var(--primary)' },
    tableTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' },
    searchWrapper: { position: 'relative', flex: 1, maxWidth: '400px', display: 'flex', alignItems: 'center' },
    searchInput: { paddingLeft: '3rem', background: 'var(--glass)', borderRadius: '14px' },
    tableFilters: { display: 'flex', gap: '1rem' },
    filterBtn: { background: 'var(--glass)', border: '1px solid var(--border)', padding: '0.75rem 1.25rem', borderRadius: '14px', fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.6rem' },
    tableWrapper: { overflowX: 'auto' },
    table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
    tr: { borderBottom: '1px solid var(--border)', transition: 'background 0.2s' },
    userCell: { display: 'flex', alignItems: 'center', gap: '1rem', padding: '1rem 0' },
    userAvatarSmall: { width: '40px', height: '40px', background: 'var(--primary)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#000', fontWeight: '800' },
    userName: { fontWeight: '700', fontSize: '0.95rem', margin: 0 },
    userEmail: { fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 },
    statusBadge: { padding: '0.35rem 0.8rem', borderRadius: '100px', fontSize: '0.75rem', fontWeight: '800' },
    roleBadge: { padding: '0.35rem 0.8rem', background: 'var(--glass)', border: '1px solid var(--border)', borderRadius: '100px', fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-secondary)' },
    actionBtn: { background: 'none', border: 'none', cursor: 'pointer', padding: '0.5rem', borderRadius: '8px', transition: 'all 0.2s' },
    auditList: { display: 'flex', flexDirection: 'column', gap: '0.75rem' },
    auditItem: { display: 'flex', alignItems: 'center', gap: '1.25rem', padding: '1.25rem', borderRadius: '16px', border: '1px solid var(--border)', background: 'var(--glass)' },
    auditIcon: { width: '40px', height: '40px', background: 'var(--bg-dark)', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)', flexShrink: 0 },
    auditMain: { flex: 1 },
    auditAction: { fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-primary)', margin: 0, textTransform: 'capitalize' },
    auditDetails: { fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0.2rem 0' },
    auditMeta: { fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 },
    auditTag: { fontSize: '0.65rem', fontWeight: '800', padding: '0.25rem 0.6rem', background: 'var(--glass-heavy)', borderRadius: '6px', color: 'var(--text-muted)', textTransform: 'uppercase' }
};

export default AdminDashboard;
