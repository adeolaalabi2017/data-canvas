import { useEffect, useState } from 'react';
import { previewStep, type Preview as PreviewData } from '../engine/run';
import { useGraph } from '../store/graph';
import { useRuntime } from '../store/runtime';
import { useSteps } from './useSteps';
import { isCurrent, nodeTitle } from './view';

export function Preview() {
  const { nodes, selectedId } = useGraph();
  const id = selectedId ?? nodes.find((n) => n.kind === 'output')?.id;
  const steps = useSteps();
  const step = steps.find((s) => s.nodeId === id);
  const result = useRuntime((s) => (id ? s.results.get(id) : undefined));
  const withDb = useRuntime((s) => s.withDb);
  const ready = isCurrent(step, result);
  const signature = ready ? step!.signature : null;
  const [shown, setShown] = useState<{ signature: string; data?: PreviewData; problem?: string } | null>(null);

  useEffect(() => {
    if (!signature) return;
    let stale = false;
    withDb((db) => previewStep(db, steps, id!))
      .then((data) => !stale && setShown({ signature, data }))
      .catch((error: Error) => !stale && setShown({ signature, problem: error.message }));
    return () => {
      stale = true;
    };
    // The signature covers everything upstream of this node.
  }, [signature, withDb]);

  const match = shown && shown.signature === signature ? shown : null;
  const data = match?.data;
  const message = !id ? 'Select a node to preview its rows.'
    : match?.problem ?? (data ? null : ready ? 'Loading rows…' : step?.message ?? result?.message ?? 'Waiting for results…');

  return (
    <section className="preview" aria-label="Preview">
      <header>
        <h2>{id ? nodeTitle(nodes, id) : 'Preview'}</h2>
        {data && <p>First {data.rows.length.toLocaleString('en')} of {result!.rows!.toLocaleString('en')} rows</p>}
      </header>
      {message ? <p className="hint">{message}</p> : (
        <div key={id} className="table-scroll" tabIndex={0} role="region" aria-label="Preview rows">
          <table>
            <thead>
              <tr>
                {data!.columns.map((c, i) => (
                  <th key={c} scope="col">{c}<small>{data!.nulls[i] ? `${data!.nulls[i].toLocaleString('en')} empty` : 'complete'}</small></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data!.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((value, i) => <td key={i}>{value ?? <span className="null">empty</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
