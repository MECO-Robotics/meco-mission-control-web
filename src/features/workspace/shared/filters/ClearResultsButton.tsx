export function ClearResultsButton({ onClick }: { onClick?: () => void }) {
  if (!onClick) return null;
  return (
    <button type="button" className="secondary-action empty-state-action" onClick={onClick}>
      Clear search and filters
    </button>
  );
}
