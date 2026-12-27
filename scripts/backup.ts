/**
 * Manual backup:  npm run backup
 * Safe to run while the server is serving traffic (uses SQLite VACUUM INTO).
 */
import { QuizDatabase } from '../server/db.ts';
import { createBackup, defaultBackupDir, pruneBackups } from '../server/backup.ts';
import { config } from '../server/config.ts';

const db = new QuizDatabase();
try {
  const dir = defaultBackupDir(db);
  const where = createBackup(db, dir);
  const removed = pruneBackups(dir, config.backup.keep);
  console.log(`Backup written to ${where}`);
  if (removed > 0) console.log(`Pruned ${removed} old backup(s).`);
} finally {
  db.close();
}
