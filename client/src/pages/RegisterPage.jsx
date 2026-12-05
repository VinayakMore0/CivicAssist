  import React, { useState, useContext } from 'react';
  import { useNavigate, Link } from 'react-router-dom';
  import { AuthContext } from '../contexts/AuthContext';

  const RegisterPage = () => {
    const [formData, setFormData] = useState({ username: '', email: '', password: '' });
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const { register } = useContext(AuthContext);
    const navigate = useNavigate();

    const { username, email, password } = formData;
    const onChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

    const onSubmit = async (e) => {
      e.preventDefault();
      setError('');
      setSubmitting(true);
      try {
        await register(username, email, password);
        navigate('/');
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to register. Please try again.');
        setSubmitting(false);
      }
    };

    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color)', padding: '2rem 1rem' }}>
        <div style={{ width: '100%', maxWidth: '460px' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🌿</div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--primary)', margin: 0, letterSpacing: '-0.04em' }}>Civic Assist</h1>
            <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>Help your community, one report at a time</p>
          </div>

          <div style={{ background: 'var(--card-bg)', borderRadius: '16px', boxShadow: '0 16px 32px rgba(31,41,55,0.08)', padding: '2.5rem', border: '1px solid var(--border-light)' }}>
            <h2 style={{ textAlign: 'center', fontSize: '1.5rem', marginBottom: '2rem', color: 'var(--text-main)' }}>Create your account</h2>

            {error && (
              <div style={{ padding: '0.85rem 1.2rem', background: 'var(--danger-bg)', border: '1px solid #FECACA', borderRadius: '10px', color: 'var(--danger)', fontSize: '0.9rem', marginBottom: '1.5rem', fontWeight: 500 }}>
                {error}
              </div>
            )}

            <form onSubmit={onSubmit}>
              <div className="form-group">
                <label>Username</label>
                <input type="text" name="username" value={username} onChange={onChange} placeholder="Your display name" required />
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <input type="email" name="email" value={email} onChange={onChange} placeholder="your.email@example.com" required />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input type="password" name="password" value={password} onChange={onChange} placeholder="Min 8 chars, upper/lower/number/special" required />
              </div>
              <button type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%', padding: '1rem', fontSize: '1rem', borderRadius: '12px' }}>
                {submitting ? 'Creating account…' : 'Create Account'}
              </button>
            </form>

            <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Already have an account? <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600 }}>Sign in</Link>
            </div>
          </div>
        </div>
      </div>
    );
  };

  export default RegisterPage;
