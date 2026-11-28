/** The only database surface the pipeline needs; implemented in the browser and in tests. */
export interface SqlExecutor {
  query(sql: string): Promise<Record<string, unknown>[]>;
  registerFile(name: string, bytes: Uint8Array): Promise<void>;
  readFile(name: string): Promise<Uint8Array>;
}
