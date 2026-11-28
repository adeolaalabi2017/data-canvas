# Polish and quiet motion

Chosen by the owner over "showpiece" (Motion library, travelling dots) and "visual only".

**Intent:** the demo should feel finished and alive without leaving the Architectural calm direction.

**Visual:** an icon per node kind (palette and cards), larger node text, a tighter example layout, styled selects, a status dot.

**Motion (CSS only, no new dependency):** staggered entrance on first load, button press at 0.96, row counts counting up, wires flowing while the pipeline runs, short fades for inspector and preview, sliding drawers on narrow screens.

**Constraints:** movement only under `prefers-reduced-motion: no-preference`; no colour smear on theme switch; keyboard and screen-reader behaviour unchanged.

**Non-goals:** node delete animation, travelling particles, layout animation.
