import { create } from 'zustand';
import type { Graph } from '../engine/graph';
import { useGraph } from './graph';

export type View = 'dashboard' | 'canvas';

/** A pipeline without tiles opens on the canvas, never on an empty dashboard. */
export const initialView = (g: Graph): View => (g.nodes.some((n) => n.kind === 'tile') ? 'dashboard' : 'canvas');

interface ViewState {
  view: View;
  show(view: View, selectId?: string): void;
}

export const useView = create<ViewState>()((set) => ({
  view: initialView(useGraph.getState()),
  show(view, selectId) {
    if (selectId) useGraph.getState().select(selectId);
    set({ view });
  },
}));
