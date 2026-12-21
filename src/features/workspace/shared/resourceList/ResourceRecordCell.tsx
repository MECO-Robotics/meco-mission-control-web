import "./resourceRecordCell.css";

export function ResourceRecordCell({
  archived,
  label,
  name,
  photoUrl,
  subtitle,
}: {
  archived?: boolean;
  label: string;
  name: string;
  photoUrl?: string;
  subtitle: string;
}) {
  return (
    <span
      className="queue-title table-cell table-cell-primary"
      data-label={label}
    >
      <span className="resource-record-preview">
        {photoUrl && (
          <img key={photoUrl} src={photoUrl} alt={`${name} preview`} loading="lazy" width={40} height={40}
            onError={(event) => { event.currentTarget.hidden = true; }} />
        )}
        <span className="requested-item-meta">
          <strong className="requested-item-title">{name}</strong>
          {archived && <small className="requested-item-subtitle">Archived</small>}
          {subtitle && <small className="requested-item-subtitle" title={subtitle}>{subtitle}</small>}
        </span>
      </span>
    </span>
  );
}
