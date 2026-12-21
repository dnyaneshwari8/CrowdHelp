import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { verifyOTP } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ShieldCheck, ArrowRight, Mail } from 'lucide-react';

const OTPVerification = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { loginUser } = useAuth();

    const [email, setEmail] = useState(location.state?.email || '');
    const [otp, setOtp] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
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
        setError('');
        try {
            const response = await verifyOTP({
                email: cleanEmail,
                otp: cleanOtp,
                type: 'registration'
            });
            if (response?.data?.user) {
                loginUser(response.data.user);
            }
            navigate('/');
        } catch (err) {
            setError(err.response?.data?.message || 'Verification failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
            <div className="card" style={{ maxWidth: '440px', width: '100%', padding: '3rem 2.5rem', borderRadius: '24px' }}>
                <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
                    <ShieldCheck size={40} color="var(--primary)" style={{ marginBottom: '1rem' }} />
                    <h2 style={{ fontSize: '1.8rem', fontWeight: '800', marginBottom: '0.4rem' }}>Verify OTP</h2>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                        Enter the 6-digit verification code sent to your email.
                    </p>
                </div>

                {error && (
                    <div style={{ background: 'rgba(234,67,53,0.1)', border: '1px solid var(--error)', color: 'var(--error)', padding: '0.75rem', borderRadius: '12px', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                        <Mail size={18} style={{ position: 'absolute', left: '1.2rem', color: 'var(--text-secondary)' }} />
                        <input
                            type="email"
                            placeholder="Email address"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            style={{ paddingLeft: '3.2rem' }}
                        />
                    </div>

                    <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="Enter 6-digit OTP"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        required
                        style={{ textAlign: 'center', letterSpacing: '6px', fontSize: '1.25rem', fontWeight: '700' }}
                    />

                    <button type="submit" disabled={loading} className="btn btn-primary" style={{ padding: '1rem', width: '100%' }}>
                        {loading ? 'Verifying...' : 'Verify & Continue'} <ArrowRight size={18} />
                    </button>
                </form>

                <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
                    <Link to="/login" style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', textDecoration: 'none' }}>
                        Back to Login
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default OTPVerification;
