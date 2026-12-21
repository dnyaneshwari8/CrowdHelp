import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { getImageUrl } from '../utils/imageHelper';
import { toggleFavorite } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
    Target,
    Clock,
    Heart,
    Share2,
    ShieldCheck,
    Check
} from 'lucide-react';

const computeDaysLeft = (campaign) => {
    if (typeof campaign.daysLeft === 'number') return Math.max(campaign.daysLeft, 0);
    if (!campaign.endDate) return 0;
    const diff = new Date(campaign.endDate).getTime() - Date.now();
    return diff > 0 ? Math.ceil(diff / (1000 * 60 * 60 * 24)) : 0;
};

const CampaignCard = ({ campaign, initialFavorite = false, onFavoriteToggle }) => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [isFav, setIsFav] = useState(initialFavorite);
    const [favLoading, setFavLoading] = useState(false);
    const [copied, setCopied] = useState(false);

    const goal = Number(campaign.goalAmount) || 0;
    const current = Number(campaign.currentAmount) || 0;
    const percentage = goal > 0 ? Math.min(Math.round((current / goal) * 100), 100) : 0;
    const daysLeft = computeDaysLeft(campaign);
    const organizerName =
        campaign.ngoName ||
        campaign.createdBy?.organizationName ||
        campaign.createdBy?.name ||
        'Verified Organizer';

    const handleFavorite = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) {
            navigate('/login');
            return;
        }
        if (favLoading) return;
        setFavLoading(true);
        try {
            const res = await toggleFavorite(campaign._id);
            setIsFav(Boolean(res.isFavorite));
            if (onFavoriteToggle) {
                onFavoriteToggle(campaign._id, Boolean(res.isFavorite));
            }
        } catch (error) {
            console.error('Error toggling favorite:', error);
        } finally {
            setFavLoading(false);
        }
    };

    const handleShare = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const url = `${window.location.origin}/campaigns/${campaign._id}`;
        try {
            if (navigator.share) {
                await navigator.share({ title: campaign.title, url });
            } else if (navigator.clipboard) {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
            }
        } catch {
            // User canceled share dialog or clipboard unavailable
        }
    };

    return (
        <motion.div
            whileHover={{ y: -6 }}
            transition={{ duration: 0.25 }}
            className="card"
            style={styles.card}
        >
            <div style={styles.imageContainer}>
                <img
                    src={getImageUrl(campaign.image)}
                    alt={campaign.title}
                    style={styles.image}
                />
                <div style={styles.overlay}>
                    <div className="badge badge-primary" style={styles.categoryBadge}>
                        {campaign.category}
                    </div>
                    <button
                        type="button"
                        onClick={handleFavorite}
                        disabled={favLoading}
                        aria-label={isFav ? 'Remove from favorites' : 'Save campaign'}
                        title={isFav ? 'Remove from favorites' : 'Save campaign'}
                        style={{
                            ...styles.favoriteBtn,
                            color: isFav ? 'var(--error)' : '#fff'
                        }}
                    >
                        <Heart size={18} fill={isFav ? 'var(--error)' : 'none'} />
                    </button>
                </div>
            </div>

            <div style={styles.content}>
                <div style={styles.ngoInfo}>
                    <div style={styles.ngoAvatar}>
                        <ShieldCheck size={14} color="var(--success)" />
                    </div>
                    <span style={styles.ngoName}>{organizerName}</span>
                </div>

                <h3 style={styles.title}>{campaign.title}</h3>
                <p style={styles.description}>
                    {campaign.description ? `${campaign.description.substring(0, 95)}${campaign.description.length > 95 ? '...' : ''}` : ''}
                </p>

                <div style={styles.statsContainer}>
                    <div style={styles.statItem}>
                        <Target size={16} color="var(--primary)" />
                        <span>₹{goal.toLocaleString('en-IN')} Goal</span>
                    </div>
                    <div style={styles.statItem}>
                        <Clock size={16} color="var(--warning)" />
                        <span>{daysLeft > 0 ? `${daysLeft} days left` : 'Ended'}</span>
                    </div>
                </div>

                <div style={styles.progressSection}>
                    <div style={styles.progressHeader}>
                        <span style={styles.percentageText}>{percentage}% Raised</span>
                        <span style={styles.amountText}>₹{current.toLocaleString('en-IN')}</span>
                    </div>
                    <div style={styles.progressBarBase}>
                        <motion.div
                            initial={{ width: 0 }}
                            whileInView={{ width: `${percentage}%` }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.8, ease: 'easeOut' }}
                            style={styles.progressBarFill}
                        />
                    </div>
                </div>

                <div style={styles.cardFooter}>
                    <Link to={`/campaigns/${campaign._id}`} className="btn btn-primary" style={styles.donateBtn}>
                        Donate Now
                    </Link>
                    <button
                        type="button"
                        onClick={handleShare}
                        style={styles.shareBtn}
                        aria-label="Share campaign"
                        title={copied ? 'Link copied!' : 'Share campaign'}
                    >
                        {copied ? <Check size={18} color="var(--success)" /> : <Share2 size={18} />}
                    </button>
                </div>
            </div>
        </motion.div>
    );
};

const styles = {
    card: {
        padding: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--bg-card)',
        borderRadius: '24px',
        border: '1px solid var(--border)',
        overflow: 'hidden'
    },
    imageContainer: {
        height: '220px',
        position: 'relative',
        overflow: 'hidden'
    },
    image: {
        width: '100%',
        height: '100%',
        objectFit: 'cover'
    },
    overlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        padding: '1.1rem',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        background: 'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 100%)'
    },
    categoryBadge: {
        backdropFilter: 'blur(8px)',
        fontSize: '0.7rem',
        padding: '0.35rem 0.75rem'
    },
    favoriteBtn: {
        width: '36px',
        height: '36px',
        borderRadius: '50%',
        background: 'rgba(0, 0, 0, 0.35)',
        backdropFilter: 'blur(8px)',
        border: '1px solid rgba(255, 255, 255, 0.25)',
        padding: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer'
    },
    content: {
        padding: '1.5rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.85rem',
        flex: 1
    },
    ngoInfo: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem'
    },
    ngoAvatar: {
        width: '20px',
        height: '20px',
        borderRadius: '50%',
        background: 'rgba(52, 168, 83, 0.1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
    },
    ngoName: {
        fontSize: '0.75rem',
        fontWeight: '700',
        color: 'var(--text-muted)',
        textTransform: 'uppercase',
        letterSpacing: '0.04em'
    },
    title: {
        fontSize: '1.2rem',
        fontWeight: '800',
        lineHeight: '1.3',
        margin: 0,
        color: 'var(--text-primary)'
    },
    description: {
        fontSize: '0.9rem',
        color: 'var(--text-secondary)',
        lineHeight: '1.5',
        margin: 0
    },
    statsContainer: {
        display: 'flex',
        gap: '1.25rem',
        flexWrap: 'wrap'
    },
    statItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.45rem',
        fontSize: '0.8rem',
        fontWeight: '600',
        color: 'var(--text-muted)'
    },
    progressSection: {
        marginTop: '0.25rem'
    },
    progressHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '0.6rem'
    },
    percentageText: {
        fontSize: '0.88rem',
        fontWeight: '800',
        color: 'var(--primary)'
    },
    amountText: {
        fontSize: '0.88rem',
        fontWeight: '700',
        color: 'var(--text-primary)'
    },
    progressBarBase: {
        height: '8px',
        background: 'rgba(255, 255, 255, 0.06)',
        borderRadius: '100px',
        overflow: 'hidden'
    },
    progressBarFill: {
        height: '100%',
        background: 'linear-gradient(90deg, var(--primary) 0%, #4CAF50 100%)',
        borderRadius: '100px'
    },
    cardFooter: {
        marginTop: 'auto',
        display: 'flex',
        gap: '0.85rem',
        paddingTop: '0.85rem'
    },
    donateBtn: {
        flex: 1,
        padding: '0.75rem',
        textDecoration: 'none'
    },
    shareBtn: {
        width: '46px',
        height: '46px',
        padding: 0,
        borderRadius: '14px',
        background: 'var(--glass-heavy)',
        border: '1px solid var(--border)',
        color: 'var(--text-secondary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer'
    }
};

export default CampaignCard;
