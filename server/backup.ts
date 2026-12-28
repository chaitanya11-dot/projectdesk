import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { QuizDatabase } from './db.ts';
import type { SupabaseQuizDatabase } from './supabaseDb.ts';
import { getQuestionBanksDir } from './questionBank.ts';
import { log } from './logger.ts';

export type BackupDatabase = QuizDatabase | SupabaseQuizDatabase;

export function defaultBackupDir(db: BackupDatabase): string {
  const custom = process.env.BACKUP_DIR?.trim();
  if (custom) return path.resolve(process.cwd(), custom);
  return path.join(path.dirname(db.dbPath), 'backups');
}

function stamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/**
 * Writes a complete, restorable snapshot:
 *   <dir>/<timestamp>/agentix.sqlite        (consistent online copy of the database)
 *   <dir>/<timestamp>/question-banks/*.json (answer keys live here, NOT in the database)
 */
export function createBackup(db: BackupDatabase, dir: string): string {
  const target = path.join(dir, `backup-${stamp()}`);
  fs.mkdirSync(target, { recursive: true });

  if ('backupTo' in db && typeof (db as QuizDatabase).backupTo === 'function') {
    // SQLite path
    db.backupTo(path.join(target, 'agentix.sqlite'));
  } else {
    // Supabase/PostgreSQL path: requires a direct Postgres connection string (not the REST API URL).
    const dbUrl = (process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || '').trim();
    const dumpPath = path.join(target, 'agentix.sql');
    if (dbUrl && /^postgres(ql)?:\/\//i.test(dbUrl)) {
      try {
        execFileSync('pg_dump', [dbUrl, '-f', dumpPath], { stdio: 'pipe' });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        log.warn('pg_dump failed, writing backup metadata only', { error: errMsg });
        const meta = {
          backedUpAt: new Date().toISOString(),
          source: 'supabase',
          note: 'pg_dump failed; use Supabase platform backups or check DATABASE_URL.',
        };
        fs.writeFileSync(dumpPath, JSON.stringify(meta, null, 2), 'utf8');
      }
    } else {
      log.warn('DATABASE_URL / SUPABASE_DB_URL not set; writing Supabase backup metadata only');
      const meta = {
        backedUpAt: new Date().toISOString(),
        source: 'supabase',
        note: 'Set DATABASE_URL (postgresql://...) for pg_dump or rely on Supabase platform backups.',
      };
      fs.writeFileSync(dumpPath, JSON.stringify(meta, null, 2), 'utf8');
    }
  }

  const banksDir = getQuestionBanksDir();
  const banksTarget = path.join(target, 'question-banks');
  fs.mkdirSync(banksTarget, { recursive: true });
  for (const entry of fs.readdirSync(banksDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
      fs.copyFileSync(path.join(banksDir, entry.name), path.join(banksTarget, entry.name));
    }
  }
  return target;
}

/** Keep only the newest `keep` automatic backups (directories named backup-*). */
export function pruneBackups(dir: string, keep: number): number {
  if (!fs.existsSync(dir)) return 0;
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith('backup-'))
    .map((e) => e.name)
    .sort(); // ISO timestamps sort chronologically
  const excess = entries.slice(0, Math.max(0, entries.length - keep));
  for (const name of excess) {
    fs.rmSync(path.join(dir, name), { recursive: true, force: true });
  }
  return excess.length;
}

export function startBackupScheduler(
  db: BackupDatabase,
  opts: { dir: string; intervalHours: number; keep: number }
): () => void {
  const run = () => {
    try {
      const where = createBackup(db, opts.dir);
      const removed = pruneBackups(opts.dir, opts.keep);
      log.info('backup complete', { path: where, prunedOld: removed });
    } catch (err) {
      log.error('backup failed', err);
    }
  };
  const timer = setInterval(run, opts.intervalHours * 60 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
  // Also take one snapshot shortly after boot so a fresh deployment is protected immediately.
  const first = setTimeout(run, 15_000);
  if (typeof first.unref === 'function') first.unref();
  return () => {
    clearInterval(timer);
    clearTimeout(first);
  };
}
