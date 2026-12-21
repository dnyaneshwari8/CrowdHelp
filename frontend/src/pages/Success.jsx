import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { downloadReceipt, downloadCertificate } from '../services/api';

const Success = () => {
    const location = useLocation();
    const { paymentId, amount, donationId } = location.state || {};

    const [error, setError] = React.useState('');

    if (!paymentId) {
        return (
            <div className="card" style={styles.card}>
                <h2>No payment details found.</h2>
                <Link to="/" style={styles.homeLink}>Go Home</Link>
            </div>
        );
    }

    const handleReceipt = async () => {
        setError('');
        try {
            await downloadReceipt(donationId);
        } catch {
            setError('Could not download receipt right now. Please try again from My Donations.');
        }
    };

    const handleCertificate = async () => {
        setError('');
        try {
            await downloadCertificate(donationId);
        } catch {
            setError('Could not download certificate right now. Please try again from My Donations.');
        }
    };

    return (
        <div className="card" style={styles.card}>
            <div style={styles.icon}>✅</div>
            <h2 style={styles.title}>Payment Successful!</h2>
            <p>Thank you for your generous donation.</p>

            {error && (
                <p style={{ color: 'var(--error)', fontSize: '0.88rem', marginTop: '0.75rem' }}>{error}</p>
            )}
            
            <div style={styles.details}>
                <p><strong>Payment ID:</strong> {paymentId}</p>
                <p><strong>Amount:</strong> ₹{Number(amount || 0).toLocaleString('en-IN')}</p>
            </div>

            <div style={styles.actions}>
                {donationId && (
                    <>
                        <button onClick={handleReceipt} style={styles.downloadBtn}>
                            Download Receipt
                        </button>
                        <button onClick={handleCertificate} style={{...styles.downloadBtn, backgroundColor: '#4CAF50'}}>
                            Download Certificate
                        </button>
                    </>
                )}
                <Link to="/donations" style={styles.homeLink}>View Donation History</Link>
                <Link to="/" style={styles.homeLink}>Back to Home</Link>
            </div>
        </div>
    );
};

const styles = {
    card: {
        padding: '3rem',
        maxWidth: '500px',
        margin: '0 auto'
    },
    icon: {
        fontSize: '4rem',
        marginBottom: '1rem'
    },
    title: {
        color: '#4CAF50',
        marginBottom: '1.5rem'
    },
    details: {
        backgroundColor: '#f9f9f9',
        padding: '1rem',
        borderRadius: '8px',
        margin: '1.5rem 0',
        textAlign: 'left',
        color: '#333'
    },
    actions: {
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem'
    },
    downloadBtn: {
        backgroundColor: '#646cff',
        color: 'white'
    },
    homeLink: {
        color: '#646cff',
        textDecoration: 'none'
    }
};

export default Success;
