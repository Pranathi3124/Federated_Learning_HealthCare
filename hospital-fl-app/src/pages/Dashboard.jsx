import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Activity, Database, Server, UserPlus, FileHeart, LogOut, ShieldCheck, CheckSquare2, RefreshCw, FileText, Download, X } from 'lucide-react';
import Report from './Report';

export default function Dashboard({ hospital, onLogout }) {
  const [patients, setPatients] = useState([]);
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState(null);
  const [adminDateFilter, setAdminDateFilter] = useState('');

  const [currentView, setCurrentView] = useState(hospital?.role === 'doctor' ? 'database' : 'predict'); // 'database' or 'predict'
  const [formData, setFormData] = useState({
    age: '', sex: '', cp: '', trestbps: '', chol: '', fbs: '', restecg: '',
    thalach: '', exang: '', oldpeak: '', slope: '', ca: '', thal: ''
  });
  const [predictionStatus, setPredictionStatus] = useState('idle'); // idle, predicting, result
  const [predictionResult, setPredictionResult] = useState('');

  const [flStatus, setFlStatus] = useState('idle'); // idle, training, complete, error
  const [flErrorMessage, setFlErrorMessage] = useState(null);
  const suppressFlErrorRef = useRef(false);
  const lastApiTrainingStatusRef = useRef(null);
  const completeDismissTimerRef = useRef(null);

  const [showReport, setShowReport] = useState(false);
  const [reportData, setReportData] = useState(null);

  const loadRecords = useCallback(async (options = {}) => {
    const { silent = false } = options;
    if (!hospital?.id) return;
    if (!silent) {
      setDbLoading(true);
      setDbError(null);
    }
    try {
      const res = await fetch(
        `http://127.0.0.1:8000/records?hospital_id=${encodeURIComponent(hospital.id)}`
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      
      let filteredData = Array.isArray(data) ? data : [];
      if (hospital?.role === 'doctor') {
        const todayStr = new Date().toISOString().slice(0, 10);
        filteredData = filteredData.filter(p => p.timestamp === todayStr && p.assigned_doctor === hospital.userId);
      } else if (adminDateFilter) {
        filteredData = filteredData.filter(p => p.timestamp === adminDateFilter);
      }
      
      setPatients(filteredData);
    } catch (e) {
      console.error('Records fetch error:', e);
      if (!silent) {
        setDbError('Could not load EHR from the API. Is the backend running on port 8000?');
        setPatients([]);
      }
    } finally {
      if (!silent) setDbLoading(false);
    }
  }, [hospital?.id, hospital?.role, hospital?.userId, adminDateFilter]);

  useEffect(() => {
    if (currentView === 'database') {
      loadRecords();
    }
  }, [currentView, loadRecords]);

  // Poll backend for real-time FL training status
  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        const res = await fetch('http://127.0.0.1:8000/status');
        if (res.ok) {
          const data = await res.json();
          const prev = lastApiTrainingStatusRef.current;
          lastApiTrainingStatusRef.current = data.status;

          if (data.status === 'training') {
            suppressFlErrorRef.current = false;
            if (completeDismissTimerRef.current) {
              clearTimeout(completeDismissTimerRef.current);
              completeDismissTimerRef.current = null;
            }
            setFlStatus('training');
            setFlErrorMessage(null);
            return;
          }

          if (data.status === 'complete') {
            suppressFlErrorRef.current = false;
            setFlErrorMessage(null);
            // Backend keeps "complete" until the next run. Only react once when leaving "training"
            // so we don't stack timeouts or fight the 5s "success" UI with repeated polls.
            if (prev === 'training') {
              setFlStatus('complete');
              if (completeDismissTimerRef.current) clearTimeout(completeDismissTimerRef.current);
              completeDismissTimerRef.current = setTimeout(() => {
                setFlStatus('idle');
                completeDismissTimerRef.current = null;
              }, 5000);
            }
            return;
          }

          if (data.status === 'error' && !suppressFlErrorRef.current) {
            setFlStatus('error');
            const msg = data.message || 'Federated training failed.';
            setFlErrorMessage(msg.length > 800 ? `${msg.slice(0, 800)}…` : msg);
            return;
          }

          if (data.status === 'idle') {
            suppressFlErrorRef.current = false;
            setFlErrorMessage(null);
            if (completeDismissTimerRef.current) {
              clearTimeout(completeDismissTimerRef.current);
              completeDismissTimerRef.current = null;
            }
            setFlStatus('idle');
          }
        }
      } catch (e) {
        // Backend not reachable, ignore
      }
    }, 2000);
    return () => {
      clearInterval(interval);
      if (completeDismissTimerRef.current) clearTimeout(completeDismissTimerRef.current);
    };
  }, []);

  const handlePredict = async (e) => {
    e.preventDefault();
    if (!hospital?.id) return;
    if (!formData.age || !formData.sex || !formData.cp || !formData.trestbps || !formData.chol ||
      !formData.fbs || !formData.restecg || !formData.thalach || !formData.exang ||
      !formData.oldpeak || !formData.slope || !formData.ca || !formData.thal) return;

    setPredictionStatus('predicting');

    try {
      const response = await fetch('http://127.0.0.1:8000/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospital_id: hospital.id,
          age: parseFloat(formData.age),
          sex: parseInt(formData.sex),
          cp: parseInt(formData.cp),
          trestbps: parseFloat(formData.trestbps),
          chol: parseFloat(formData.chol),
          fbs: parseInt(formData.fbs),
          restecg: parseInt(formData.restecg),
          thalach: parseFloat(formData.thalach),
          exang: parseInt(formData.exang),
          oldpeak: parseFloat(formData.oldpeak),
          slope: parseInt(formData.slope),
          ca: parseInt(formData.ca),
          thal: parseInt(formData.thal)
        })
      });

      if (response.ok) {
        const data = await response.json();
        setPredictionResult(data.prediction);
        setPredictionStatus('result');
        setFlStatus('training');

        // Save current patient data for the report
        setReportData({
          ...formData,
          prediction: data.prediction,
          probability: data.probability,
          date: new Date().toLocaleDateString(),
          reportId: `REP-${Math.floor(100000 + Math.random() * 900000)}`
        });

        await loadRecords({ silent: true });
      }
    } catch (error) {
      console.error("API Error:", error);
      setPredictionStatus('idle');
    }
  };

  const handleViewHistoricalReport = (patientRow) => {
    setReportData({
      age: patientRow.age,
      sex: String(patientRow.sex),
      cp: String(patientRow.cp),
      trestbps: String(patientRow.trestbps),
      chol: String(patientRow.chol),
      fbs: String(patientRow.fbs),
      restecg: String(patientRow.restecg),
      thalach: String(patientRow.thalach),
      exang: String(patientRow.exang),
      oldpeak: String(patientRow.oldpeak),
      slope: String(patientRow.slope),
      ca: String(patientRow.ca),
      thal: String(patientRow.thal),
      prediction: patientRow.result_label || (patientRow.result == 1 ? 'Positive (High Risk)' : 'Negative (Low Risk)'),
      probability: 0.85, 
      date: patientRow.timestamp ? new Date(patientRow.timestamp).toLocaleDateString() : new Date().toLocaleDateString(), 
      reportId: `REP-${String(patientRow.row).padStart(6, '0')}`
    });
    setShowReport(true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', padding: '24px' }}>
      {/* Header */}
      <header className="glass-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Activity color="var(--primary)" size={28} />
          <h2 style={{ margin: 0 }}>HealthFed AI <span style={{ color: 'var(--text-muted)', fontSize: '1rem', fontWeight: '400', marginLeft: '12px' }}>| {hospital.name} ({hospital.role === 'doctor' ? 'Doctor' : 'Admin'})</span></h2>
        </div>
        <button className="btn-secondary" onClick={onLogout} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <LogOut size={16} /> Secure Logout
        </button>
      </header>

      {/* Main Content - Left Navigation + Right Content */}
      <div style={{ display: 'flex', gap: '24px', flex: 1 }}>

        {/* Left Navigation Panel */}
        <div className="glass-panel" style={{ width: '280px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <h3 style={{ margin: '0 0 20px 0', color: 'var(--primary)' }}>Navigation</h3>

          <button
            className={`btn-secondary ${currentView === 'database' ? 'active' : ''}`}
            onClick={() => setCurrentView('database')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              width: '100%',
              justifyContent: 'flex-start',
              background: currentView === 'database' ? 'rgba(14, 165, 233, 0.1)' : 'transparent',
              border: currentView === 'database' ? '1px solid var(--primary)' : '1px solid var(--surface-border)'
            }}
          >
            <Database size={20} />
            {hospital?.role === 'doctor' ? 'View Patient Reports' : 'View Database'}
          </button>

          {hospital?.role !== 'doctor' && (
            <button
              className={`btn-secondary ${currentView === 'predict' ? 'active' : ''}`}
              onClick={() => setCurrentView('predict')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                width: '100%',
                justifyContent: 'flex-start',
                background: currentView === 'predict' ? 'rgba(14, 165, 233, 0.1)' : 'transparent',
                border: currentView === 'predict' ? '1px solid var(--primary)' : '1px solid var(--surface-border)'
              }}
            >
              <UserPlus size={20} />
              Predict New Patient
            </button>
          )}
        </div>

        {/* Right Content Area */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>

          {/* Database View */}
          {currentView === 'database' && (
            <div className="glass-panel" style={{ padding: '24px', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <Database color="var(--primary)" />
                  <div>
                    <h3 style={{ margin: 0 }}>{hospital?.role === 'doctor' ? 'Clinical Reports' : 'Local Patient Database'}</h3>
                    <p style={{ margin: '6px 0 0 0', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                      {hospital?.role === 'doctor' ? 'Generated AI diagnostic reports for patients at this facility.' : 'Rows match your hospital EHR file on the server (oldest at top, new saves at bottom).'}
                    </p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {hospital?.role !== 'doctor' && (
                    <input 
                      type="date" 
                      className="input-field" 
                      style={{ padding: '6px 12px', minHeight: '36px', width: 'auto' }}
                      value={adminDateFilter}
                      onChange={(e) => setAdminDateFilter(e.target.value)}
                      title="Filter database by prediction date"
                    />
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => loadRecords()}
                    disabled={dbLoading}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '36px' }}
                  >
                    <RefreshCw size={16} className={dbLoading ? 'spin-icon' : ''} />
                    Refresh
                  </button>
                </div>
              </div>

              {dbError && (
                <div style={{ marginBottom: '16px', padding: '12px 16px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', fontSize: '0.875rem' }}>
                  {dbError}
                </div>
              )}

              {dbLoading && patients.length === 0 && !dbError ? (
                <div className="database-empty">Loading records…</div>
              ) : patients.length === 0 ? (
                <div className="database-empty">
                  {hospital?.role === 'doctor' ? (
                    <>No reports have been assigned to you today.</>
                  ) : (
                    <>
                      No saved patients yet for <strong style={{ color: 'var(--text-main)' }}>{hospital?.id}</strong>.
                      Use <em>Predict New Patient</em> to add the first record.
                    </>
                  )}
                </div>
              ) : (
                <div className="database-scroll" style={{ flex: 1, minHeight: '200px' }}>
                  <table className="data-table data-table--compact">
                    <thead>
                      <tr>
                        <th>Patient ID</th>
                        {hospital?.role !== 'doctor' && (
                          <>
                            <th>Age</th>
                            <th>Gender</th>
                            <th>CP</th>
                            <th>BP</th>
                            <th>Chol</th>
                            <th>FBS</th>
                            <th>ECG</th>
                            <th>Thalach</th>
                            <th>Exang</th>
                            <th>Oldpeak</th>
                            <th>Slope</th>
                            <th>Ca</th>
                            <th>Thal</th>
                          </>
                        )}
                        <th>Result</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {patients.map((p) => {
                        const label = p.result_label ?? formatResultLabel(p.result);
                        const high = isHighRiskLabel(label);
                        return (
                          <tr key={`${p.row}-${p.age}-${p.trestbps}`}>
                            <td><strong style={{ color: 'var(--text-main)' }}>PAT-{String(p.row).padStart(4, '0')}</strong></td>
                            {hospital?.role !== 'doctor' && (
                              <>
                                <td>{formatCell(p.age)}</td>
                                <td>{formatSex(p.sex)}</td>
                                <td>{formatCell(p.cp)}</td>
                                <td>{formatCell(p.trestbps)}</td>
                                <td>{formatCell(p.chol)}</td>
                                <td>{formatCell(p.fbs)}</td>
                                <td>{formatCell(p.restecg)}</td>
                                <td>{formatCell(p.thalach)}</td>
                                <td>{formatCell(p.exang)}</td>
                                <td>{formatCell(p.oldpeak)}</td>
                                <td>{formatCell(p.slope)}</td>
                                <td>{formatCell(p.ca)}</td>
                                <td>{formatCell(p.thal)}</td>
                              </>
                            )}
                            <td>
                              <span className={`status-badge ${high ? 'status-negative' : 'status-positive'}`}>
                                {label}
                              </span>
                            </td>
                            <td>
                              <button
                                className="btn-secondary"
                                style={{ padding: '4px 8px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                                onClick={() => handleViewHistoricalReport(p)}
                              >
                                <FileText size={14} /> Report
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Prediction View */}
          {currentView === 'predict' && (
            <>
              {/* Prediction Form */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                  <UserPlus color="var(--primary)" />
                  <h3>New Patient Prediction</h3>
                </div>

                <form onSubmit={handlePredict} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Age</label>
                    <input type="number" className="input-field" value={formData.age} onChange={e => setFormData({ ...formData, age: e.target.value })} placeholder="e.g. 45" required />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Gender</label>
                    <select className="input-field" value={formData.sex} onChange={e => setFormData({ ...formData, sex: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="0">Female</option>
                      <option value="1">Male</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Chest Pain Type</label>
                    <select className="input-field" value={formData.cp} onChange={e => setFormData({ ...formData, cp: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="0">Typical Angina</option>
                      <option value="1">Atypical Angina</option>
                      <option value="2">Non-anginal Pain</option>
                      <option value="3">Asymptomatic</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Resting BP</label>
                    <input type="number" className="input-field" value={formData.trestbps} onChange={e => setFormData({ ...formData, trestbps: e.target.value })} placeholder="e.g. 120" required />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Cholesterol</label>
                    <input type="number" className="input-field" value={formData.chol} onChange={e => setFormData({ ...formData, chol: e.target.value })} placeholder="e.g. 210" required />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Fasting BS &gt;120</label>
                    <select className="input-field" value={formData.fbs} onChange={e => setFormData({ ...formData, fbs: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="0">No</option>
                      <option value="1">Yes</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Resting ECG</label>
                    <select className="input-field" value={formData.restecg} onChange={e => setFormData({ ...formData, restecg: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="0">Normal</option>
                      <option value="1">ST-T Wave Abnormality</option>
                      <option value="2">Left Ventricular Hypertrophy</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Max Heart Rate</label>
                    <input type="number" className="input-field" value={formData.thalach} onChange={e => setFormData({ ...formData, thalach: e.target.value })} placeholder="e.g. 150" required />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Exercise Angina</label>
                    <select className="input-field" value={formData.exang} onChange={e => setFormData({ ...formData, exang: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="0">No</option>
                      <option value="1">Yes</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>ST Depression</label>
                    <input type="number" step="0.1" className="input-field" value={formData.oldpeak} onChange={e => setFormData({ ...formData, oldpeak: e.target.value })} placeholder="e.g. 1.2" required />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>ST Slope</label>
                    <select className="input-field" value={formData.slope} onChange={e => setFormData({ ...formData, slope: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="0">Upsloping</option>
                      <option value="1">Flat</option>
                      <option value="2">Downsloping</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Major Vessels</label>
                    <select className="input-field" value={formData.ca} onChange={e => setFormData({ ...formData, ca: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="0">0</option>
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.875rem', marginBottom: '6px', color: 'var(--text-muted)' }}>Thalassemia</label>
                    <select className="input-field" value={formData.thal} onChange={e => setFormData({ ...formData, thal: e.target.value })} required>
                      <option value="">Select</option>
                      <option value="3">Normal</option>
                      <option value="6">Fixed Defect</option>
                      <option value="7">Reversible Defect</option>
                    </select>
                  </div>

                  <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'center', marginTop: '16px' }}>
                    <button type="submit" className="btn-primary" disabled={predictionStatus === 'predicting'}>
                      {predictionStatus === 'predicting' ? 'Analyzing via PyTorch Model...' : 'Run Local Prediction'}
                    </button>
                  </div>
                </form>

                {predictionStatus === 'result' && (
                  <div style={{ marginTop: '20px', padding: '16px', borderRadius: '8px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--surface-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                      <FileHeart size={20} color={isHighRiskLabel(predictionResult) ? 'var(--danger)' : 'var(--success)'} />
                      <h4 style={{ margin: 0 }}>Prediction Result</h4>
                    </div>
                    <p>Disease Risk: <strong style={{ color: isHighRiskLabel(predictionResult) ? 'var(--danger)' : 'var(--success)' }}>{predictionResult}</strong></p>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginTop: '4px' }}>Patient added to EHR. Triggering active training.</p>

                    <button
                      className="btn-primary"
                      onClick={() => setShowReport(true)}
                      style={{ marginTop: '16px', display: 'flex', alignItems: 'center', gap: '8px', background: 'var(--success)', borderColor: 'var(--success)' }}
                    >
                      <FileText size={18} /> View Medical Report
                    </button>
                  </div>
                )}
              </div>

              {/* FL Status Panel */}
              <div className="glass-panel" style={{ padding: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
                  <Server color="var(--primary)" />
                  <h3>Federated Learning Status</h3>
                </div>

                {flStatus === 'error' && flErrorMessage && (
                  <div style={{ marginBottom: '20px', padding: '14px 16px', background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: '8px', fontSize: '0.8125rem', lineHeight: 1.5, color: '#fecaca' }}>
                    <strong style={{ display: 'block', marginBottom: '6px' }}>Training could not finish</strong>
                    <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{flErrorMessage}</span>
                    <button type="button" className="btn-secondary" style={{ marginTop: '12px' }} onClick={() => { suppressFlErrorRef.current = true; setFlStatus('idle'); setFlErrorMessage(null); }}>
                      Dismiss
                    </button>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <StatusRow active={flStatus === 'training' || flStatus === 'complete'} icon={<Database size={18} />} text="Saving securely to Local EHR" />
                  <StatusRow active={flStatus === 'training' || flStatus === 'complete'} icon={<CheckSquare2 size={18} />} text="Training Local PyTorch Model" loading={flStatus === 'training'} />
                  <StatusRow
                    active={flStatus === 'training' || flStatus === 'complete'}
                    icon={<ShieldCheck size={18} />}
                    text={
                      flStatus === 'complete'
                        ? 'TLS Encrypted Global Sync (Flower) - Done'
                        : flStatus === 'training'
                          ? 'TLS Encrypted Global Sync (Flower) - In Progress'
                          : flStatus === 'error'
                            ? 'TLS Encrypted Global Sync (Flower) - Stopped (error)'
                            : 'TLS Encrypted Global Sync (Flower) - Pending'
                    }
                    loading={flStatus === 'training'}
                  />
                </div>

                {flStatus === 'complete' && (
                  <div style={{ marginTop: '24px', padding: '12px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid var(--success)', borderRadius: '8px', color: 'var(--success)', textAlign: 'center', fontSize: '0.875rem' }}>
                    Global Model Updated Successfully
                  </div>
                )}
                {flStatus === 'idle' && (
                  <div style={{ marginTop: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                    Waiting for new data to trigger training...
                  </div>
                )}
              </div>
            </>
          )}

          {/* Report Modal (Global to Right Content) */}
          {showReport && reportData && (
            <div style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(0,0,0,0.85)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 1000,
              padding: '20px'
            }}>
              <div className="glass-panel" style={{
                width: '100%',
                maxWidth: '900px',
                maxHeight: '90vh',
                overflowY: 'auto',
                position: 'relative',
                padding: 0,
                background: 'white',
                color: '#334155'
              }}>
                <button
                  onClick={() => setShowReport(false)}
                  style={{
                    position: 'absolute',
                    top: '16px',
                    right: '16px',
                    background: '#f1f5f9',
                    border: 'none',
                    borderRadius: '50%',
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#64748b',
                    zIndex: 10
                  }}
                >
                  <X size={20} />
                </button>

                <Report data={reportData} hospital={hospital} onClose={() => setShowReport(false)} />
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

function formatSex(value) {
  const n = parseInt(String(value), 10);
  if (n === 0) return 'Female';
  if (n === 1) return 'Male';
  return value === '' || value == null ? '—' : String(value);
}

function formatCell(value) {
  if (value === '' || value == null || Number.isNaN(value)) return '—';
  if (typeof value === 'number' && !Number.isInteger(value)) return String(Math.round(value * 100) / 100);
  return String(value);
}

function formatResultLabel(result) {
  if (result === 1 || result === '1' || result === true) return 'Positive (High Risk)';
  if (result === 0 || result === '0' || result === false) return 'Negative (Low Risk)';
  const s = String(result);
  if (s.toLowerCase().includes('positive')) return 'Positive (High Risk)';
  if (s.toLowerCase().includes('negative')) return 'Negative (Low Risk)';
  return s || '—';
}

function isHighRiskLabel(label) {
  return typeof label === 'string' && label.includes('High Risk');
}

function StatusRow({ active, icon, text, loading }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      padding: '12px',
      borderRadius: '8px',
      background: active ? 'rgba(14, 165, 233, 0.1)' : 'rgba(255,255,255,0.02)',
      border: `1px solid ${active ? 'var(--primary-glow)' : 'transparent'}`,
      color: active ? 'white' : 'var(--text-muted)',
      transition: 'all 0.3s'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '24px', height: '24px', color: active ? 'var(--primary)' : 'inherit' }}>
        {icon}
      </div>
      <span style={{ flex: 1, fontSize: '0.875rem', fontWeight: active ? '500' : '400' }}>{text}</span>
      {loading && (
        <div
          style={{
            width: '16px',
            height: '16px',
            borderRadius: '50%',
            border: '2px solid var(--primary)',
            borderTopColor: 'transparent',
            animation: 'fl-spin 0.8s linear infinite',
            flexShrink: 0
          }}
        />
      )}
      <style>{`
        @keyframes fl-spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
