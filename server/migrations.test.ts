import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(import.meta.dirname, '..', 'migrations');
const sql = (suffix: string) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(suffix))
    .map((f) => [f, readFileSync(join(dir, f), 'utf8')] as const);

describe('migrações idempotentes', () => {
  it.each(sql('.up.sql'))('%s só cria com if not exists', (_, text) => {
    expect(text).not.toMatch(/create\s+(unique\s+)?(table|index)\s+(?!if not exists)/i);
  });

  it.each(sql('.down.sql'))('%s só remove com if exists', (_, text) => {
    expect(text).not.toMatch(/drop\s+(table|index)\s+(?!if exists)/i);
  });
});
