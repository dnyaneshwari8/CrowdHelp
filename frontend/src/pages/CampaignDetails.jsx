import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
    fetchCampaignById,
    fetchCampaignRecentDonors,
    createOrder,
    verifyPayment,
    toggleFavorite,
    fetchUserProfile
} from '../services/api';
import Skeleton from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { getImageUrl } from '../utils/imageHelper';
import {
    Heart,
    ShieldCheck,
    Share2,
    ArrowLeft,
    Info,
    MessageSquare,
    Image as ImageIcon,
    History,
    CheckCircle2,
    Lock,
    Check,
    AlertCircle
} from 'lucide-react';

const CampaignDetails = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();

    const [campaign, setCampaign] = useState(null);
    const [recentDonors, setRecentDonors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [donateError, setDonateError] = useState('');
    const [amount, setAmount] = useState('');
    const [isAnonymous, setIsAnonymous] = useState(false);
    const [isFav, setIsFav] = useState(false);
    const [donating, setDonating] = useState(false);
    const [activeTab, setActiveTab] = useState('about');
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        const loadDetails = async () => {
            setError('');
            try {
                const [response, donorsRes] = await Promise.all([
                    fetchCampaignById(id),
                    fetchCampaignRecentDonors(id).catch(() => ({ data: { donors: [] } }))
                ]);
                setCampaign(response?.data?.campaign || null);
                setRecentDonors(donorsRes?.data?.donors || []);

                if (user) {
                    try {
                        const profile = await fetchUserProfile();
                        if (profile?.data?.user?.favorites) {
                            setIsFav(profile.data.user.favorites.some((fav) => String(fav._id) === id));
                        }
                    } catch {
                        // Non-fatal
                    }
                }
            } catch (err) {
                setError(err.response?.data?.message || 'Campaign not found.');
            } finally {
                setLoading(false);
            }
        };
        loadDetails();
    }, [id, user]);

    const handleFavorite = async () => {
        if (!user) return navigate('/login');
        try {
            const res = await toggleFavorite(id);
            setIsFav(Boolean(res.isFavorite));
        } catch (err) {
            setDonateError(err.response?.data?.message || 'Could not update favorites.');
        }
    };

    const handleShare = async () => {
        const url = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({ title: campaign?.title || 'CrowdHelp Campaign', url });
            } else if (navigator.clipboard) {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            }
        } catch {
            // Cancelled
        }
    };

    const handleDonate = async (e) => {
        e.preventDefault();
        setDonateError('');
        if (!user) return navigate('/login');

        const numericAmount = Number(amount);
        if (!Number.isFinite(numericAmount) || numericAmount < 1) {
            setDonateError('Please enter a valid donation amount of at least ₹1.');
            return;
        }

        if (!window.Razorpay) {
            setDonateError('Payment checkout failed to load. Please refresh and try again.');
            return;
        }

        setDonating(true);
        try {
            const order = await createOrder({
                amount: numericAmount,
                campaignId: id,
                isAnonymous
            });

            const razorpayKey = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
            if (!razorpayKey) {
                setDonateError('Payment gateway key is not configured.');
                setDonating(false);
                return;
            }

            const options = {
                key: razorpayKey,
                amount: order.amount,
                currency: order.currency,
                name: 'CrowdHelp',
                description: `Donation for ${campaign.title}`,
                order_id: order.id,
                handler: async function (response) {
                    try {
                        setDonating(true);
                        const verification = await verifyPayment({
                            razorpay_order_id: response.razorpay_order_id,
                            razorpay_payment_id: response.razorpay_payment_id,
                            razorpay_signature: response.razorpay_signature
                        });

                        if (verification.donationId) {
                            navigate('/payment-success', {
                                state: {
                                    paymentId: response.razorpay_payment_id,
                                    amount: numericAmount,
                                    donationId: verification.donationId
                                }
                            });
                        } else {
                            navigate('/payment-failure');
                        }
                    } catch {
                        navigate('/payment-failure');
                    } finally {
                        setDonating(false);
                    }
                },
                prefill: {
                    name: user.name,
                    email: user.email,
                    contact: user.phone
                },
                theme: { color: '#8ab4f8' },
                modal: { ondismiss: () => setDonating(false) }
            };

            const rzp1 = new window.Razorpay(options);
            rzp1.on('payment.failed', () => {
                setDonating(false);
                navigate('/payment-failure');
            });
            rzp1.open();
        } catch (err) {
            if (err.response?.status === 401) {
                navigate('/login');
            } else {
                setDonateError(err.response?.data?.message || 'Failed to initiate donation.');
            }
            setDonating(false);
        }
    };

    if (loading) {
        return (
            <div style={styles.page}>
                <div className="container">
                    <div style={styles.backNav}>
                        <Skeleton width="160px" height="24px" />
                    </div>
                    <div style={styles.layout}>
                        <div style={styles.mainCol}>
                            <Skeleton height="460px" style={{ borderRadius: '32px' }} />
                            <Skeleton height="42px" width="70%" />
                            <Skeleton height="20px" width="100%" />
                        </div>
                        <div style={styles.sidebarCol}>
                            <div className="card" style={{ padding: '2rem' }}>
                                <Skeleton height="320px" />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (error || !campaign) {
        return (
            <div className="container" style={{ padding: '6rem 1.5rem', textAlign: 'center' }}>
                <AlertCircle size={48} color="var(--error)" style={{ marginBottom: '1rem' }} />
                <h2>{error || 'Campaign not found'}</h2>
                <button onClick={() => navigate('/campaigns')} className="btn btn-primary" style={{ marginTop: '1.5rem' }}>
                    Browse Campaigns
                </button>
            </div>
        );
    }

    const goal = Number(campaign.goalAmount) || 0;
    const current = Number(campaign.currentAmount) || 0;
    const percentage = goal > 0 ? Math.min(Math.round((current / goal) * 100), 100) : 0;
    const daysLeft = typeof campaign.daysLeft === 'number'
        ? Math.max(campaign.daysLeft, 0)
        : (campaign.endDate ? Math.max(Math.ceil((new Date(campaign.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)), 0) : 0);
    const organizerName = campaign.ngoName || campaign.createdBy?.organizationName || campaign.createdBy?.name || 'Verified Organizer';
    const canDonate = campaign.status === 'APPROVED' && daysLeft > 0;

    return (
        <div style={styles.page}>
            <div className="container">
                <div style={styles.backNav}>
                    <button onClick={() => navigate(-1)} style={styles.backBtn}>
                        <ArrowLeft size={20} /> <span>Back to campaigns</span>
                    </button>
                </div>

                <div style={styles.layout}>
                    <div style={styles.mainCol}>
                        <div style={styles.imageWrapper}>
                            <img src={getImageUrl(campaign.image)} alt={campaign.title} style={styles.image} />
                            <div style={styles.categoryBadge}>{campaign.category}</div>
                        </div>

                        <div style={styles.campaignHeader}>
                            <h1 style={styles.title}>{campaign.title}</h1>
                            <div style={styles.ngoBadge}>
                                <div style={styles.ngoIcon}><ShieldCheck size={16} color="var(--success)" /></div>
                                <span>Organized by {organizerName}</span>
                            </div>
                        </div>

                        <div style={styles.tabContainer}>
                            <div style={styles.tabs}>
                                {[
                                    { id: 'about', label: 'About', icon: <Info size={18} /> },
                                    { id: 'updates', label: 'Updates', icon: <History size={18} /> },
                                    { id: 'gallery', label: 'Gallery', icon: <ImageIcon size={18} /> }
                                ].map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveTab(tab.id)}
                                        style={{
                                            ...styles.tabBtn,
                                            color: activeTab === tab.id ? 'var(--primary)' : 'var(--text-secondary)',
                                            borderBottomColor: activeTab === tab.id ? 'var(--primary)' : 'transparent'
                                        }}
                                    >
                                        {tab.icon} {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div style={styles.tabContent}>
                            {activeTab === 'about' && (
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={styles.aboutContent}>
                                    <p style={styles.description}>{campaign.description}</p>
                                    <div style={styles.impactGrid}>
                                        <div style={styles.impactCard}>
                                            <CheckCircle2 size={24} color="var(--success)" />
                                            <p>Verified campaign monitored by CrowdHelp administrators</p>
                                        </div>
                                        <div style={styles.impactCard}>
                                            <CheckCircle2 size={24} color="var(--success)" />
                                            <p>Instant PDF receipt and appreciation certificate</p>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                            {activeTab === 'updates' && (
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={styles.emptyState}>
                                    <MessageSquare size={48} color="var(--text-muted)" />
                                    <h3>No updates yet</h3>
                                    <p>The organizer hasn't posted any updates yet. Check back soon!</p>
                                </motion.div>
                            )}
                            {activeTab === 'gallery' && (
                                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={styles.galleryGrid}>
                                    <div style={styles.galleryImgWrapper}>
                                        <img src={getImageUrl(campaign.image)} alt={campaign.title} style={styles.galleryImg} />
                                    </div>
                                </motion.div>
                            )}
                        </div>
                    </div>

                    <div style={styles.sidebarCol}>
                        <div className="card" style={styles.stickyCard}>
                            <div style={styles.sidebarHeader}>
                                <div style={styles.progressTop}>
                                    <h2 style={styles.amountRaised}>₹{current.toLocaleString('en-IN')}</h2>
                                    <span style={styles.raisedLabel}>raised of ₹{goal.toLocaleString('en-IN')} goal</span>
                                </div>
                                <div style={styles.progressBarBase}>
                                    <motion.div
                                        initial={{ width: 0 }}
                                        animate={{ width: `${percentage}%` }}
                                        style={styles.progressBarFill}
                                    />
                                </div>
                                <div style={styles.sidebarStats}>
                                    <div style={styles.sideStat}>
                                        <strong>{campaign.donorsCount ?? recentDonors.length}</strong>
                                        <span>donors</span>
                                    </div>
                                    <div style={styles.sideStat}>
                                        <strong>{daysLeft}</strong>
                                        <span>days left</span>
                                    </div>
                                </div>
                            </div>

                            {donateError && (
                                <div style={{ background: 'rgba(234,67,53,0.1)', border: '1px solid var(--error)', color: 'var(--error)', padding: '0.75rem 1rem', borderRadius: '12px', marginBottom: '1rem', fontSize: '0.85rem' }}>
                                    {donateError}
                                </div>
                            )}

                            {canDonate ? (
                                <form onSubmit={handleDonate} style={styles.donateForm}>
                                    <div style={styles.inputGroup}>
                                        <span style={styles.currencySymbol}>₹</span>
                                        <input
                                            type="number"
                                            min="1"
                                            step="1"
                                            value={amount}
                                            onChange={(e) => setAmount(e.target.value)}
                                            placeholder="Enter amount"
                                            required
                                            style={styles.donateInput}
                                        />
                                    </div>

                                    <div style={styles.options}>
                                        <label style={styles.checkboxLabel}>
                                            <input
                                                type="checkbox"
                                                checked={isAnonymous}
                                                onChange={(e) => setIsAnonymous(e.target.checked)}
                                                style={{ width: 'auto' }}
                                            />
                                            <span>Donate anonymously</span>
                                        </label>
                                    </div>

                                    <button type="submit" disabled={donating} className="btn btn-primary" style={styles.submitBtn}>
                                        {donating ? 'Connecting...' : 'Donate Now'}
                                    </button>
                                </form>
                            ) : (
                                <div style={{ padding: '1rem', borderRadius: '14px', background: 'var(--glass)', border: '1px solid var(--border)', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                    {campaign.status === 'COMPLETED'
                                        ? 'This campaign has reached its funding goal.'
                                        : 'This campaign is not currently accepting donations.'}
                                </div>
                            )}

                            <div style={styles.sidebarActions}>
                                <button type="button" onClick={handleFavorite} style={{ ...styles.favBtn, color: isFav ? 'var(--error)' : 'var(--text-primary)' }}>
                                    <Heart fill={isFav ? 'var(--error)' : 'none'} size={18} />
                                    {isFav ? 'Saved' : 'Save'}
                                </button>
                                <button type="button" onClick={handleShare} style={styles.shareBtn}>
                                    {copied ? <Check size={18} color="var(--success)" /> : <Share2 size={18} />}
                                    {copied ? 'Copied!' : 'Share'}
                                </button>
                            </div>

                            <div style={styles.securityInfo}>
                                <Lock size={14} color="var(--text-muted)" />
                                <span>Secure transaction via Razorpay</span>
                            </div>
                        </div>

                        <div className="card" style={styles.recentDonorsCard}>
                            <h3 style={styles.recentTitle}>Recent Donors</h3>
                            {recentDonors.length > 0 ? (
                                <div style={styles.donorList}>
                                    {recentDonors.map((d) => {
                                        const label = d.isAnonymous ? 'Anonymous Donor' : (d.donorName || 'Donor');
                                        return (
                                            <div key={d._id} style={styles.donorItem}>
                                                <div style={styles.donorAvatar}>{label.charAt(0).toUpperCase()}</div>
                                                <div>
                                                    <p style={styles.donorName}>{label}</p>
                                                    <p style={styles.donorAmt}>
                                                        ₹{Number(d.amount || 0).toLocaleString('en-IN')} • {new Date(d.createdAt).toLocaleDateString('en-IN')}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', margin: 0 }}>
                                    Be the first donor to support this campaign!
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const styles = {
    page: { padding: '4rem 0 8rem', backgroundColor: 'var(--bg-dark)' },
    backNav: { marginBottom: '2rem' },
    backBtn: { background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '1rem', fontWeight: '700', padding: 0 },
    layout: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '3rem', alignItems: 'start' },
    mainCol: { display: 'flex', flexDirection: 'column', gap: '2rem' },
    imageWrapper: { position: 'relative', borderRadius: '28px', overflow: 'hidden', height: '420px', boxShadow: 'var(--shadow-xl)', border: '1px solid var(--border)' },
    image: { width: '100%', height: '100%', objectFit: 'cover' },
    categoryBadge: { position: 'absolute', top: '1.5rem', left: '1.5rem', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(12px)', color: 'var(--primary)', padding: '0.5rem 1rem', borderRadius: '100px', fontSize: '0.8rem', fontWeight: '800', textTransform: 'uppercase', border: '1px solid var(--border)' },
    campaignHeader: { display: 'flex', flexDirection: 'column', gap: '0.75rem' },
    title: { fontSize: 'clamp(1.9rem, 4vw, 2.8rem)', fontWeight: '900', lineHeight: '1.15', margin: 0 },
    ngoBadge: { display: 'flex', alignItems: 'center', gap: '0.6rem', color: 'var(--text-secondary)', fontSize: '0.95rem', fontWeight: '600' },
    ngoIcon: { width: '28px', height: '28px', borderRadius: '8px', background: 'rgba(52,168,83,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    tabContainer: { borderBottom: '1px solid var(--border)' },
    tabs: { display: 'flex', gap: '2rem', flexWrap: 'wrap' },
    tabBtn: { background: 'none', border: 'none', padding: '1rem 0', cursor: 'pointer', fontSize: '1rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '0.5rem', borderBottom: '3px solid transparent', borderRadius: 0 },
    tabContent: { minHeight: '220px' },
    aboutContent: { display: 'flex', flexDirection: 'column', gap: '2rem' },
    description: { fontSize: '1.1rem', color: 'var(--text-secondary)', lineHeight: '1.8', whiteSpace: 'pre-wrap' },
    impactGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' },
    impactCard: { padding: '1.25rem', background: 'var(--glass)', borderRadius: '20px', border: '1px solid var(--border)', display: 'flex', gap: '0.9rem', alignItems: 'center', fontSize: '0.95rem', fontWeight: '600' },
    emptyState: { textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-muted)' },
    galleryGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1.25rem' },
    galleryImgWrapper: { borderRadius: '18px', overflow: 'hidden', height: '200px', border: '1px solid var(--border)' },
    galleryImg: { width: '100%', height: '100%', objectFit: 'cover' },
    sidebarCol: { display: 'flex', flexDirection: 'column', gap: '1.5rem' },
    stickyCard: { padding: '2rem', background: 'var(--bg-card)', borderRadius: '28px', border: '1px solid var(--border)', boxShadow: 'var(--shadow-xl)' },
    sidebarHeader: { marginBottom: '1.75rem' },
    progressTop: { marginBottom: '1rem' },
    amountRaised: { fontSize: '2.2rem', fontWeight: '900', margin: 0 },
    raisedLabel: { fontSize: '0.95rem', color: 'var(--text-muted)', fontWeight: '600' },
    progressBarBase: { height: '10px', background: 'var(--glass)', borderRadius: '100px', overflow: 'hidden', margin: '1rem 0' },
    progressBarFill: { height: '100%', background: 'var(--gradient-main)', borderRadius: '100px' },
    sidebarStats: { display: 'flex', gap: '2.5rem' },
    sideStat: { display: 'flex', flexDirection: 'column', gap: '0.15rem' },
    donateForm: { display: 'flex', flexDirection: 'column', gap: '1.2rem' },
    inputGroup: { position: 'relative' },
    currencySymbol: { position: 'absolute', left: '1.25rem', top: '50%', transform: 'translateY(-50%)', fontSize: '1.35rem', fontWeight: '700', color: 'var(--text-muted)' },
    donateInput: { padding: '1rem 1.25rem 1rem 3rem', fontSize: '1.35rem', fontWeight: '800', background: 'var(--bg-dark)', border: '1px solid var(--border)', borderRadius: '16px', color: '#fff' },
    options: { display: 'flex', alignItems: 'center' },
    checkboxLabel: { display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: 0 },
    submitBtn: { padding: '1rem', fontSize: '1.05rem', fontWeight: '800', width: '100%', borderRadius: '16px' },
    sidebarActions: { display: 'flex', gap: '0.85rem', marginTop: '1.5rem' },
    favBtn: { flex: 1, padding: '0.75rem', borderRadius: '12px', background: 'var(--glass)', border: '1px solid var(--border)', cursor: 'pointer', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' },
    shareBtn: { flex: 1, padding: '0.75rem', borderRadius: '12px', background: 'var(--glass)', border: '1px solid var(--border)', cursor: 'pointer', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', color: 'var(--text-primary)' },
    securityInfo: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '1.25rem', color: 'var(--text-muted)', fontSize: '0.8rem' },
    recentDonorsCard: { padding: '1.75rem' },
    recentTitle: { fontSize: '1.1rem', fontWeight: '800', marginBottom: '1.25rem' },
    donorList: { display: 'flex', flexDirection: 'column', gap: '1.1rem' },
    donorItem: { display: 'flex', gap: '0.9rem', alignItems: 'center' },
    donorAvatar: { width: '38px', height: '38px', borderRadius: '10px', background: 'var(--glass-heavy)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', color: 'var(--primary)' },
    donorName: { fontSize: '0.92rem', fontWeight: '700', margin: 0 },
    donorAmt: { fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }
};

export default CampaignDetails;
