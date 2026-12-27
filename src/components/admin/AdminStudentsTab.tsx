import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  LockOpen,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { api, downloadCsv } from '../../lib/api';
import type {
  AdminQuiz,
  ImportPreviewResponse,
  ParticipantCounts,
  StudentProfile,
} from '../../types';
import { ConfirmModal } from '../ConfirmModal';

interface AdminStudentsTabProps {
  students: StudentProfile[];
  quizzes: AdminQuiz[];
  counts: ParticipantCounts | null;
  onRefresh: () => Promise<void>;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

async function downloadProtectedFile(url: string, fallbackName: string): Promise<void> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'AgentixQuiz' },
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error('Unable to download template file.');
  }
  const blob = await response.blob();
  const objUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objUrl;
  link.setAttribute('download', fallbackName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objUrl);
}

export function AdminStudentsTab({
  students,
  quizzes,
  counts,
  onRefresh,
}: AdminStudentsTabProps) {
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [classroomFilter, setClassroomFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [panel, setPanel] = useState<'none' | 'add' | 'import'>('none');

  // Add Participant form
  const [specialId, setSpecialId] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [name, setName] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [branch, setBranch] = useState('');
  const [year, setYear] = useState('');
  const [classroom, setClassroom] = useState('');
  const [batchId, setBatchId] = useState('batch_1');
  const [pin, setPin] = useState('');

  // Edit Participant modal
  const [editTarget, setEditTarget] = useState<StudentProfile | null>(null);
  const [editSpecialId, setEditSpecialId] = useState('');
  const [editReceiptNumber, setEditReceiptNumber] = useState('');
  const [editName, setEditName] = useState('');
  const [editRegNo, setEditRegNo] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editClassroom, setEditClassroom] = useState('');
  const [editBatchId, setEditBatchId] = useState('batch_1');
  const [editPin, setEditPin] = useState('');
  const [editClearPin, setEditClearPin] = useState(false);

  // Authorize Reattempt modal
  const [retakeTarget, setRetakeTarget] = useState<StudentProfile | null>(null);
  const [retakeQuizId, setRetakeQuizId] = useState('');
  const [retakeReason, setRetakeReason] = useState('');

  // Import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFile, setImportFile] = useState<{ name: string; base64: string } | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreviewResponse | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [allowPartial, setAllowPartial] = useState(false);

  // Modals & status
  const [deleteTarget, setDeleteTarget] = useState<StudentProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const branches = useMemo(() => {
    const vals = new Set(students.map((s) => s.branch).filter(Boolean));
    return ['all', ...Array.from(vals).sort()];
  }, [students]);

  const years = useMemo(() => {
    const vals = new Set(students.map((s) => s.year).filter(Boolean));
    return ['all', ...Array.from(vals).sort()];
  }, [students]);

  const classrooms = useMemo(() => {
    const vals = new Set(
      students.map((s) => s.classroom || s.section).filter(Boolean)
    );
    return ['all', ...Array.from(vals).sort()];
  }, [students]);

  const batches = useMemo(() => {
    const vals = new Set<string>(
      students.map((s) => s.batchId).filter((v): v is string => Boolean(v))
    );
    return ['all', ...Array.from(vals).sort()];
  }, [students]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (branchFilter !== 'all' && s.branch !== branchFilter) return false;
      if (yearFilter !== 'all' && s.year !== yearFilter) return false;
      if (classroomFilter !== 'all' && (s.classroom || s.section) !== classroomFilter) return false;
      if (batchFilter !== 'all' && s.batchId !== batchFilter) return false;
      if (statusFilter === 'active' && !s.active) return false;
      if (statusFilter === 'disabled' && s.active) return false;
      if (q) {
        const hay =
          `${s.specialId} ${s.receiptNumber || ''} ${s.name} ${s.registrationNumber} ${s.branch} ${s.year} ${s.classroom} ${s.section}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, search, branchFilter, yearFilter, classroomFilter, statusFilter]);

  const dbTotal = counts?.total ?? students.length;
  const dbActive = counts?.active ?? students.filter((s) => s.active).length;
  const dbDisabled = counts?.disabled ?? students.filter((s) => !s.active).length;
  const dbPin = counts?.pinProtected ?? students.filter((s) => s.hasPin).length;

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await api.createStudent({
        specialId: specialId.trim().toUpperCase(),
        receiptNumber: receiptNumber.trim().toUpperCase() || undefined,
        name: name.trim(),
        registrationNumber: registrationNumber.trim(),
        branch: branch.trim(),
        year: year.trim(),
        classroom: classroom.trim(),
        batchId: batchId || 'batch_1',
        pin: pin.trim() || undefined,
      });
      setSpecialId('');
      setReceiptNumber('');
      setName('');
      setRegistrationNumber('');
      setBranch('');
      setYear('');
      setClassroom('');
      setBatchId('batch_1');
      setPin('');
      setPanel('none');
      setNotice('Participant saved to database.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add participant.');
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (s: StudentProfile) => {
    setError(null);
    setEditTarget(s);
    setEditSpecialId(s.specialId);
    setEditReceiptNumber(s.receiptNumber || '');
    setEditName(s.name);
    setEditRegNo(s.registrationNumber || '');
    setEditBranch(s.branch || '');
    setEditYear(s.year || '');
    setEditClassroom(s.classroom || s.section || '');
    setEditBatchId(s.batchId || 'batch_1');
    setEditPin('');
    setEditClearPin(false);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await api.updateStudent(editTarget.id, {
        specialId: editSpecialId.trim().toUpperCase(),
        receiptNumber: editReceiptNumber.trim().toUpperCase(),
        name: editName.trim(),
        registrationNumber: editRegNo.trim(),
        branch: editBranch.trim(),
        year: editYear.trim(),
        classroom: editClassroom.trim(),
        batchId: editBatchId || 'batch_1',
        clearPin: editClearPin,
        pin: !editClearPin && editPin.trim() ? editPin.trim() : undefined,
      });
      setEditTarget(null);
      setNotice('Participant record updated.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update participant.');
    } finally {
      setBusy(false);
    }
  };

  const openRetakeModal = (s: StudentProfile) => {
    setError(null);
    setNotice(null);
    setRetakeTarget(s);
    setRetakeQuizId(quizzes[0]?.id || '');
    setRetakeReason('');
  };

  const handleAuthorizeRetake = async (e: FormEvent) => {
    e.preventDefault();
    if (!retakeTarget || !retakeQuizId) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await api.authorizeStudentRetake(
        retakeTarget.id,
        retakeQuizId,
        retakeReason.trim() || undefined
      );
      const quizTitle = quizzes.find((q) => q.id === retakeQuizId)?.title || 'selected round';
      setNotice(
        `One-time reattempt authorized for ${retakeTarget.specialId} on "${quizTitle}" and recorded in the Audit Log.`
      );
      setRetakeTarget(null);
      setRetakeReason('');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not authorize reattempt.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    setImportPreview(null);
    setBusy(true);
    try {
      const base64 = await fileToBase64(file);
      const preview = await api.previewParticipantImport(file.name, base64);
      setImportFile({ name: file.name, base64 });
      setImportPreview(preview);
    } catch (err) {
      setImportFile(null);
      setError(err instanceof Error ? err.message : 'Failed to validate uploaded file.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCommitImport = async () => {
    if (!importFile) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.commitParticipantImport({
        filename: importFile.name,
        contentBase64: importFile.base64,
        skipDuplicates,
        allowPartial,
      });
      setNotice(
        `Imported ${res.importedCount} registered participant(s)` +
          (res.skippedDuplicates > 0 ? `, skipped ${res.skippedDuplicates} duplicate(s)` : '') +
          (res.skippedInvalid > 0 ? `, skipped ${res.skippedInvalid} invalid row(s)` : '') +
          '.'
      );
      setImportFile(null);
      setImportPreview(null);
      setPanel('none');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = async (format: 'xlsx' | 'csv') => {
    setError(null);
    try {
      await downloadProtectedFile(
        `/api/admin/students/template.${format}`,
        `agentix-2k26-participant-template.${format}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download template.');
    }
  };

  const handleToggleActive = async (student: StudentProfile) => {
    setError(null);
    setNotice(null);
    try {
      await api.updateStudent(student.id, { active: !student.active });
      setNotice(
        student.active
          ? `${student.specialId} disabled and signed out.`
          : `${student.specialId} re-enabled for examination login.`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update participant status.');
    }
  };

  const handleReleaseSession = async (student: StudentProfile) => {
    setError(null);
    setNotice(null);
    try {
      await api.releaseStudentSession(student.id);
      setNotice(`Active session lock released for ${student.specialId}. They can now reconnect.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not release session lock.');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteStudent(deleteTarget.id);
      setNotice(`Removed participant ${deleteTarget.specialId}.`);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove participant.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      'agentix-2k26-registered-participants.csv',
      [
        'Participant ID',
        'Receipt Number',
        'Participant Name',
        'Registration Number',
        'Branch',
        'Year',
        'Classroom',
        'Batch',
        'Status',
        'PIN Protected',
        'Submissions',
        'Avg Accuracy',
        'Violations',
      ],
      filtered.map((s) => [
        s.specialId,
        s.receiptNumber || '',
        s.name,
        s.registrationNumber || '',
        s.branch || '',
        s.year || '',
        s.classroom || s.section || '',
        s.batchId || 'batch_1',
        s.active ? 'Active' : 'Disabled',
        s.hasPin ? 'Yes' : 'No',
        s.stats?.submittedCount ?? 0,
        s.stats?.averageAccuracy !== null && s.stats?.averageAccuracy !== undefined
          ? `${s.stats.averageAccuracy}%`
          : '—',
        s.stats?.totalViolations ?? 0,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-ink">Registered Participants</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Database-driven participant directory. Only registered IDs listed here can sign in for examinations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadTemplate('xlsx')}
            className="flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-cyan/60 hover:text-cyan transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Template .xlsx</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadTemplate('csv')}
            className="flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-cyan/60 hover:text-cyan transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Template .csv</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface-elevated px-3 py-2 text-xs font-semibold text-ink hover:border-cyan/60 hover:text-cyan transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPanel(panel === 'import' ? 'none' : 'import');
              setError(null);
            }}
            className="flex items-center gap-1.5 rounded-lg border border-cyan/50 bg-cyan/10 px-3.5 py-2 text-xs font-semibold text-cyan hover:bg-cyan/20 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Excel / CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPanel(panel === 'add' ? 'none' : 'add');
              setError(null);
            }}
            className="btn-electric flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Add Participant</span>
          </button>
        </div>
      </div>

      {/* Database-Driven Counts */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl card-dark p-4">
          <p className="text-xs font-medium text-ink-muted">Total in Database</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink tabular-nums">{dbTotal}</p>
        </div>
        <div className="rounded-xl card-dark p-4">
          <p className="text-xs font-medium text-ink-muted">Active Participants</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-nominal tabular-nums">{dbActive}</p>
        </div>
        <div className="rounded-xl card-dark p-4">
          <p className="text-xs font-medium text-ink-muted">Disabled IDs</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-ink-secondary tabular-nums">{dbDisabled}</p>
        </div>
        <div className="rounded-xl card-dark p-4">
          <p className="text-xs font-medium text-ink-muted">PIN Protected</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-purple tabular-nums">{dbPin}</p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-500/40 bg-critical-soft px-4 py-3 text-sm text-critical">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-lg border border-emerald-500/40 bg-nominal-soft px-4 py-3 text-sm text-nominal">
          {notice}
        </div>
      )}

      {/* Excel / CSV Import Panel */}
      {panel === 'import' && (
        <div className="rounded-2xl card-dark p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-ink">
                Import Registered Participants (Excel / CSV)
              </h3>
              <p className="mt-1 text-xs text-ink-secondary">
                Upload your official <span className="font-mono text-cyan">.xlsx</span> or{' '}
                <span className="font-mono text-cyan">.csv</span> roster with columns: Participant ID, Receipt Number, Participant Name, Registration Number, Branch, Year, Classroom, and optional Access PIN. All rows are validated for duplicates before saving.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPanel('none');
                setImportFile(null);
                setImportPreview(null);
              }}
              className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
              id="participant-file-upload"
            />
            <label
              htmlFor="participant-file-upload"
              className="cursor-pointer btn-electric flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold"
            >
              <Upload className="h-4 w-4" />
              <span>{busy ? 'Validating File...' : 'Choose Excel (.xlsx) or CSV File'}</span>
            </label>
            <span className="text-xs text-ink-muted">
              {importFile ? `Selected: ${importFile.name}` : 'Max 5 MB · Up to 5,000 participants per upload'}
            </span>
          </div>

          {importPreview && (
            <div className="space-y-4 border-t border-border-hairline pt-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg border border-border-hairline bg-[#070C18] p-3">
                  <p className="text-ink-muted">Total Rows</p>
                  <p className="mt-1 font-mono text-lg font-bold text-ink tabular-nums">
                    {importPreview.totalRows}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-nominal-soft p-3">
                  <p className="text-nominal/80">Ready to Import</p>
                  <p className="mt-1 font-mono text-lg font-bold text-nominal tabular-nums">
                    {importPreview.validCount}
                  </p>
                </div>
                <div className="rounded-lg border border-amber-400/30 bg-warning-soft p-3">
                  <p className="text-warning/80">Duplicate in DB</p>
                  <p className="mt-1 font-mono text-lg font-bold text-warning tabular-nums">
                    {importPreview.duplicateInDbCount}
                  </p>
                </div>
                <div className="rounded-lg border border-red-500/30 bg-critical-soft p-3">
                  <p className="text-critical/80">Invalid / File Dupes</p>
                  <p className="mt-1 font-mono text-lg font-bold text-critical tabular-nums">
                    {importPreview.invalidCount}
                  </p>
                </div>
              </div>

              {importPreview.invalidRows.length > 0 && (
                <div className="rounded-xl border border-red-500/35 bg-critical-soft/60 p-4 space-y-2 max-h-48 overflow-y-auto">
                  <p className="text-xs font-bold text-critical">Validation Errors</p>
                  {importPreview.invalidRows.map((row) => (
                    <p key={`inv-${row.rowNumber}`} className="text-xs text-ink-secondary">
                      <span className="font-mono text-critical">Row {row.rowNumber}</span>
                      {row.specialId ? ` (${row.specialId})` : ''}: {row.errors.join(' ')}
                    </p>
                  ))}
                </div>
              )}

              {importPreview.duplicateInDb.length > 0 && (
                <div className="rounded-xl border border-amber-400/35 bg-warning-soft/60 p-4 space-y-1.5 max-h-36 overflow-y-auto">
                  <p className="text-xs font-bold text-warning">Already Exists in Database</p>
                  <p className="text-xs text-ink-secondary font-mono">
                    {importPreview.duplicateInDb.map((d) => `Row ${d.rowNumber}: ${d.specialId}`).join(' · ')}
                  </p>
                </div>
              )}

              {importPreview.validPreview.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-border-hairline max-h-56 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#070C18] border-b border-border-hairline text-ink-secondary">
                      <tr>
                        <th className="py-2 pl-3 pr-2">Row</th>
                        <th className="py-2 px-2">Participant ID</th>
                        <th className="py-2 px-2">Receipt No.</th>
                        <th className="py-2 px-2">Name</th>
                        <th className="py-2 px-2">Reg No</th>
                        <th className="py-2 px-2">Branch</th>
                        <th className="py-2 px-2">Year</th>
                        <th className="py-2 px-2">Classroom</th>
                        <th className="py-2 pl-2 pr-3">PIN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-hairline">
                      {importPreview.validPreview.map((r) => (
                        <tr key={`val-${r.rowNumber}`}>
                          <td className="py-2 pl-3 pr-2 font-mono text-ink-muted">{r.rowNumber}</td>
                          <td className="py-2 px-2 font-mono font-bold text-cyan">{r.specialId}</td>
                          <td className="py-2 px-2 font-mono text-ink">{r.receiptNumber || '—'}</td>
                          <td className="py-2 px-2 text-ink">{r.name}</td>
                          <td className="py-2 px-2 font-mono text-ink-secondary">{r.registrationNumber || '—'}</td>
                          <td className="py-2 px-2 text-ink-secondary">{r.branch || '—'}</td>
                          <td className="py-2 px-2 text-ink-secondary">{r.year || '—'}</td>
                          <td className="py-2 px-2 text-ink-secondary">{r.classroom || '—'}</td>
                          <td className="py-2 pl-2 pr-3 text-purple">{r.hasPin ? 'Set' : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-5 text-xs text-ink-secondary">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="rounded border-border-strong"
                    />
                    <span>Skip duplicate IDs already in DB</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowPartial}
                      onChange={(e) => setAllowPartial(e.target.checked)}
                      className="rounded border-border-strong"
                    />
                    <span>Skip invalid rows and import valid rows</span>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={busy || importPreview.validCount === 0}
                  onClick={() => void handleCommitImport()}
                  className="btn-electric flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Import {importPreview.validCount} Valid Participant(s)</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Add Participant Form */}
      {panel === 'add' && (
        <form onSubmit={handleAddSubmit} className="rounded-2xl card-dark p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-ink">Add Registered Participant</h3>
            <button
              type="button"
              onClick={() => setPanel('none')}
              className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Participant ID *</label>
              <input
                type="text"
                required
                value={specialId}
                onChange={(e) => setSpecialId(e.target.value.toUpperCase())}
                placeholder="Assigned unique ID"
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 font-mono text-sm uppercase text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Receipt Number</label>
              <input
                type="text"
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value.toUpperCase())}
                placeholder="Payment / Receipt No."
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 font-mono text-sm uppercase text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Participant Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full official name"
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Registration Number</label>
              <input
                type="text"
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                placeholder="Roll / Reg No."
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 font-mono text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Branch</label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="Department / Branch"
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Year</label>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="Academic year"
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Classroom</label>
              <input
                type="text"
                value={classroom}
                onChange={(e) => setClassroom(e.target.value)}
                placeholder="Room / Lab / Section"
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Batch</label>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan"
              >
                <option value="batch_1">Batch 1</option>
                <option value="batch_2">Batch 2</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-secondary">Optional Access PIN</label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="4–24 chars (optional)"
                className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="btn-electric flex items-center justify-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              <span>Save Participant</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, receipt no, name, reg no, branch, classroom..."
            className="w-full rounded-lg border border-border-strong bg-[#070C18] pl-9 pr-4 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 1 && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by branch"
              className="rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-xs font-medium text-ink focus:border-cyan"
            >
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b === 'all' ? 'All Branches' : b}
                </option>
              ))}
            </select>
          )}
          {years.length > 1 && (
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label="Filter by year"
              className="rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-xs font-medium text-ink focus:border-cyan"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y === 'all' ? 'All Years' : y}
                </option>
              ))}
            </select>
          )}
          {classrooms.length > 1 && (
            <select
              value={classroomFilter}
              onChange={(e) => setClassroomFilter(e.target.value)}
              aria-label="Filter by classroom"
              className="rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-xs font-medium text-ink focus:border-cyan"
            >
              {classrooms.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All Classrooms' : c}
                </option>
              ))}
            </select>
          )}
          {batches.length > 1 && (
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              aria-label="Filter by batch"
              className="rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-xs font-medium text-ink focus:border-cyan"
            >
              {batches.map((b) => {
                const label = b === 'all' ? 'All Batches' : b.replace('_', ' ').toUpperCase();
                return <option key={b} value={b}>{label}</option>;
              })}
            </select>
          )}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')}
            aria-label="Filter by status"
            className="rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-xs font-medium text-ink focus:border-cyan"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>
      </div>

      {/* Roster Table */}
      <div className="rounded-2xl card-dark overflow-hidden shadow-xl shadow-black/40">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border-hairline bg-[#070C18] text-xs font-semibold text-ink-secondary">
                <th className="py-3.5 pl-5 pr-3">Participant ID</th>
                <th className="py-3.5 px-3">Receipt No.</th>
                <th className="py-3.5 px-3">Name</th>
                <th className="py-3.5 px-3">Reg. No.</th>
                <th className="py-3.5 px-3">Branch / Year</th>
                <th className="py-3.5 px-3">Classroom</th>
                <th className="py-3.5 px-3">Batch</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3 text-right">Attempts</th>
                <th className="py-3.5 pl-3 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline text-sm">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-surface-elevated/55 transition-colors">
                  <td className="py-3 pl-5 pr-3 font-mono text-xs font-bold text-cyan whitespace-nowrap">
                    {s.specialId}
                    {s.hasPin && <span className="ml-2 font-sans text-[11px] font-normal text-purple">(PIN)</span>}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs whitespace-nowrap">
                    {s.receiptNumber ? (
                      <span className="text-ink">{s.receiptNumber}</span>
                    ) : (
                      <span className="text-warning">Missing</span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-medium text-ink">
                    <span>{s.name}</span>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-ink-secondary">
                    {s.registrationNumber || '—'}
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-secondary">
                    {[s.branch, s.year].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-muted">
                    {s.classroom || s.section || '—'}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-ink-secondary whitespace-nowrap">
                    {s.batchId || 'batch_1'}
                  </td>
                  <td className="py-3 px-3 text-xs font-semibold whitespace-nowrap">
                    {!s.active ? (
                      <span className="text-ink-muted">Disabled</span>
                    ) : s.stats?.activeAttemptLocked ? (
                      <span className="text-warning">In Exam (Locked)</span>
                    ) : s.stats?.hasActiveAttempt ? (
                      <span className="text-cyan">In Exam</span>
                    ) : (
                      <span className="text-nominal">Active</span>
                    )}
                    {(s.stats?.authorizedRetakeQuizIds?.length ?? 0) > 0 && (
                      <span className="ml-1.5 block text-[10px] font-normal text-purple">
                        Reattempt permitted
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs text-ink-secondary tabular-nums">
                    {s.stats?.submittedCount ?? 0}
                    {(s.stats?.totalViolations ?? 0) > 0 && (
                      <span className="ml-1.5 text-critical">({s.stats?.totalViolations}v)</span>
                    )}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {s.stats?.hasActiveAttempt && (
                        <button
                          type="button"
                          onClick={() => void handleReleaseSession(s)}
                          title="Release active session lock so participant can reconnect"
                          className="rounded-lg border border-amber-400/40 bg-warning-soft p-1.5 text-warning hover:bg-amber-500/25 transition-colors"
                        >
                          <LockOpen className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {quizzes.length > 0 && !s.stats?.hasActiveAttempt && (s.stats?.submittedCount ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() => openRetakeModal(s)}
                          title={`Authorize reattempt for ${s.specialId}`}
                          className="rounded-lg border border-purple/40 bg-purple/10 p-1.5 text-purple hover:bg-purple/20 transition-colors"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        title={`Edit ${s.specialId}`}
                        className="rounded-lg border border-border-strong bg-surface-elevated p-1.5 text-ink-secondary hover:border-cyan/60 hover:text-cyan transition-colors"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(s)}
                        className="rounded-lg border border-border-strong bg-surface-elevated px-2.5 py-1 text-xs font-semibold text-ink-secondary hover:border-cyan/60 hover:text-cyan transition-colors whitespace-nowrap shrink-0"
                      >
                        {s.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        aria-label={`Delete ${s.specialId}`}
                        className="rounded-lg border border-border-strong bg-surface-elevated p-1.5 text-ink-muted hover:border-red-400/60 hover:bg-critical-soft hover:text-critical transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-sm text-ink-muted">
                    {students.length === 0
                      ? 'No participants registered yet. Import the official Excel/CSV roster or add participants manually.'
                      : 'No participants match your current search or filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Participant Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleEditSubmit}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-2xl shadow-black/70"
          >
            <div className="accent-rule" />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-ink">Edit Participant</h3>
                  <p className="text-xs font-mono text-cyan">{editTarget.specialId}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">Participant ID *</label>
                  <input
                    type="text"
                    required
                    value={editSpecialId}
                    onChange={(e) => setEditSpecialId(e.target.value.toUpperCase())}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 font-mono text-sm uppercase text-ink focus:border-cyan"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">Receipt Number</label>
                  <input
                    type="text"
                    value={editReceiptNumber}
                    onChange={(e) => setEditReceiptNumber(e.target.value.toUpperCase())}
                    placeholder="Payment / Receipt No."
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 font-mono text-sm uppercase text-ink placeholder:text-ink-muted/60 focus:border-cyan"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-ink-secondary">Participant Name *</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">Registration Number</label>
                  <input
                    type="text"
                    value={editRegNo}
                    onChange={(e) => setEditRegNo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 font-mono text-sm text-ink focus:border-cyan"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">Branch</label>
                  <input
                    type="text"
                    value={editBranch}
                    onChange={(e) => setEditBranch(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">Year</label>
                  <input
                    type="text"
                    value={editYear}
                    onChange={(e) => setEditYear(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">Classroom</label>
                  <input
                    type="text"
                    value={editClassroom}
                    onChange={(e) => setEditClassroom(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary">Batch</label>
                  <select
                    value={editBatchId}
                    onChange={(e) => setEditBatchId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan"
                  >
                    <option value="batch_1">Batch 1</option>
                    <option value="batch_2">Batch 2</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-border-hairline pt-3 space-y-2">
                <label className="block text-xs font-semibold text-ink-secondary">
                  {editTarget.hasPin ? 'Replace Access PIN (leave blank to keep current)' : 'Set Optional Access PIN'}
                </label>
                <input
                  type="password"
                  disabled={editClearPin}
                  value={editPin}
                  onChange={(e) => setEditPin(e.target.value)}
                  placeholder="4–24 characters"
                  className="w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan disabled:opacity-50"
                />
                {editTarget.hasPin && (
                  <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editClearPin}
                      onChange={(e) => setEditClearPin(e.target.checked)}
                    />
                    <span>Remove existing Access PIN</span>
                  </label>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-lg border border-border-strong bg-surface-elevated px-4 py-2 text-xs font-semibold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-electric rounded-lg px-5 py-2 text-xs font-semibold"
                >
                  {busy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Authorize Reattempt Modal */}
      {retakeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAuthorizeRetake}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-border-strong bg-surface shadow-2xl shadow-black/70"
          >
            <div className="accent-rule" />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-ink">Authorize Reattempt</h3>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    {retakeTarget.name} (<span className="font-mono text-cyan">{retakeTarget.specialId}</span>)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRetakeTarget(null)}
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="rounded-lg border border-amber-400/35 bg-warning-soft px-3.5 py-2.5 text-xs text-ink-secondary leading-relaxed">
                This grants a one-time reattempt exception. The previous attempt remains preserved in the database and this authorization is permanently recorded in the Audit Log.
              </p>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Examination Round *
                </label>
                <select
                  required
                  value={retakeQuizId}
                  onChange={(e) => setRetakeQuizId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink focus:border-cyan"
                >
                  {quizzes.map((qz) => (
                    <option key={qz.id} value={qz.id}>
                      {qz.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Reason for Reattempt *
                </label>
                <textarea
                  rows={3}
                  required
                  value={retakeReason}
                  onChange={(e) => setRetakeReason(e.target.value)}
                  placeholder="Document why a reattempt is being approved (e.g. verified lab power failure)."
                  className="mt-1.5 w-full rounded-lg border border-border-strong bg-[#070C18] px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-cyan"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRetakeTarget(null)}
                  className="rounded-lg border border-border-strong bg-surface-elevated px-4 py-2 text-xs font-semibold text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !retakeQuizId}
                  className="btn-electric rounded-lg px-5 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {busy ? 'Authorizing...' : 'Approve Reattempt'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove registered participant?"
        description={`Removing ${deleteTarget?.specialId || ''} (${deleteTarget?.name || ''}) will sign them out and remove their examination records. The participant (with their attempts) can be restored from Trash until the retention period ends.`}
        confirmLabel="Remove Participant"
        destructive
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirm()}
      />
    </div>
  );
}
