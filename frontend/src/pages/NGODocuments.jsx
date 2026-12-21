import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { fetchNGODocuments } from '../services/api';
import { getImageUrl } from '../utils/imageHelper';
import Skeleton from '../components/Skeleton';
import {
    FileText,
    Download,
    Clock,
    CheckCircle,
    XCircle,
    Shield,
    Info,
    AlertTriangle,
    AlertCircle
} from 'lucide-react';

const NGODocuments = () => {
    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const loadDocs = async () => {
            try {
                const res = await fetchNGODocuments();
                setApplications(res?.data?.applications || []);
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load verification documents.');
            } finally {
                setLoading(false);
            }
        };
        loadDocs();
    }, []);

    const getStatusBadge = (status) => {
        switch (status) {
            case 'APPROVED':
                return { bg: 'rgba(52,168,83,0.1)', color: '#34a853', icon: <CheckCircle size={14} />, label: 'Verified' };
            case 'REJECTED':
                return { bg: 'rgba(234,67,53,0.1)', color: '#ea4335', icon: <XCircle size={14} />, label: 'Rejected' };
            default:
                return { bg: 'rgba(251,188,4,0.1)', color: '#fbbc04', icon: <Clock size={14} />, label: 'Under Review' };
        }
    };

    if (loading) {
        return (
            <div style={styles.container}>
                <Skeleton width="300px" height="40px" style={{ marginBottom: '2rem' }} />
                <div style={styles.grid}>
                    {[1, 2].map((i) => <Skeleton key={i} height="260px" borderRadius="24px" />)}
                </div>
            </div>
        );
    }

    return (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} style={styles.container}>
            <header style={styles.header}>
                <h1 style={styles.title}>Verification <span className="gradient-text">Documents</span></h1>
                <p style={styles.subtitle}>Manage your organization's legal documents and verification status.</p>
            </header>

            {error && (
                <div style={styles.errorBox}>
                    <AlertCircle size={18} /> <span>{error}</span>
                </div>
            )}

            <div style={styles.alertBox}>
                <Shield size={24} color="var(--primary)" />
                <div>
                    <h4 style={styles.alertTitle}>Verification Security</h4>
                    <p style={styles.alertText}>Uploaded documents are stored securely and reviewed by administrators for organization verification.</p>
                </div>
            </div>

            <div style={styles.section}>
                <h2 style={styles.sectionTitle}>Registration Certificates</h2>
                <div style={styles.grid}>
                    {applications.length > 0 ? (
                        applications.map((app) => {
                            const status = getStatusBadge(app.status);
                            return (
                                <motion.div key={app._id} style={styles.docCard} whileHover={{ y: -4 }}>
                                    <div style={styles.cardHeader}>
                                        <div style={styles.docIcon}>
                                            <FileText size={24} color="var(--primary)" />
                                        </div>
                                        <div style={{ ...styles.statusBadge, backgroundColor: status.bg, color: status.color }}>
                                            {status.icon} {status.label}
                                        </div>
                                    </div>

                                    <div style={styles.cardBody}>
                                        <h3 style={styles.docName}>{app.organizationName || 'NGO Registration Certificate'}</h3>
                                        <p style={styles.docMeta}>Uploaded on: {new Date(app.createdAt).toLocaleDateString('en-IN')}</p>
                                        <p style={styles.docMeta}>Reg No: {app.registrationNumber}</p>

                                        {app.adminRemarks && (
                                            <div style={styles.remarksBox}>
                                                <Info size={14} />
                                                <p style={styles.remarksText}>Admin Remark: {app.adminRemarks}</p>
                                            </div>
                                        )}
                                    </div>

                                    <div style={styles.cardFooter}>
                                        {app.certificate ? (
                                            <a
                                                href={getImageUrl(app.certificate)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                style={styles.downloadBtn}
                                            >
                                                <Download size={18} /> View Document
                                            </a>
                                        ) : (
                                            <div style={styles.missingDoc}>
                                                <AlertTriangle size={16} /> No file attached
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            );
                        })
                    ) : (
                        <div style={styles.emptyState}>
                            <FileText size={48} color="var(--text-muted)" />
                            <p>No documents found.</p>
                        </div>
                    )}
                </div>
            </div>

            <div style={styles.helpSection}>
                <h3 style={styles.helpTitle}>Need to update your documents?</h3>
                <p style={styles.helpText}>Contact our support team to request document updates or re-verification.</p>
                <Link to="/contact" className="btn btn-secondary" style={{ textDecoration: 'none' }}>Contact Support</Link>
            </div>
        </motion.div>
    );
};

const styles = {
    container: { maxWidth: '1200px', margin: '0 auto' },
    header: { marginBottom: '2rem' },
    title: { fontSize: '2.2rem', fontWeight: '800', marginBottom: '0.4rem' },
    subtitle: { color: 'var(--text-secondary)', fontSize: '1rem' },
    errorBox: { display: 'flex', alignItems: 'center', gap: '0.6rem', background: 'rgba(234,67,53,0.1)', border: '1px solid var(--error)', color: 'var(--error)', padding: '0.9rem 1.2rem', borderRadius: '12px', marginBottom: '1.5rem' },
    alertBox: { display: 'flex', gap: '1.25rem', padding: '1.25rem', background: 'rgba(66,133,244,0.06)', borderRadius: '18px', border: '1px solid var(--border)', marginBottom: '2.5rem', alignItems: 'center' },
    alertTitle: { fontSize: '1.05rem', fontWeight: '700', marginBottom: '0.2rem' },
    alertText: { color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 },
    section: { marginBottom: '3rem' },
    sectionTitle: { fontSize: '1.35rem', fontWeight: '700', marginBottom: '1.5rem' },
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '1.5rem' },
    docCard: { background: 'var(--bg-surface)', borderRadius: '20px', border: '1px solid var(--border)', padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' },
    cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
    docIcon: { width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(66,133,244,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    statusBadge: { display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.85rem', borderRadius: '100px', fontSize: '0.78rem', fontWeight: '700' },
    cardBody: { flex: 1 },
    docName: { fontSize: '1.15rem', fontWeight: '700', marginBottom: '0.4rem' },
    docMeta: { fontSize: '0.88rem', color: 'var(--text-muted)', marginBottom: '0.2rem' },
    remarksBox: { marginTop: '1rem', padding: '0.85rem', background: 'var(--bg-dark)', borderRadius: '10px', display: 'flex', gap: '0.6rem', alignItems: 'flex-start', border: '1px solid var(--border)' },
    remarksText: { fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 },
    cardFooter: { borderTop: '1px solid var(--border)', paddingTop: '1.25rem' },
    downloadBtn: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', width: '100%', padding: '0.85rem', background: 'var(--primary)', color: '#000', borderRadius: '12px', textDecoration: 'none', fontWeight: '700' },
    missingDoc: { display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--error)', fontSize: '0.9rem', justifyContent: 'center' },
    helpSection: { textAlign: 'center', padding: '3rem 2rem', background: 'var(--bg-surface)', borderRadius: '24px', border: '1px solid var(--border)' },
    helpTitle: { fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.75rem' },
    helpText: { color: 'var(--text-secondary)', marginBottom: '1.5rem', maxWidth: '500px', margin: '0 auto 1.5rem' },
    emptyState: { textAlign: 'center', gridColumn: '1 / -1', padding: '3rem', color: 'var(--text-muted)' }
};

export default NGODocuments;
