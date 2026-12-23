import { useEffect, useState } from "react";
import { getTiffinHouseKycDocumentApi } from "../../src/api/adminApi";

export default function PrivateTiffinDocumentButton({
  tiffinHouseId,
  field,
  label,
}) {
  const [documentUrl, setDocumentUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(
    () => () => {
      if (documentUrl) URL.revokeObjectURL(documentUrl);
    },
    [documentUrl],
  );

  const loadDocument = async () => {
    setLoading(true);
    setError("");
    try {
      const documentBlob = await getTiffinHouseKycDocumentApi(
        tiffinHouseId,
        field,
      );
      setDocumentUrl(URL.createObjectURL(documentBlob));
    } catch (loadError) {
      setError(
        loadError?.response?.data?.message ||
          `Unable to load ${label.toLowerCase()}.`,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {documentUrl ? (
        <a
          href={documentUrl}
          target="_blank"
          rel="noreferrer"
          className="text-orange-700 underline-offset-2 hover:underline"
        >
          View {label}
        </a>
      ) : (
        <button
          type="button"
          onClick={loadDocument}
          disabled={loading}
          className="text-orange-700 underline-offset-2 hover:underline disabled:opacity-60"
        >
          {loading ? "Loading..." : `Preview ${label}`}
        </button>
      )}
      {error && <span className="text-xs text-rose-700">{error}</span>}
    </div>
  );
}
