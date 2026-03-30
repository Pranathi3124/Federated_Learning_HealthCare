import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function Report() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state || {};

  const { predictionResult, predictionDetails, hospital } = state;
  const hasData = !!predictionDetails;

  const handleDownload = () => {
    if (!hasData) return;

    const lines = [];
    lines.push('--- HealthFed AI Prediction Report ---');
    lines.push(`Hospital: ${hospital?.name || 'N/A'} (${hospital?.id || 'N/A'})`);
    lines.push(`Region: ${hospital?.region || 'N/A'}`);
    lines.push(`Result: ${predictionResult}`);
    lines.push(`Confidence: ${(predictionDetails?.probability ?? 0) * 100}%`);
    lines.push('');
    lines.push('Risk Factors:');
    Object.entries(predictionDetails?.risk_factors || {}).forEach(([k,v]) => {
      lines.push(` - ${k.toUpperCase()}: ${v}`);
    });
    lines.push('');
    lines.push('Recommendations:');
    (predictionDetails?.suggestions || []).forEach((r, i) => {
      lines.push(` ${i + 1}. ${r}`);
    });
    lines.push('');
    lines.push('--- End of report ---');

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `healthfed_report_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ minHeight: '100vh', padding: '24px', background: 'radial-gradient(circle at top right, #1e293b, #020617)' }}>
      <div className="glass-panel" style={{ width: '100%', maxWidth: '770px', margin: '0 auto', padding: '24px' }}>
        <button className="btn-secondary" style={{ marginBottom: '16px' }} onClick={() => navigate(-1)}>
          Back
        </button>

        <h2>Detailed Prediction Report</h2>

        {!hasData && (
          <div style={{ padding: '16px', border: '1px solid rgba(148,163,184,0.4)', borderRadius: '8px', color: '#f8fafc' }}>
            No prediction data available. Please run prediction first.
          </div>
        )}

        {hasData && (
          <>
            <div style={{ marginBottom: '14px' }}>
              <strong>Result:</strong> {predictionResult}
            </div>
            <div style={{ marginBottom: '14px' }}>
              <strong>Confidence:</strong> {(predictionDetails.probability * 100).toFixed(1)}%
            </div>

            <div style={{ marginBottom: '14px' }}>
              <strong>Reason:</strong>
              <ul style={{ marginTop: '8px', color: '#f8fafc' }}>
                {Object.entries(predictionDetails.risk_factors || {}).map(([k,v]) => (
                  <li key={k}>{k.toUpperCase()}: {v}</li>
                ))}
              </ul>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <strong>Recommendations:</strong>
              <ol style={{ marginTop: '8px', color: '#f8fafc' }}>
                {(predictionDetails.suggestions || []).map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ol>
            </div>

            <button className="btn-primary" onClick={handleDownload}>
              Download Report
            </button>
          </>
        )}
      </div>
    </div>
  );
}
