export type NodeKind = 'source' | 'dedupe' | 'missing' | 'dates' | 'join' | 'output';
export type SampleName = 'orders' | 'customers';

export interface Configs {
  source: { fileId: string | null; fileName: string; sample: SampleName | null; columns: string[] };
  /** Empty columns means every column. */
  dedupe: { columns: string[] };
  /** Empty columns means every column. */
  missing: { columns: string[]; mode: 'drop' | 'fill'; fill: string };
  dates: { columns: string[]; order: 'dmy' | 'mdy' };
  join: { type: 'inner' | 'left'; leftKey: string; rightKey: string };
  output: { fileName: string };
}

/** An upstream view. `columns` never includes the row id. */
export interface Relation {
  view: string;
  columns: string[];
}

export interface NodeDef<K extends NodeKind> {
  kind: K;
  label: string;
  inputs: 0 | 1 | 2;
  /** Zero for nodes that end a branch. */
  outputs: 0 | 1;
  /** Names what unparsedSQL counts, such as "unreadable dates". */
  unreadable?: string;
  /** Input columns the settings refer to, for reporting what a new file lacks. */
  uses(config: Configs[K]): { port: number; column: string }[];
  defaults: Configs[K];
  validate(config: Configs[K], inputs: Relation[]): string | null;
  columns(config: Configs[K], inputs: Relation[]): string[];
  /** A SELECT that includes the row id column. */
  toSQL(config: Configs[K], inputs: Relation[]): string;
  /** A query returning one column `n`: values this node could not parse. */
  unparsedSQL?(config: Configs[K], inputs: Relation[]): string;
}
