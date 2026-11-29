import { useView, type View } from '../store/view';

const VIEWS: [View, string][] = [['dashboard', 'Dashboard'], ['canvas', 'Canvas']];

export function ViewSwitch() {
  const { view, show } = useView();
  return (
    <div className="view-switch" role="group" aria-label="View">
      {VIEWS.map(([key, label]) => (
        <button type="button" key={key} aria-pressed={view === key} onClick={() => show(key)}>{label}</button>
      ))}
    </div>
  );
}
