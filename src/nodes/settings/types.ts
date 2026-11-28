import type { Configs, NodeKind } from '../types';

export interface SettingsProps<K extends NodeKind> {
  nodeId: string;
  config: Configs[K];
  /** Columns arriving at each input port. */
  inputs: string[][];
  onChange(patch: Partial<Configs[K]>): void;
}
