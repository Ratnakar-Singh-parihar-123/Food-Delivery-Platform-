const formatPaise = (value) => `INR ${(Number(value || 0) / 100).toFixed(2)}`;

const serializeCell = (key, value) => {
  if (value === null || value === undefined) return "";
  if (/Paise$/.test(key) && Number.isFinite(Number(value))) {
    return formatPaise(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

const escapeCsv = (value) => {
  const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
};

export const renderFinanceCsv = ({ title, summary = {}, rows = [] }) => {
  const summaryRows = Object.entries(summary).map(([metric, value]) => ({
    section: "summary",
    metric,
    value: serializeCell(metric, value),
  }));
  const columns = [...new Set([...summaryRows, ...rows].flatMap(Object.keys))];
  return [
    escapeCsv(title),
    columns.map(escapeCsv).join(","),
    ...[...summaryRows, ...rows].map((row) =>
      columns.map((column) => escapeCsv(serializeCell(column, row[column]))).join(","),
    ),
  ].join("\r\n");
};

const escapePdfText = (value) =>
  String(value)
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "?")
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");

export const renderFinancePdf = ({ title, summary = {}, rows = [] }) => {
  const lines = [
    title,
    ...Object.entries(summary).map(
      ([key, value]) => `${key}: ${serializeCell(key, value)}`,
    ),
    "",
    ...rows.map((row) =>
      Object.entries(row)
        .map(([key, value]) => `${key}=${serializeCell(key, value)}`)
        .join(" | "),
    ),
  ];
  const pageLines = [];
  for (let index = 0; index < lines.length; index += 58) {
    pageLines.push(lines.slice(index, index + 58));
  }
  if (!pageLines.length) pageLines.push([]);

  const objects = new Map();
  const pageReferences = [];
  objects.set(1, "<< /Type /Catalog /Pages 2 0 R >>");
  objects.set(
    2,
    `<< /Type /Pages /Kids [${pageLines
      .map((_, index) => `${4 + index * 2} 0 R`)
      .join(" ")}] /Count ${pageLines.length} >>`,
  );
  objects.set(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

  pageLines.forEach((page, index) => {
    const pageObjectId = 4 + index * 2;
    const contentObjectId = pageObjectId + 1;
    pageReferences.push(pageObjectId);
    const text = [
      "BT",
      "/F1 8 Tf",
      "40 800 Td",
      "11 TL",
      ...page.map((line) => `(${escapePdfText(line)}) Tj T*`),
      "ET",
    ].join("\n");
    const content = Buffer.from(text, "ascii");
    objects.set(
      pageObjectId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjectId} 0 R >>`,
    );
    objects.set(
      contentObjectId,
      Buffer.concat([
        Buffer.from(`<< /Length ${content.length} >>\nstream\n`, "ascii"),
        content,
        Buffer.from("\nendstream", "ascii"),
      ]),
    );
  });

  const chunks = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets = [0];
  let byteLength = chunks[0].length;
  for (let id = 1; id <= objects.size; id += 1) {
    const objectValue = objects.get(id);
    if (objectValue === undefined) throw new Error("Invalid PDF object sequence.");
    const objectBody = Buffer.isBuffer(objectValue)
      ? objectValue
      : Buffer.from(objectValue, "ascii");
    const chunk = Buffer.concat([
      Buffer.from(`${id} 0 obj\n`, "ascii"),
      objectBody,
      Buffer.from("\nendobj\n", "ascii"),
    ]);
    offsets[id] = byteLength;
    chunks.push(chunk);
    byteLength += chunk.length;
  }
  const xrefOffset = byteLength;
  const xref = [
    "xref",
    `0 ${objects.size + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objects.size + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
  ].join("\n");
  chunks.push(Buffer.from(xref, "ascii"));
  return Buffer.concat(chunks);
};
