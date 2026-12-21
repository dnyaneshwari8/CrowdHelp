import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Spinner from '../components/Spinner';

const NGOOrAdminRoute = ({ children }) => {
    const { user, loading } = useAuth();

    if (loading) return <Spinner />;

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    const isAllowed = user.role === 'ADMIN' || (user.role === 'NGO' && user.ngoStatus === 'APPROVED');

    if (!isAllowed) {
        return <Navigate to="/" replace />;
    }

    return children;
};

export default NGOOrAdminRoute;
