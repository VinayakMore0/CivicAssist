import React, { useState, useEffect, useContext } from 'react';
import api from '../services/api';
import { AuthContext } from '../contexts/AuthContext';

const STAT_CARDS_CITIZEN = [
  { key: 'issuesReported', label: 'Issues Reported', emoji: '📋', color: 'var(--primary)', bg: '#EEF1E8' },
  { key: 'publicComments', label: 'Public Comments', emoji: '💬', color: '#1D4ED8', bg: '#DBEAFE' },
  { key: 'evidenceUploaded', label: 'Evidence Files', emoji: '📎', color: '#B45309', bg: '#FEF3C7' },
];
const STAT_CARDS_ADMIN = [
  { key: 'investigationNotes', label: 'Investigation Notes', emoji: '🔍', color: 'var(--accent)', bg: '#FEF4EC' },
  { key: 'issuesResolved', label: 'Issues Resolved', emoji: '✅', color: '#065F46', bg: '#D1FAE5' },
];

const AnalyticsPage = () => {
  const { user } = useContext(AuthContext);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const response = await api.get('/analytics/me');
        setStats(response.data);
      } catch (err) {
        setError('Failed to load analytics data.');
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, []);

  if (loading) return <div className="loading-state"><div className="loading-spinner"></div>Loading analytics…</div>;
  if (error) return <div className="empty-state" style={{ color: 'var(--danger)' }}>{error}</div>;

  const allCards = user?.role === 'Admin'
    ? [...STAT_CARDS_CITIZEN, ...STAT_CARDS_ADMIN]
    : STAT_CARDS_CITIZEN;

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '2.5rem' }}>
        <h1 style={{ fontSize: '2.25rem', fontWeight: 800, letterSpacing: '-0.03em', marginBottom: '0.5rem' }}>
          My Contributions
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '1.1rem' }}>
          Thank you for helping your community, <strong style={{ color: 'var(--primary)' }}>{user?.username}</strong>! Here's your impact so far.
        </p>
      </div>

      {/* Stats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem', marginBottom: '3rem' }}>
        {allCards.map(card => (
          <div
            key={card.key}
            style={{
              background: card.bg,
              border: `1px solid ${card.color}20`,
              borderRadius: '16px',
              padding: '2rem 1.5rem',
              textAlign: 'center',
              transition: 'all 0.25s ease',
              cursor: 'default',
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-4px)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}
          >
            <div style={{ fontSize: '2.25rem', marginBottom: '0.75rem' }}>{card.emoji}</div>
            <div style={{ fontSize: '3.5rem', fontWeight: 800, color: card.color, lineHeight: 1, marginBottom: '0.5rem' }}>
              {stats[card.key] ?? 0}
            </div>
            <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '1rem' }}>{card.label}</div>
          </div>
        ))}
      </div>

      {/* Motivational footer */}
      <div style={{
        background: 'linear-gradient(135deg, #EEF1E8, #F8F7F4)',
        borderRadius: '16px',
        padding: '2rem',
        border: '1px solid #D3DDC1',
        textAlign: 'center'
      }}>
        <div style={{ fontSize: '2rem', marginBottom: '0.75rem' }}>🌿</div>
        <p style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '1.1rem', margin: 0 }}>
          Every report helps build a better community.
        </p>
        <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem', marginBottom: 0 }}>
          Keep contributing — your voice matters.
        </p>
      </div>
    </div>
  );
};

export default AnalyticsPage;
