import React, { useState, useEffect } from 'react';
import { fetchNGOAnalytics } from '../services/api';
import Spinner from '../components/Spinner';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Title,
    Tooltip,
    Legend,
    PointElement,
    LineElement,
    ArcElement
} from 'chart.js';
import { Line, Bar, Pie } from 'react-chartjs-2';
import { TrendingUp, PieChart, BarChart3, Sparkles, AlertCircle } from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, ArcElement, Title, Tooltip, Legend);

const NGOAnalytics = () => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const loadAnalytics = async () => {
            try {
                const res = await fetchNGOAnalytics();
                setData(res?.data || null);
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load NGO analytics.');
            } finally {
                setLoading(false);
            }
        };
        loadAnalytics();
    }, []);

    if (loading) return <Spinner message="Loading analytics..." />;

    if (error || !data) {
        return (
            <div className="card" style={{ padding: '3rem', textAlign: 'center' }}>
                <AlertCircle size={40} color="var(--error)" style={{ marginBottom: '1rem' }} />
                <h2>Analytics unavailable</h2>
                <p style={{ color: 'var(--text-secondary)' }}>{error || 'No analytics data found.'}</p>
            </div>
        );
    }

    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const getMonthName = (monthNum) => months[(monthNum || 1) - 1] || '';

    const monthlyTrend = data.monthlyTrend || [];
    const categoryDist = data.categoryDist || [];
    const performance = data.performance || [];

    const trendData = {
        labels: monthlyTrend.map((t) => `${getMonthName(t._id?.month)} ${t._id?.year || ''}`),
        datasets: [{
            label: 'Donations Received (₹)',
            data: monthlyTrend.map((t) => t.amount || 0),
            borderColor: '#8ab4f8',
            backgroundColor: 'rgba(138, 180, 248, 0.2)',
            fill: true,
            tension: 0.4
        }]
    };

    const categoryData = {
        labels: categoryDist.map((c) => c._id || 'Other'),
        datasets: [{
            data: categoryDist.map((c) => c.count || 0),
            backgroundColor: ['#8ab4f8', '#4CAF50', '#FF9800', '#F44336', '#9C27B0', '#00BCD4'],
            borderWidth: 0
        }]
    };

    const performanceData = {
        labels: performance.map((p) => (p.title || 'Campaign').slice(0, 18)),
        datasets: [
            { label: 'Raised (₹)', data: performance.map((p) => p.currentAmount || 0), backgroundColor: '#8ab4f8', borderRadius: 8 },
            { label: 'Goal (₹)', data: performance.map((p) => p.goalAmount || 0), backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 8 }
        ]
    };

    return (
        <div style={styles.container}>
            <div style={styles.pageHeader}>
                <div style={styles.badge}>
                    <Sparkles size={14} /> <span>Impact Insights</span>
                </div>
                <h1 style={styles.mainTitle}>Analytics <span style={styles.gradientText}>Dashboard</span></h1>
                <p style={styles.subtitle}>Visualize your organization's real-time growth and campaign performance.</p>
            </div>

            <div style={styles.chartGrid}>
                <div className="card" style={{ ...styles.chartCard, gridColumn: '1 / -1' }}>
                    <h3 style={styles.chartTitle}><TrendingUp size={20} color="var(--primary)" /> Donation Trends</h3>
                    <div style={styles.lineWrapper}>
                        {monthlyTrend.length > 0 ? (
                            <Line data={trendData} options={{ responsive: true, maintainAspectRatio: false }} />
                        ) : (
                            <p style={styles.empty}>No donation trend data yet.</p>
                        )}
                    </div>
                </div>

                <div className="card" style={styles.chartCard}>
                    <h3 style={styles.chartTitle}><PieChart size={20} color="#4CAF50" /> Campaigns by Category</h3>
                    <div style={styles.pieWrapper}>
                        {categoryDist.length > 0 ? (
                            <Pie data={categoryData} options={{ responsive: true }} />
                        ) : (
                            <p style={styles.empty}>No campaigns created yet.</p>
                        )}
                    </div>
                </div>

                <div className="card" style={styles.chartCard}>
                    <h3 style={styles.chartTitle}><BarChart3 size={20} color="#FF9800" /> Top Campaign Performance</h3>
                    <div style={styles.barWrapper}>
                        {performance.length > 0 ? (
                            <Bar data={performanceData} options={{ responsive: true, maintainAspectRatio: false }} />
                        ) : (
                            <p style={styles.empty}>No campaign performance data yet.</p>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

const styles = {
    container: { paddingBottom: '3rem' },
    pageHeader: { padding: '0 0 1.5rem', textAlign: 'left', marginBottom: '1.5rem' },
    badge: { display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.45rem 1.1rem', borderRadius: '100px', background: 'var(--glass)', border: '1px solid var(--border)', fontSize: '0.85rem', fontWeight: '600', color: 'var(--primary)', marginBottom: '1rem' },
    mainTitle: { fontSize: '2.5rem', fontWeight: '800', marginBottom: '0.5rem' },
    gradientText: { background: 'var(--gradient-main)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' },
    subtitle: { fontSize: '1rem', color: 'var(--text-secondary)' },
    chartGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem' },
    chartCard: { padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' },
    chartTitle: { display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '1.15rem', margin: 0 },
    lineWrapper: { height: '320px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    barWrapper: { height: '280px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    pieWrapper: { height: '280px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    empty: { color: 'var(--text-muted)', textAlign: 'center' }
};

export default NGOAnalytics;
