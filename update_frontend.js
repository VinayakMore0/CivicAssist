const fs = require('fs');
const file = 'client/src/pages/IssueDetailPage.jsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Add state variables
const stateInsertion = `
  // Evidence State
  const [evidenceList, setEvidenceList] = useState([]);
  const [evidenceFile, setEvidenceFile] = useState(null);
  const [evidenceCaption, setEvidenceCaption] = useState('');
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [evidenceMessage, setEvidenceMessage] = useState('');
`;
content = content.replace('const { user } = React.useContext(AuthContext);', stateInsertion + '\n  const { user } = React.useContext(AuthContext);');

// 2. Add fetchEvidence
const fetchEvidenceInsertion = `
  const fetchEvidence = async () => {
    try {
      const res = await api.get(\`/issues/\${issueId}/evidence\`);
      setEvidenceList(res.data);
    } catch (err) {
      console.error(err);
    }
  };
`;
content = content.replace('useEffect(() => {', fetchEvidenceInsertion + '\n  useEffect(() => {');
content = content.replace('fetchPublicComments(1);', 'fetchPublicComments(1);\n    fetchEvidence();');

// 3. Add handlers
const handlersInsertion = `
  const handleEvidenceUpload = async (e) => {
    e.preventDefault();
    if (!evidenceFile) return;
    setUploadingEvidence(true);
    setEvidenceMessage('');
    const formData = new FormData();
    formData.append('file', evidenceFile);
    if (evidenceCaption) formData.append('caption', evidenceCaption);
    
    try {
      const res = await api.post(\`/issues/\${issueId}/evidence\`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setEvidenceList(prev => [res.data, ...prev]);
      setEvidenceFile(null);
      setEvidenceCaption('');
      setEvidenceMessage('Evidence uploaded successfully.');
    } catch (err) {
      setEvidenceMessage(err.response?.data?.message || 'Upload failed.');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleDeleteEvidence = async (evidenceId) => {
    if (!window.confirm('Are you sure you want to delete this evidence?')) return;
    try {
      await api.delete(\`/issues/\${issueId}/evidence/\${evidenceId}\`);
      setEvidenceList(prev => prev.filter(e => e._id !== evidenceId));
    } catch (err) {
      alert('Failed to delete evidence.');
    }
  };
`;
content = content.replace('const handleEditClick = (comment) => {', handlersInsertion + '\n  const handleEditClick = (comment) => {');

// 4. Add UI
const uiInsertion = `
      <div className="evidence-section" style={{ marginTop: '2rem', maxWidth: '800px' }}>
        <h3>Civic Evidence</h3>
        {evidenceList.length > 0 ? (
          <div className="evidence-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
            {evidenceList.map(ev => (
              <div key={ev._id} className="evidence-item" style={{ border: '1px solid #ddd', borderRadius: '4px', overflow: 'hidden' }}>
                {ev.fileType === 'image' ? (
                  <a href={ev.url} target="_blank" rel="noreferrer">
                    <img src={ev.url} alt={ev.caption || 'Evidence'} style={{ width: '100%', height: '100px', objectFit: 'cover' }} />
                  </a>
                ) : (
                  <div style={{ height: '100px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f5' }}>
                    <a href={ev.url} target="_blank" rel="noreferrer">📄 Document</a>
                  </div>
                )}
                <div style={{ padding: '0.5rem', fontSize: '0.8rem' }}>
                  {ev.caption && <p style={{ margin: '0 0 0.5rem 0' }}>{ev.caption}</p>}
                  <p style={{ margin: 0, color: '#666' }}>By {ev.uploadedBy?.username}</p>
                  {(user && (user._id === ev.uploadedBy?._id || user.role === 'Admin')) && (
                    <button onClick={() => handleDeleteEvidence(ev._id)} style={{ border: 'none', background: 'none', color: '#dc3545', cursor: 'pointer', padding: 0, marginTop: '0.5rem' }}>Delete</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p>No additional evidence attached.</p>
        )}

        {user && (
          <form onSubmit={handleEvidenceUpload} style={{ marginTop: '1rem', padding: '1rem', border: '1px solid #eee', borderRadius: '4px' }}>
            <h4>Add Evidence</h4>
            <div style={{ marginBottom: '0.5rem' }}>
              <input type="file" onChange={(e) => setEvidenceFile(e.target.files[0])} accept="image/*,application/pdf" disabled={uploadingEvidence} required />
            </div>
            <div style={{ marginBottom: '0.5rem' }}>
              <input type="text" placeholder="Caption (optional)" className="field-input" value={evidenceCaption} onChange={(e) => setEvidenceCaption(e.target.value)} disabled={uploadingEvidence} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!evidenceFile || uploadingEvidence}>
              {uploadingEvidence ? 'Uploading...' : 'Upload File'}
            </button>
            {evidenceMessage && <p style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>{evidenceMessage}</p>}
          </form>
        )}
      </div>
`;
content = content.replace('<div className="comments-section"', uiInsertion + '\n      <div className="comments-section"');

fs.writeFileSync(file, content);
