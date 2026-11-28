import { dates } from './dates';
import { dedupe } from './dedupe';
import { join } from './join';
import { missing } from './missing';
import { output } from './output';
import { source } from './source';
import type { NodeDef, NodeKind } from './types';

export const registry: { [K in NodeKind]: NodeDef<K> } = { source, dedupe, missing, dates, join, output };
