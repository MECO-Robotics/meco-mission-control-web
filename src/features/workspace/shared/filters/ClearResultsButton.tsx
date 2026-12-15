export function ClearResultsButton({ onClick }: { onClick?: () => void }) {
  if (!onClick) return null;
  return (
    <button type="button" className="ghost-button" onClick={onClick}>
      Clear search and filters
    </button>
  );
}
