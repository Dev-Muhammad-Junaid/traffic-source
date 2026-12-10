import { useState, useEffect, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useAuth } from '@/contexts/AuthContext';
import CountryFlag from '@/components/ui/CountryFlag';
import TechIcon from '@/components/ui/TechIcon';
import VisitorAvatar from '@/components/ui/VisitorAvatar';
import { getCountryName } from '@/lib/formatters';

const VisitorMap = dynamic(() => import('@/components/ui/VisitorMap'), { ssr: false });

// Full-screen live view across every product: who is on which site right now.

const SITE_COLORS = [
    { background: 'rgba(59,130,246,0.12)', color: '#3b82f6' },
    { background: 'rgba(168,85,247,0.12)', color: '#a855f7' },
    { background: 'rgba(236,72,153,0.12)', color: '#ec4899' },
    { background: 'rgba(245,158,11,0.12)', color: '#f59e0b' },
    { background: 'rgba(16,185,129,0.12)', color: '#10b981' },
    { background: 'rgba(239,68,68,0.12)', color: '#ef4444' },
    { background: 'rgba(6,182,212,0.12)', color: '#06b6d4' },
    { background: 'rgba(99,102,241,0.12)', color: '#6366f1' },
];

function getSiteColor(siteId) {
    return SITE_COLORS[(siteId || 0) % SITE_COLORS.length];
}

export default function LiveOverview({ onClose }) {
    const { user, loading: authLoading, refreshUser } = useAuth();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [showPayments, setShowPayments] = useState(false);
    const intervalRef = useRef(null);

    const fetchData = useCallback(async () => {
        try {
            const res = await fetch('/api/overview', { credentials: 'same-origin' });
            if (res.status === 401) {
                await refreshUser();
                setLoadError('session');
                setData(null);
                return;
            }
            if (!res.ok) {
                setLoadError('Failed to load overview');
                setData(null);
                return;
            }
            setLoadError('');
            setData(await res.json());
        } catch {
            setLoadError('Could not load overview');
            setData(null);
        } finally {
            setLoading(false);
        }
    }, [refreshUser]);

    useEffect(() => {
        if (authLoading || !user) return;
        setLoading(true);
        fetchData();
        intervalRef.current = setInterval(fetchData, 15000);
        return () => clearInterval(intervalRef.current);
    }, [authLoading, user, fetchData]);

    if (loading || authLoading) {
        return (
            <div style={{ position: 'fixed', inset: 0, background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
                <div className="loading-spinner" />
            </div>
        );
    }

    if (loadError || !data) {
        return (
            <div style={{ position: 'fixed', inset: 0, background: 'var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, flexDirection: 'column', gap: 12, padding: 24 }}>
                <p>{loadError === 'session' ? 'Session expired. Sign in again.' : loadError || 'No data'}</p>
                <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn btn-primary" onClick={() => { setLoading(true); fetchData(); }}>Try again</button>
                    <button type="button" className="btn btn-secondary" onClick={onClose}>Back to portfolio</button>
                </div>
            </div>
        );
    }

    const formatAmount = (cents) => `$${(cents / 100).toFixed(2)}`;
    const formatTime = (ts) => {
        const d = new Date(ts + (ts.includes('Z') ? '' : 'Z'));
        const now = new Date();
        const diff = Math.floor((now - d) / 1000);
        if (diff < 60) return `${diff}s ago`;
        if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
        return d.toLocaleDateString();
    };

    return (
        <div style={{ position: 'fixed', inset: 0, background: 'var(--bg)', zIndex: 100, display: 'grid', gridTemplateColumns: '320px 1fr', overflow: 'hidden' }}>

            {/* ── Left: Live Visitors ── */}
            <div style={{ borderRight: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="realtime-dot" />
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{data.activeUsers.length} live</span>
                    </div>
                    <button onClick={onClose} className="btn-ghost" style={{ fontSize: 11, padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border-light)' }}>
                        Back
                    </button>
                </div>
                <div style={{ flex: 1, overflowY: 'auto' }}>
                    {data.activeUsers.length === 0 ? (
                        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                            No active visitors right now
                        </div>
                    ) : (
                        data.activeUsers.map((u, i) => (
                            <div
                                key={i}
                                style={{
                                    padding: '10px 16px',
                                    borderBottom: '1px solid var(--border-light)',
                                    display: 'flex',
                                    gap: 10,
                                    animation: 'fadeIn 0.3s ease',
                                }}
                            >
                                <VisitorAvatar visitorId={u.visitor_id} size={32} />
                                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                    {/* Row 1: Country */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                        {u.country && <CountryFlag code={u.country} size="s" />}
                                        <span style={{ fontWeight: 600, fontSize: 12 }}>
                                            {u.country ? getCountryName(u.country) : 'Unknown'}
                                        </span>
                                    </div>
                                    {/* Row 2: Page path */}
                                    <div style={{ fontSize: 11, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', opacity: 0.7 }}>
                                        {u.current_page || '/'}
                                    </div>
                                    {/* Row 3: Tags */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, color: 'var(--text-muted)', background: 'var(--bg-card-hover)', padding: '1px 6px', borderRadius: 4 }}>
                                            <TechIcon type="browser" name={u.browser} />
                                            {u.browser || 'Unknown'}
                                        </span>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, color: 'var(--text-muted)', background: 'var(--bg-card-hover)', padding: '1px 6px', borderRadius: 4 }}>
                                            <TechIcon type="device" name={u.device_type} />
                                            {u.device_type || 'Desktop'}
                                        </span>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, color: 'var(--text-muted)', background: 'var(--bg-card-hover)', padding: '1px 6px', borderRadius: 4 }}>
                                            {u.source}
                                        </span>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10, padding: '1px 6px', borderRadius: 4, ...getSiteColor(u.site_id) }}>
                                            {u.site_domain && (
                                                <img
                                                    src={`https://www.google.com/s2/favicons?domain=${u.site_domain}&sz=32`}
                                                    alt=""
                                                    width={10}
                                                    height={10}
                                                    style={{ borderRadius: 2 }}
                                                    onError={(e) => { e.target.style.display = 'none'; }}
                                                />
                                            )}
                                            {u.site_name}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* ── Right: Full Map ── */}
            <div style={{ position: 'relative', overflow: 'hidden' }}>
                <VisitorMap
                    countries={data.countries}
                    activeUsers={data.activeUsers}
                />

                {/* ── Payments Widget (bottom-right, like realtime card) ── */}
                <div style={{
                    position: 'absolute',
                    bottom: 20,
                    right: 20,
                    zIndex: 10,
                    width: 320,
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    boxShadow: '0 4px 24px rgba(0,0,0,0.15)',
                    overflow: 'hidden',
                }}>
                    <button
                        onClick={() => setShowPayments(!showPayments)}
                        style={{
                            width: '100%',
                            padding: '10px 16px',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            color: 'var(--text)',
                            fontSize: 13,
                            fontWeight: 600,
                        }}
                    >
                        <span>Payments</span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {data.recentPayments.length} recent
                            <span style={{ marginLeft: 6 }}>{showPayments ? '\u25BC' : '\u25B2'}</span>
                        </span>
                    </button>

                    {showPayments && data.recentPayments.length > 0 && (
                        <div style={{ maxHeight: 280, overflowY: 'auto', borderTop: '1px solid var(--border-light)' }}>
                            {data.recentPayments.slice(0, 8).map((p, i) => (
                                <div
                                    key={p.id || i}
                                    style={{
                                        padding: '8px 16px',
                                        borderBottom: '1px solid var(--border-light)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        fontSize: 12,
                                        animation: i === 0 ? 'fadeIn 0.5s ease' : undefined,
                                    }}
                                >
                                    <span style={{ fontWeight: 700, color: 'var(--success, #22c55e)', minWidth: 60 }}>
                                        {formatAmount(p.amount)}
                                    </span>
                                    <span style={{ flex: 1, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {p.stripe_customer_email || p.site_name}
                                    </span>
                                    <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
                                        {formatTime(p.created_at)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
