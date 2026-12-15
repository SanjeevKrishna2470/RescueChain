import { useMemo, useState } from 'react';
import { Download, FileText, MessageSquarePlus } from 'lucide-react';
import type { NoteCategory } from '@/contracts/incidents';
import { exportReportFile } from '@/modules/communication/storageAdapter';
import { buildMarkdownIncidentReport } from '@/modules/incidents/incidentService';
import { useRescueStore } from '@/state/useRescueStore';

export function ReportsPage() {
  const { persisted, responders, activeIncident, addNote } = useRescueStore();
  const [category, setCategory] = useState<NoteCategory>('tactical');
  const [body, setBody] = useState('');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const incident = activeIncident ?? persisted.incidents[0] ?? null;

  const incidentNotes = useMemo(() => {
    if (!incident) return [];
    return persisted.notes.filter((n) => n.incidentId === incident.id);
  }, [persisted.notes, incident]);

  const markdownPreview = useMemo(() => {
    if (!incident) return 'Select or create an incident to generate a report.';
    return buildMarkdownIncidentReport({
      incident,
      responders,
      alerts: persisted.alerts,
      notes: persisted.notes,
      hazards: persisted.hazards,
    });
  }, [incident, responders, persisted.alerts, persisted.notes, persisted.hazards]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident || !body.trim()) return;
    addNote(incident.id, category, body);
    setBody('');
  };

  const handleExportMarkdown = async () => {
    if (!incident) return;
    const res = await exportReportFile(
      `${incident.code}-incident-report.md`,
      markdownPreview,
      [
        { name: 'Markdown Report', extensions: ['md'] },
        { name: 'Text File', extensions: ['txt'] },
      ],
    );
    if (res.saved) {
      setExportStatus(`Saved offline report to ${res.filePath}`);
    } else if (!res.canceled && res.error) {
      setExportStatus(`Export failed: ${res.error}`);
    }
  };

  const handleExportJson = async () => {
    if (!incident) return;
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        incident,
        responders,
        alerts: persisted.alerts.filter(
          (a) => a.incidentId === incident.id || a.incidentId === null,
        ),
        notes: incidentNotes,
        hazards: persisted.hazards,
      },
      null,
      2,
    );
    const res = await exportReportFile(`${incident.code}-incident-bundle.json`, payload, [
      { name: 'JSON Bundle', extensions: ['json'] },
    ]);
    if (res.saved) {
      setExportStatus(`Saved JSON report bundle to ${res.filePath}`);
    }
  };

  return (
    <div className="grid-2">
      {/* Left: Commander Notes */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <MessageSquarePlus size={16} color="#38bdf8" /> Commander Log & Notes
          </h3>
          {incident && <span className="pill pill-blue">{incident.code}</span>}
        </div>

        <form
          onSubmit={handleAddNote}
          style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}
        >
          <div className="form-grid">
            <div>
              <label className="field-label">Category</label>
              <select
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as NoteCategory)}
              >
                <option value="tactical">Tactical</option>
                <option value="medical">Medical</option>
                <option value="comms">Comms / LoRa</option>
                <option value="general">General</option>
              </select>
            </div>
            <div>
              <label className="field-label">Author</label>
              <input className="input" value={persisted.commanderName} readOnly />
            </div>
          </div>
          <textarea
            className="textarea"
            rows={3}
            placeholder="Record command decision, air-supply check, evacuation order..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={!incident}>
            Append Timestamped Note
          </button>
        </form>

        <div className="scroll-list" style={{ maxHeight: 420 }}>
          {incidentNotes.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>No notes recorded for this incident.</div>
          ) : (
            incidentNotes.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: 10,
                  borderRadius: 7,
                  background: 'var(--bg-panel)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span className="pill pill-slate">{n.category.toUpperCase()}</span>
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <div style={{ fontSize: 12.5 }}>{n.body}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                  Logged by {n.author}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Offline Report Builder */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <FileText size={16} color="#10b981" /> Offline Incident Report
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-sm btn-primary" onClick={handleExportMarkdown}>
              <Download size={13} /> Export .MD
            </button>
            <button className="btn btn-sm" onClick={handleExportJson}>
              <Download size={13} /> Export .JSON
            </button>
          </div>
        </div>

        {exportStatus && (
          <div
            style={{
              padding: 8,
              borderRadius: 6,
              background: 'rgba(16,185,129,0.14)',
              border: '1px solid rgba(16,185,129,0.4)',
              color: '#a7f3d0',
              fontSize: 12,
              marginBottom: 10,
            }}
          >
            {exportStatus}
          </div>
        )}

        <pre
          className="mono"
          style={{
            background: 'var(--bg-root)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 8,
            padding: 12,
            fontSize: 11.5,
            whiteSpace: 'pre-wrap',
            maxHeight: 520,
            overflowY: 'auto',
            margin: 0,
          }}
        >
          {markdownPreview}
        </pre>
      </div>
    </div>
  );
}
