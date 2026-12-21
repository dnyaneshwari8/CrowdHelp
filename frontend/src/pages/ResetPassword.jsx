import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { verifyOTP, resetPassword } from '../services/api';
import { Lock, ShieldCheck, ArrowRight, ArrowLeft, MessageSquare, Mail, CheckCircle2 } from 'lucide-react';

const ResetPassword = () => {
    const location = useLocation();
    const navigate = useNavigate();

    const [email, setEmail] = useState(location.state?.email || '');
    const [otp, setOtp] = useState('');
    const [resetToken, setResetToken] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [verified, setVerified] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [info, setInfo] = useState(location.state?.notice || '');

    const handleVerifyOTP = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        const cleanEmail = email.trim();
        const cleanOtp = otp.trim();

        if (!cleanEmail) {
            setError('Please enter your email address.');
            return;
        }
        if (!/^\d{6}$/.test(cleanOtp)) {
            setError('Please enter a valid 6-digit OTP.');
            return;
        }

        setLoading(true);
        try {
            const response = await verifyOTP({
                email: cleanEmail,
                otp: cleanOtp,
                type: 'password_reset'
            });
            if (!response?.resetToken) {
                throw new Error('Could not obtain password reset token. Please try again.');
            }
            setResetToken(response.resetToken);
            setVerified(true);
            setInfo('OTP verified. Please choose a new password.');
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Invalid or expired OTP.');
        } finally {
            setLoading(false);
        }
    };

    const handleReset = async (e) => {
        e.preventDefault();
        setError('');
        setInfo('');

        if (newPassword.length < 6) {
            setError('Password must be at least 6 characters long.');
            return;
        }

        if (newPassword !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        setLoading(true);
        try {
            await resetPassword({
                email: email.trim(),
                resetToken,
                password: newPassword,
                confirmPassword
            });
            setInfo('Password reset successful! Redirecting to login...');
            setTimeout(() => navigate('/login'), 1200);
        } catch (err) {
            setError(err.response?.data?.message || 'Password reset failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={styles.container}>
            <div className="card" style={styles.card}>
                <div style={styles.header}>
                    <div style={styles.iconCircle}>
                        {verified ? <Lock size={32} color="var(--primary)" /> : <ShieldCheck size={32} color="var(--primary)" />}
                    </div>
                    <h1 style={styles.title}>{verified ? 'Set New Password' : 'Verify OTP'}</h1>
                    <p style={styles.subtitle}>
                        {verified
                            ? 'Choose a strong password for your account.'
                            : 'Enter your email and the 6-digit OTP sent to your inbox.'}
                    </p>
                </div>

                {error && (
                    <div style={styles.errorAlert}>{error}</div>
                )}

                {info && (
                    <div style={styles.infoAlert}>
                        <CheckCircle2 size={16} /> <span>{info}</span>
                    </div>
                )}

                {!verified ? (
                    <form onSubmit={handleVerifyOTP} style={styles.form}>
                        <div style={styles.inputWrapper}>
                            <Mail size={18} style={styles.icon} />
                            <input
                                type="email"
                                placeholder="Account Email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                style={styles.input}
                            />
                        </div>
                        <div style={styles.inputWrapper}>
                            <MessageSquare size={18} style={styles.icon} />
                            <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                placeholder="Enter 6-digit OTP"
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                required
                                style={{ ...styles.input, letterSpacing: '4px', fontWeight: '700' }}
                            />
                        </div>
                        <button type="submit" disabled={loading} className="btn btn-primary" style={styles.button}>
                            {loading ? 'Verifying...' : 'Verify OTP'} <ArrowRight size={18} />
                        </button>
                    </form>
                ) : (
                    <form onSubmit={handleReset} style={styles.form}>
                        <div style={styles.inputWrapper}>
                            <Lock size={18} style={styles.icon} />
                            <input
                                type="password"
                                placeholder="Enter New Password (min 6 chars)"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                required
                                minLength={6}
                                style={styles.input}
                            />
                        </div>
                        <div style={styles.inputWrapper}>
                            <Lock size={18} style={styles.icon} />
                            <input
                                type="password"
                                placeholder="Confirm New Password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                required
                                minLength={6}
                                style={styles.input}
                            />
                        </div>
                        <button type="submit" disabled={loading} className="btn btn-primary" style={styles.button}>
                            {loading ? 'Resetting...' : 'Update Password'} <ArrowRight size={18} />
                        </button>
                    </form>
                )}

                <div style={styles.footer}>
                    <Link to="/forgot-password" style={{ ...styles.backLink, marginBottom: '0.75rem' }}>
                        Request a new OTP
                    </Link>
                    <Link to="/login" style={styles.backLink}>
                        <ArrowLeft size={16} /> Back to Sign In
                    </Link>
                </div>
            </div>
        </div>
    );
};

const styles = {
    container: {
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem'
    },
    card: {
        width: '100%',
        maxWidth: '440px',
        padding: '3rem 2.5rem'
    },
    header: {
        textAlign: 'center',
        marginBottom: '2rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center'
    },
    iconCircle: {
        width: '72px',
        height: '72px',
        borderRadius: '50%',
        background: 'rgba(138, 180, 248, 0.1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '1.25rem'
    },
    title: {
        fontSize: '1.9rem',
        marginBottom: '0.5rem',
        fontWeight: '800'
    },
    subtitle: {
        color: 'var(--text-secondary)',
        fontSize: '0.92rem',
        wordBreak: 'break-word'
    },
    errorAlert: {
        background: 'rgba(234,67,53,0.1)',
        border: '1px solid var(--error)',
        color: 'var(--error)',
        padding: '0.75rem 1rem',
        borderRadius: '12px',
        marginBottom: '1.25rem',
        fontSize: '0.85rem'
    },
    infoAlert: {
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        background: 'rgba(52,168,83,0.1)',
        border: '1px solid var(--success)',
        color: 'var(--success)',
        padding: '0.75rem 1rem',
        borderRadius: '12px',
        marginBottom: '1.25rem',
        fontSize: '0.85rem'
    },
    form: {
        display: 'flex',
        flexDirection: 'column',
        gap: '1.15rem'
    },
    inputWrapper: {
        position: 'relative',
        display: 'flex',
        alignItems: 'center'
    },
    icon: {
        position: 'absolute',
        left: '1.2rem',
        color: 'var(--text-secondary)'
    },
    input: {
        paddingLeft: '3.5rem'
    },
    button: {
        marginTop: '0.5rem',
        padding: '1rem',
        width: '100%'
    },
    footer: {
        marginTop: '2rem',
        textAlign: 'center'
    },
    backLink: {
        color: 'var(--text-secondary)',
        textDecoration: 'none',
        fontSize: '0.9rem',
        fontWeight: '600',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem'
    }
};

export default ResetPassword;
