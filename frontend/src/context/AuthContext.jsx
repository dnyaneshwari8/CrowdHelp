import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchCurrentUser, logout as logoutRequest } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        let isMounted = true;

        // Clean up any legacy token/user left in localStorage from older versions
        localStorage.removeItem('token');
        localStorage.removeItem('user');

        const verifyAuth = async () => {
            try {
                const res = await fetchCurrentUser();
                if (isMounted && res?.data?.user) {
                    setUser(res.data.user);
                }
            } catch {
                if (isMounted) {
                    setUser(null);
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        verifyAuth();

        const handleAuthExpired = () => {
            if (isMounted) {
                setUser(null);
            }
        };
        window.addEventListener('auth:expired', handleAuthExpired);
        return () => {
            isMounted = false;
            window.removeEventListener('auth:expired', handleAuthExpired);
        };
    }, []);

    const loginUser = useCallback((userData) => {
        // Session is stored in an HTTP-only cookie set by the backend.
        setUser(userData || null);
    }, []);

    const refreshUser = useCallback(async () => {
        try {
            const res = await fetchCurrentUser();
            if (res?.data?.user) {
                setUser(res.data.user);
                return res.data.user;
            }
        } catch {
            setUser(null);
        }
        return null;
    }, []);

    const logoutUser = useCallback(async () => {
        try {
            await logoutRequest();
        } catch {
            // Proceed clearing client state even if server logout fails
        } finally {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            setUser(null);
            navigate('/login');
        }
    }, [navigate]);

    return (
        <AuthContext.Provider value={{ user, setUser, loading, loginUser, logoutUser, refreshUser }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
