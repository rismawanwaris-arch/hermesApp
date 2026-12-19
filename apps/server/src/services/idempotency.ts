import type Database from 'better-sqlite3';

export class IdempotencyStore {
  constructor(private readonly db: Database.Database) {}

  run<T>(key: string | undefined, fn: () => T): { replayed: boolean; value: T } {
    if (!key || !key.trim()) {
      const tx = this.db.transaction(() => fn());
      return { replayed: false, value: tx() };
    }

    const tx = this.db.transaction(() => {
      const existing = this.db
        .prepare('SELECT response_json FROM applied_mutations WHERE idempotency_key = ?')
        .get(key) as { response_json: string } | undefined;

      if (existing) {
        return { replayed: true, value: JSON.parse(existing.response_json) as T };
      }

      const value = fn();
      this.db
        .prepare('INSERT INTO applied_mutations (idempotency_key, response_json, created_at) VALUES (?, ?, ?)')
        .run(key, JSON.stringify(value), new Date().toISOString());

      return { replayed: false, value };
    });

    return tx();
  }
}
