import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

const NotFound = () => {
    return (
        <div style={styles.container}>
            <div className="card" style={styles.card}>
                <div style={styles.iconCircle}>
                    <Compass size={44} color="var(--primary)" />
                </div>
                <p style={styles.code}>404</p>
                <h1 style={styles.title}>Page Not Found</h1>
                <p style={styles.text}>
                    The page you are looking for does not exist or may have been moved.
                </p>
                <div style={styles.actions}>
                    <Link to="/" className="btn btn-primary">
                        <ArrowLeft size={18} /> Back to Home
                    </Link>
                    <Link to="/campaigns" className="btn btn-secondary">
                        Browse Campaigns
                    </Link>
                </div>
            </div>
        </div>
    );
};

const styles = {
    container: {
        minHeight: '70vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3rem 1.5rem'
    },
    card: {
        maxWidth: '520px',
        width: '100%',
        padding: '4rem 2.5rem',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1rem'
    },
    iconCircle: {
        width: '84px',
        height: '84px',
        borderRadius: '24px',
        background: 'rgba(138, 180, 248, 0.1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '0.5rem'
    },
    code: {
        fontSize: '4rem',
        fontWeight: '900',
        lineHeight: 1,
        background: 'var(--gradient-main)',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        margin: 0
    },
    title: {
        fontSize: '2rem',
        fontWeight: '800',
        margin: 0
    },
    text: {
        color: 'var(--text-secondary)',
        maxWidth: '380px',
        marginBottom: '1rem'
    },
    actions: {
        display: 'flex',
        gap: '1rem',
        flexWrap: 'wrap',
        justifyContent: 'center'
    }
};

export default NotFound;
