import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/router';
import { useEffect } from 'react';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="loading-screen" role="status">
        <div className="loading-spinner" />
        <span className="sp-meta sp-muted">Loading</span>
      </div>
    );
  }

  if (!user) return null;

  return children;
}
