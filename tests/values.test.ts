import { beforeAll, describe, expect, it } from 'vitest';
import type { SqlExecutor } from '../src/engine/executor';
import { lit } from '../src/engine/sql';
import { dateSQL, isNumber, numberSQL, numberTextSQL, type Decimal } from '../src/nodes/values';
import { createNodeExecutor } from './nodeExecutor';

let db: SqlExecutor;
beforeAll(async () => {
  ({ db } = await createNodeExecutor());
});

const one = async (sql: string) => (await db.query(`SELECT ${sql} AS v`))[0].v as string | null;
const readable: [Decimal, string, string][] = [
  ['point', '1234.5', '1234.5'], ['point', '1,234.50', '1234.5'], ['point', ' -3 ', '-3'], ['point', '.5', '0.5'],
  ['point', '+5.00', '5'], ['point', '0', '0'], ['point', '-0.000', '0'], ['point', '100', '100'],
  ['point', '12345678901234.56', '12345678901234.56'], ['point', '0.0000001', '0.0000001'],
  ['comma', '1,5', '1,5'], ['point', '2.125', '2.1250'], ['comma', '2,125', '2,1250'], ['point', '-0.001', '-0.0010'], ['comma', '1.234,50', '1234,5'],
];
const unreadable: [Decimal, string][] = [
  ['point', '1,5'], ['point', '12,34'], ['point', '$5'], ['point', '1e3'], ['point', 'abc'], ['point', ''], ['point', '.'],
  ['point', '1.2.3'], ['point', '1234,567'], ['point', '0,625'], ['point', '00,500'], ['point', '012,345'], ['comma', '0.625'], ['comma', '1.5'], ['comma', '1,2,3'],
  ['point', '123456789012345678901234567890'],
];

describe('reading numbers', () => {
  it.each(readable)('reads %s %j', async (decimal, value, shown) => {
    expect(isNumber(value, decimal)).toBe(true);
    expect(await one(numberTextSQL(numberSQL(lit(value), decimal), decimal))).toBe(shown);
  });
  it.each(unreadable)('rejects %s %j', async (decimal, value) => {
    expect(isNumber(value, decimal)).toBe(false);
    expect(await one(`CAST(${numberSQL(lit(value), decimal)} AS VARCHAR)`)).toBeNull();
  });
});

describe('reading dates', () => {
  it('reads only real YYYY-MM-DD dates', async () => {
    const read = (value: string) => one(`CAST(${dateSQL(lit(value))} AS VARCHAR)`);
    expect(await read('2025-02-28')).toBe('2025-02-28');
    for (const bad of ['2025-02-30', '28/02/2025', '2025-02-28 10:00', '25-02-28', '']) expect(await read(bad)).toBeNull();
  });
});
