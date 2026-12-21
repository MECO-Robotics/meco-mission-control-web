import { useLayoutEffect, useRef, useState, type ReactNode, type ChangeEvent } from "react";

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
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInput = useRef<HTMLInputElement>(null);
  const uploadGeneration = useRef(0);
  useLayoutEffect(() => () => { uploadGeneration.current += 1; }, []);

  const isVideoUrl = (value: string) => /\.(mp4|mov|webm|m4v|ogv|avi)(\?.*)?$/i.test(value);

  const handleFileChange = async (milestone: ChangeEvent<HTMLInputElement>) => {
    const input = milestone.currentTarget;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    const generation = ++uploadGeneration.current;
    input.setCustomValidity("Wait for the upload to finish before saving.");
    setIsUploading(true);
    setErrorMessage(null);
    setSelectedFileName(file.name);

    try {
      const uploadedUrl = await onUpload(file);
      if (generation !== uploadGeneration.current) return;
      onChange(uploadedUrl);
      input.setCustomValidity("");
    } catch (error) {
      if (generation === uploadGeneration.current) {
        const reason = error instanceof Error ? error.message : "Upload failed.";
        const message = reason + " Choose a file again or discard the failed upload before saving.";
        input.setCustomValidity(message);
        setErrorMessage(message);
      }
    } finally {
      if (generation === uploadGeneration.current) {
        input.value = "";
        setIsUploading(false);
      }
    }
  };

  return (
    <label className="field modal-wide">
      <span style={{ color: "var(--text-title)" }}>{label}</span>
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
          ref={fileInput}
          accept={accept}
          onChange={handleFileChange}
          type="file"
        />
        {!currentUrl && !isUploading && !errorMessage && emptyAction}
        <button
          className="secondary-action"
          disabled={isUploading || (!currentUrl && !errorMessage)}
          type="button"
          onClick={() => {
            fileInput.current?.setCustomValidity("");
            setSelectedFileName("");
            setErrorMessage(null);
            if (!errorMessage) onChange("");
          }}
        >
          {errorMessage ? "Discard failed upload" : "Clear file"}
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
      {errorMessage ? (
        <p role="alert" style={{ margin: 0, color: "var(--status-danger-text)" }}>
          {errorMessage}
        </p>
      ) : null}
    </label>
  );
}
