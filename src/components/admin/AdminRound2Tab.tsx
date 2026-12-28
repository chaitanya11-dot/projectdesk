import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Trophy,
  Users,
  RefreshCw,
  Check,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { api, formatDateTime } from '../../lib/api';
import type { Round1QualificationResult, Round2QualificationEntry } from '../../types';

interface AdminRound2TabProps {
  onClose: () => void;
}

const TOP_N = 50;

export function AdminRound2Tab({ onClose }: AdminRound2TabProps) {
  const [round1Results, setRound1Results] = useState<Round1QualificationResult[]>([]);
  const [round2Qualified, setRound2Qualified] = useState<Round2QualificationEntry[]>([]);
  const [round1Summary, setRound1Summary] = useState<{
    roundId: string;
    roundName: string;
    totalParticipants: number;
    totalQualified: number;
    qualificationThreshold: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [round1Res, round2Res] = await Promise.all([
        api.getRound1Qualification(),
        api.getRound2Qualification(),
      ]);
      setRound1Results(round1Res.results);
      setRound2Qualified(round2Res);
      setRound1Summary({
        roundId: round1Res.roundId,
        roundName: round1Res.roundName,
        totalParticipants: round1Res.totalParticipants,
        totalQualified: round1Res.totalQualified,
        qualificationThreshold: round1Res.qualificationThreshold,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Round 2 data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const qualifiedStudentIds = new Set(round2Qualified.map((q) => q.studentId));

  const top50 = round1Results
    .filter((r) => !qualifiedStudentIds.has(r.studentId))
    .slice(0, TOP_N);

  const handleAutoSelectTop50 = async () => {
    if (round1Results.length === 0) {
      setError('No Round 1 results available.');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const results = top50.map((r, idx) => ({
        studentId: r.studentId,
        round1Rank: r.rank,
        round1Score: r.score,
      }));
      await api.finalizeRound2Qualification({
        roundId: round1Summary!.roundId,
        qualifiedBy: 'admin',
        results,
      });
      setSuccess(`Top ${TOP_N} students selected for Round 2.`);
      void fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to select top 50 students.');
    } finally {
      setSaving(false);
    }
  };

  const handleQualifyStudent = async (studentId: string, rank: number, score: number) => {
    if (qualifiedStudentIds.has(studentId)) return;
    setSaving(true);
    try {
      await api.setRound2Qualification({
        studentId,
        round1Rank: rank,
        round1Score: score,
        qualifiedBy: 'admin',
      });
      setSuccess('Student qualified for Round 2.');
      void fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to qualify student.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin text-cyan mb-2" />
        <p className="text-sm text-ink-secondary">Loading Round 2 data...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-lg border border-red-500/40 bg-critical-soft text-critical text-sm">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-semibold tracking-[0.2em] text-cyan">
            AGENTIX 2K26 · ROUND 2 QUALIFICATION
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-ink">
            Round 2 — Top {TOP_N} Selection
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Automatically select the top {TOP_N} students from Round 1 scores for Round 2 advancement.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchData()}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg border border-border-strong bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink hover:border-cyan/60 hover:text-cyan transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${saving ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border-strong bg-surface-elevated px-3.5 py-2 text-xs font-semibold text-ink hover:border-red-400/60 hover:text-critical transition-colors whitespace-nowrap shrink-0"
          >
            Back to Overview
          </button>
        </div>
      </div>

      {success && (
        <div className="rounded-lg border border-amber-400/40 bg-warning-soft px-4 py-3 text-sm text-warning">
          <Check className="mr-2 h-4 w-4" /> {success}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl card-dark p-5">
          <p className="text-xs font-medium text-ink-muted">Round 1 Participants</p>
          <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
            {round1Summary?.totalParticipants ?? 0}
          </p>
        </div>
        <div className="rounded-xl card-dark p-5">
          <p className="text-xs font-medium text-ink-muted">Round 2 Qualified</p>
          <p className="mt-2 font-mono text-2xl font-bold text-cyan tabular-nums">
            {round1Summary?.totalQualified ?? 0}
          </p>
        </div>
        <div className="rounded-xl card-dark p-5">
          <p className="text-xs font-medium text-ink-muted">Remaining Slots</p>
          <p className="mt-2 font-mono text-2xl font-bold text-purple tabular-nums">
            {Math.max(0, TOP_N - (round1Summary?.totalQualified ?? 0))}
          </p>
        </div>
        <div className="rounded-xl card-dark p-5">
          <p className="text-xs font-medium text-ink-muted">Qualification Threshold</p>
          <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
            {round1Summary?.qualificationThreshold ?? 0}
          </p>
        </div>
      </div>

      <section className="rounded-2xl card-dark overflow-hidden">
        <div className="flex items-center justify-between border-b border-border-hairline px-5 py-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-purple" />
            <h2 className="font-display text-sm font-bold text-ink">
              Round 1 Leaderboard — Top {TOP_N} Candidates
            </h2>
          </div>
          <p className="text-xs text-ink-muted">
            {round1Results.length} students with submitted attempts
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border-hairline">
                <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">Rank</th>
                <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">Student</th>
                <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">ID</th>
                <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">Score</th>
                <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">Accuracy</th>
                <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider text-right">Status</th>
                <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {top50.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-ink-muted">
                    No candidates available for Round 2 selection.
                  </td>
                </tr>
              ) : (
                top50.map((student, idx) => {
                  const isQualified = qualifiedStudentIds.has(student.studentId);
                  const rank = student.rank ?? idx + 1;
                  return (
                    <tr
                      key={student.studentId}
                      className={`border-b border-border-hairline ${isQualified ? 'bg-amber-500/10' : ''}`}
                    >
                      <td className="px-5 py-3.5 text-sm font-mono text-ink tabular-nums">
                        #{rank}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-medium text-ink">
                        {student.studentName}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono text-ink-muted">
                        {student.studentSpecialId}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono text-ink tabular-nums">
                        {student.score}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono text-ink-muted tabular-nums">
                        {student.accuracy}%
                      </td>
                      <td className="px-5 py-3.5 text-sm text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                            isQualified
                              ? 'bg-nominal/10 text-nominal border border-nominal/30'
                              : 'bg-surface-elevated text-ink-muted border border-border-hairline'
                          }`}
                        >
                          {isQualified ? 'Qualified' : 'Pending'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-right">
                        {isQualified ? (
                          <span className="text-xs text-nominal font-medium">
                            <Check className="mr-1 h-3.5 w-3.5" /> Done
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleQualifyStudent(student.studentId, rank, student.score)
                            }
                            disabled={saving}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan/40 bg-blue-600/10 px-2.5 py-1 text-xs font-semibold text-cyan hover:bg-blue-600/20 transition-colors disabled:opacity-50 disabled:pointer-events-none shrink-0"
                          >
                            <ArrowRight className="h-3.5 w-3.5" /> Select
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {top50.length > 0 && round1Summary?.totalQualified! < TOP_N && (
          <div className="border-t border-border-hairline bg-surface-elevated/50 p-4">
            <button
              type="button"
              onClick={handleAutoSelectTop50}
              disabled={saving || round1Summary!.totalQualified >= TOP_N}
              className={`w-full flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none ${
                saving || round1Summary!.totalQualified >= TOP_N
                  ? 'bg-surface-elevated text-ink-muted border border-border-hairline'
                  : 'bg-cyan bg-gradient-to-r from-cyan-500 to-blue-500 text-ink border-transparent hover:from-cyan-600 hover:to-blue-600'
              }`}
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Selecting Top {TOP_N}...</span>
                </>
              ) : round1Summary!.totalQualified >= TOP_N ? (
                <span>Top {TOP_N} already selected</span>
              ) : (
                <>
                  <ShieldAlert className="h-4 w-4" />
                  <span>Auto-Select Top {TOP_N} for Round 2</span>
                </>
              )}
            </button>
            {round1Summary!.totalQualified >= TOP_N && (
              <p className="mt-2 text-xs text-nominal">
                All {TOP_N} slots filled. Use Finalize below to lock the selection.
              </p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl card-dark overflow-hidden">
        <div className="flex items-center justify-between border-b border-border-hairline px-5 py-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan" />
            <h2 className="font-display text-sm font-bold text-ink">
              Round 2 Qualified Finalists ({round2Qualified.length})
            </h2>
          </div>
        </div>

        {round2Qualified.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">
            No students qualified for Round 2 yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border-hairline">
                  <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">#</th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">Student</th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">ID</th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">Round 1 Rank</th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider">Round 1 Score</th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-muted uppercase tracking-wider text-right">Qualified At</th>
                </tr>
              </thead>
              <tbody>
                {round2Qualified.map((q, idx) => (
                  <tr
                    key={q.studentId}
                    className="border-b border-border-hairline"
                  >
                    <td className="px-5 py-3.5 text-sm font-mono text-ink tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-medium text-ink">
                      {q.student?.name ?? 'Unknown'}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono text-ink-muted">
                      {q.student?.specialId ?? ''}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono text-ink tabular-nums">
                      #{q.round1Rank}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono text-ink tabular-nums">
                      {q.round1Score}
                    </td>
                    <td className="px-5 py-3.5 text-sm font-mono text-ink-muted tabular-nums text-right">
                      {formatDateTime(q.qualifiedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {round2Qualified.length > 0 && round1Summary?.roundId && (
          <div className="border-t border-border-hairline bg-surface-elevated/50 p-4">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `This will finalize Round 2 qualification with ${round2Qualified.length} students. This action cannot be undone. Continue?`
                  )
                ) {
                  api
                    .finalizeRound2Qualification({
                      roundId: round1Summary.roundId,
                      qualifiedBy: 'admin',
                      results: round2Qualified.map((q) => ({
                        studentId: q.studentId,
                        round1Rank: q.round1Rank,
                        round1Score: q.round1Score,
                      })),
                    })
                    .then(() => {
                      setSuccess('Round 2 qualification finalized.');
                      void fetchData();
                    })
                    .catch((err) => {
                      setError(err instanceof Error ? err.message : 'Failed to finalize.');
                    });
                }
              }}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber hover:bg-amber-500/20 transition-colors shrink-0"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Finalize Round 2 Qualification</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}