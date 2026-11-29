import { dates } from './dates';
import { dedupe } from './dedupe';
import { filter } from './filter';
import { join } from './join';
import { missing } from './missing';
import { output } from './output';
import { sort } from './sort';
import { source } from './source';
import { summarize } from './summarize';
import { tile } from './tile';
import type { NodeDef, NodeKind } from './types';

export const registry: { [K in NodeKind]: NodeDef<K> } = { source, dedupe, missing, dates, join, output, filter, sort, summarize, tile };
