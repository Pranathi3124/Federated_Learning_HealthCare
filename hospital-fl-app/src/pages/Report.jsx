import React, { useRef, useState } from 'react';
import { Download, Activity, Heart, User, Calendar, Clipboard, Shield, Printer, RefreshCw, X, FileText, ArrowLeft } from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

const Report = ({ data, hospital, onClose }) => {
  const reportRef = useRef();
  const [isGenerating, setIsGenerating] = useState(false);

  const handleDownloadPDF = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    
    try {
      const element = reportRef.current;
      if (!element) throw new Error("Report element not found");
      
      await new Promise(resolve => setTimeout(resolve, 150));
      
      const canvas = await html2canvas(element, {
        scale: 3, // Higher scale for better PDF quality
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc) => {
          const clonedElement = clonedDoc.getElementById('printable-report');
          if (clonedElement) {
            clonedElement.style.boxShadow = 'none';
            clonedElement.style.border = 'none';
          }
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
      pdf.save(`${hospital?.name.replace(/\s+/g, '_')}_Report_${data.reportId}.pdf`);
    } catch (error) {
      console.error("PDF generation failed:", error);
      alert("Note: Use the 'Print / Save' button if the automatic download fails in your browser.");
    } finally {
      setIsGenerating(false);
    }
  };

  const getRiskColor = (prediction) => {
    return (prediction && prediction.includes('High Risk')) ? '#ef4444' : '#10b981';
  };

  return (
    <div style={{ background: '#f1f5f9', color: '#1e293b', minHeight: '100%' }}>
      <style>{`
        @media print {
          body * { display: none !important; }
          #printable-report, #printable-report * { display: block !important; visibility: visible !important; }
          #printable-report { 
            position: absolute; 
            left: 0; 
            top: 0; 
            width: 100% !important; 
            padding: 0 !important; 
            margin: 0 !important; 
            box-shadow: none !important;
            display: block !important;
          }
          .no-print { display: none !important; }
        }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .spin-icon { animation: spin 1s linear infinite; }
      `}</style>

      {/* Action Header */}
      <div className="no-print" style={{ 
        padding: '16px 24px', 
        background: '#ffffff', 
        borderBottom: '1px solid #e2e8f0', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        position: 'sticky',
        top: 0,
        zIndex: 100
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button 
            onClick={onClose}
            className="btn-secondary"
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              padding: '8px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              background: '#f8fafc',
              cursor: 'pointer',
              color: '#64748b',
              transition: 'all 0.2s'
            }}
            title="Back to Form"
          >
            <ArrowLeft size={20} />
            <span style={{ marginLeft: '8px', fontWeight: '500', fontSize: '0.875rem' }}>Back to Form</span>
          </button>
          <div style={{ background: 'rgba(14, 165, 233, 0.1)', padding: '8px', borderRadius: '8px' }}>
            <FileText size={20} color="var(--primary)" />
          </div>
          <h3 style={{ margin: 0, fontSize: '1.125rem', fontWeight: 600, color: '#0f172a' }}>Cardiology Report Preview</h3>
        </div>
        
        {hospital?.role !== 'doctor' && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              onClick={() => window.print()}
              className="btn-secondary"
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '8px',
                padding: '8px 16px',
                fontSize: '0.875rem'
              }}
            >
              <Printer size={16} /> Print / Save as PDF
            </button>
            
            <button 
              onClick={handleDownloadPDF}
              className="btn-primary"
              disabled={isGenerating}
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '8px',
                padding: '8px 16px',
                fontSize: '0.875rem',
                background: isGenerating ? '#94a3b8' : 'var(--primary)',
                opacity: isGenerating ? 0.7 : 1
              }}
            >
              {isGenerating ? (
                <>
                  <RefreshCw size={16} className="spin-icon" /> Generating...
                </>
              ) : (
                <>
                  <Download size={16} /> Download
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* The Actual Report Content */}
      <div 
        ref={reportRef} 
        id="printable-report"
        data-report-container="true"
        style={{ 
          width: '210mm', 
          minHeight: '297mm', 
          margin: '0 auto', 
          padding: '20mm', 
          background: '#ffffff',
          boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
          fontFamily: "'Inter', system-ui, sans-serif"
        }}
      >
        {/* Hospital Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0ea5e9', paddingBottom: '20px', marginBottom: '30px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <Activity size={32} color="#0ea5e9" />
              <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 800, letterSpacing: '-0.025em', color: '#0f172a' }}>
                {hospital?.name || 'Central General Hospital'}
              </h1>
            </div>
            <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>Department of Cardiology & Advanced Diagnostics</p>
            <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#94a3b8' }}>Federated Learning Network Member ID: {hospital?.id || 'HOSP-001'}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0ea5e9', textTransform: 'uppercase' }}>Medical Report</h2>
            <p style={{ margin: '8px 0 0 0', fontSize: '13px', color: '#64748b' }}><strong>Report ID:</strong> {data.reportId}</p>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}><strong>Date:</strong> {data.date}</p>
          </div>
        </div>

        {/* Patient Profile */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '30px', padding: '15px', background: '#f8fafc', borderRadius: '8px' }}>
          <div>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#0ea5e9', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Patient Information</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <p style={{ margin: 0, fontSize: '14px' }}><User size={14} style={{ marginRight: '8px', verticalAlign: 'middle', color: '#64748b' }} /> <strong>Name:</strong> Confidential Patient</p>
              <p style={{ margin: 0, fontSize: '14px' }}><Calendar size={14} style={{ marginRight: '8px', verticalAlign: 'middle', color: '#64748b' }} /> <strong>Age / Sex:</strong> {data.age} yrs / {data.sex === '1' ? 'Male' : 'Female'}</p>
            </div>
          </div>
          <div>
            <h4 style={{ margin: '0 0 10px 0', fontSize: '13px', color: '#0ea5e9', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Clinical Context</h4>
            <p style={{ margin: 0, fontSize: '14px' }}><Clipboard size={14} style={{ marginRight: '8px', verticalAlign: 'middle', color: '#64748b' }} /> <strong>Referral Reason:</strong> Cardiological Assessment</p>
            <p style={{ margin: '4px 0 0 0', fontSize: '14px' }}><Shield size={14} style={{ marginRight: '8px', verticalAlign: 'middle', color: '#64748b' }} /> <strong>Data Security:</strong> Differential Privacy Enabled</p>
          </div>
        </div>

        {/* Clinical Observations */}
        <div style={{ marginBottom: '30px' }}>
          <h3 style={{ fontSize: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '15px', fontWeight: 700 }}>1. Clinical Observations & Diagnostic Tests</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <tbody>
              <tr style={{ background: '#f8fafc' }}>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0', width: '30%' }}><strong>Resting Blood Pressure</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>{data.trestbps} mm Hg</td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0', width: '30%' }}><strong>Serum Cholesterol</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>{data.chol} mg/dl</td>
              </tr>
              <tr>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}><strong>Chest Pain Type</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>Type {data.cp}</td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}><strong>Fasting Blood Sugar</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>{data.fbs === '1' ? '> 120 mg/dl' : '< 120 mg/dl'}</td>
              </tr>
              <tr style={{ background: '#f8fafc' }}>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}><strong>Max Heart Rate</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>{data.thalach} bpm</td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}><strong>Resting ECG</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>Type {data.restecg}</td>
              </tr>
              <tr>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}><strong>ST Depression</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>{data.oldpeak}</td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}><strong>Vessels Coloring</strong></td>
                <td style={{ padding: '8px', border: '1px solid #e2e8f0' }}>{data.ca}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* AI Interpretation */}
        <div style={{ marginBottom: '30px' }}>
          <h3 style={{ fontSize: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '15px', fontWeight: 700 }}>2. AI-Assisted Diagnostic Evaluation</h3>
          <div style={{ padding: '20px', border: `2px solid ${getRiskColor(data.prediction)}`, borderRadius: '12px', display: 'flex', gap: '20px', alignItems: 'center' }}>
            <div style={{ background: getRiskColor(data.prediction), borderRadius: '50%', width: '50px', height: '50px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
              <Heart size={30} fill="white" />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: '14px', color: '#64748b' }}>Diagnostic Impression:</p>
              <h2 style={{ margin: 0, color: getRiskColor(data.prediction), fontSize: '24px', fontWeight: 800 }}>{data.prediction}</h2>
              <p style={{ margin: '4px 0 0 0', fontSize: '14px' }}><strong>Confidence Score:</strong> {(data.probability * 100).toFixed(2)}%</p>
            </div>
          </div>
          <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: '10px', fontStyle: 'italic' }}>
            * This evaluation is generated by the federated global model aggregate. All local data remained on-site during training.
          </p>
        </div>

        {/* Clinical Recommendations */}
        <div style={{ marginBottom: '40px' }}>
          <h3 style={{ fontSize: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '15px', fontWeight: 700 }}>3. Clinical Recommendations</h3>
          <div style={{ padding: '15px', background: '#f1f5f9', borderRadius: '8px', fontSize: '14px', lineHeight: '1.6' }}>
            {data.prediction.includes('High Risk') ? (
              <ul style={{ margin: 0, paddingLeft: '20px' }}>
                <li>Urgent consultation with a cardiologist is highly recommended.</li>
                <li>Monitor blood pressure and fasting sugars daily.</li>
                <li>Avoid strenuous physical activity until cleared by a physician.</li>
                <li>Review of medications (statins/anti-hypertensives) may be required.</li>
              </ul>
            ) : (
              <ul style={{ margin: 0, paddingLeft: '20px' }}>
                <li>Maintain a heart-healthy diet low in saturated fats and sodium.</li>
                <li>Continue regular aerobic exercise (150 mins/week).</li>
                <li>Schedule a routine follow-up check in 6 months.</li>
                <li>Excellent metrics observed in fasting sugars and ECG profile.</li>
              </ul>
            )}
          </div>
        </div>

        {/* Footer / Signature */}
        <div style={{ marginTop: 'auto', paddingTop: '40px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div>
              <div style={{ width: '200px', borderBottom: '1px solid #334155', marginBottom: '10px' }}></div>
              <p style={{ margin: 0, fontSize: '12px', fontWeight: 600 }}>Clinical Reviewer / AI System</p>
              <p style={{ margin: 0, fontSize: '10px', color: '#64748b' }}>Issued by HealthFed AI Network</p>
            </div>
            <div style={{ textAlign: 'right', maxWidth: '300px' }}>
              <p style={{ margin: 0, fontSize: '9px', color: '#94a3b8', fontStyle: 'italic' }}>
                Disclaimer: This report is provided by an AI-assisted Federated Learning system for diagnostic support. 
                Final clinical decisions must be made by a licensed medical professional in accordance with facility protocols.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Report;
