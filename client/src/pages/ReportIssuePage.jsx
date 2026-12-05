import React from 'react';
import { Link } from 'react-router-dom';
import ReportIssueForm from '../components/ReportIssueForm';

const ReportIssuePage = () => {
  return (
    <div style={{ maxWidth: '800px', margin: '2rem auto', padding: '0 1rem' }}>
      <div style={{ background: 'var(--card-bg)', borderRadius: '16px', padding: '2.5rem', border: '1px solid var(--border-light)', boxShadow: '0 10px 25px rgba(0,0,0,0.02)' }}>
        <div style={{ marginBottom: '2rem', textAlign: 'center' }}>
          <h2 style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--primary)', marginBottom: '0.5rem' }}>Report an Issue</h2>
          <p style={{ color: 'var(--text-muted)' }}>Help improve your community by reporting civic issues.</p>
        </div>
        <ReportIssueForm />
      </div>
    </div>
  );
};

export default ReportIssuePage;
