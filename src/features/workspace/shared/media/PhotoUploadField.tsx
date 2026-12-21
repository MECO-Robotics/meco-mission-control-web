import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface PhotoUploadFieldProps {
  accept?: string;
  emptyAction?: ReactNode;
  currentUrl: string;
  label: string;
  onChange: (value: string) => void;
  onUpload: (file: File) => Promise<string>;
}

export function PhotoUploadField({
  accept = "image/*",
  emptyAction,
  currentUrl,
  label,
  onChange,
  onUpload,
}: PhotoUploadFieldProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState("");
  const [failure, setFailure] = useState<{ file: File; message: string } | null>(null);

  const fileId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadGeneration = useRef(0);
  useLayoutEffect(() => () => { uploadGeneration.current += 1; }, []);

  const isVideoUrl = (value: string) => /\.(mp4|mov|webm|m4v|ogv|avi)(\?.*)?$/i.test(value);

  const upload = async (file: File) => {
    const input = fileInput.current;
    if (!input) return;

    const generation = ++uploadGeneration.current;
    input.setCustomValidity("Wait for the upload to finish before saving.");
    setIsUploading(true);
    setFailure(null);
    setSelectedFileName(file.name);

    try {
      const uploadedUrl = await onUpload(file);
      if (generation !== uploadGeneration.current) return;
      onChange(uploadedUrl);
      input.setCustomValidity("");
    } catch (error) {
      if (generation === uploadGeneration.current) {
        const reason = error instanceof Error ? error.message : "Upload failed.";
        const message = reason + " Retry or discard the failed upload before saving.";
        input.setCustomValidity(message);
        setFailure({ file, message });
      }
    } finally {
      if (generation === uploadGeneration.current) {
        input.value = "";
        setIsUploading(false);
      }
    }
  };

  return (
    <div className="field modal-wide">
      <label htmlFor={fileId} style={{ color: "var(--text-title)" }}>{label}</label>
      {currentUrl ? (
        isVideoUrl(currentUrl) ? (
          <video
            aria-label={label}
            controls
            playsInline
            preload="metadata"
            src={currentUrl}
            style={{
              border: "1px solid var(--border-base)",
              borderRadius: 12,
              maxHeight: 220,
              objectFit: "cover",
              width: "100%",
            }}
          />
        ) : (
          <img
            alt={label}
            src={currentUrl}
            style={{
              border: "1px solid var(--border-base)",
              borderRadius: 12,
              maxHeight: 220,
              objectFit: "cover",
              width: "100%",
            }}
          />
        )
      ) : null}
      <div
        style={{
          alignItems: "center",
          display: "flex",
          flexWrap: "wrap",
          gap: "0.75rem",
        }}
      >
        <input
          id={fileId}
          ref={fileInput}
          accept={accept}
          onChange={event => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
          type="file"
        />
        {failure && <button className="secondary-action" type="button" onClick={() => void upload(failure.file)}>
          Retry upload
        </button>}
        {!currentUrl && !isUploading && !failure && emptyAction}
        <button
          className="secondary-action"
          disabled={isUploading || (!currentUrl && !failure)}
          type="button"
          onClick={() => {
            fileInput.current?.setCustomValidity("");
            setSelectedFileName("");
            setFailure(null);
            if (!failure) onChange("");
          }}
        >
          {failure ? "Discard failed upload" : "Clear file"}
        </button>
        {selectedFileName ? (
          <span style={{ color: "var(--text-copy)", fontSize: "0.85rem" }}>
            {selectedFileName}
          </span>
        ) : null}
      </div>
      {isUploading ? (
        <p style={{ margin: 0, color: "var(--text-copy)" }}>Uploading...</p>
      ) : null}
      {failure ? (
        <p role="alert" style={{ margin: 0, color: "var(--status-danger-text)" }}>
          {failure.message}
        </p>
      ) : null}
    </div>
  );
}
