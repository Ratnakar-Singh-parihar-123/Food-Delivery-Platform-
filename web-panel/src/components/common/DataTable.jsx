export default function DataTable({
  columns = [],
  data = [],
  renderRow,
  emptyMessage = "No records found",
  ariaLabel = "Data table",
}) {
  return (
    <div
      role="region"
      aria-label={ariaLabel}
      tabIndex={0}
      className="fm-scrollbar overflow-x-auto rounded-2xl border border-slate-200/90 bg-white focus:outline-none"
    >
      <table className="w-full border-collapse text-left text-sm">
        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-xs font-semibold tracking-wider text-slate-500 uppercase backdrop-blur-xs">
          <tr>
            {columns.map((col, idx) => (
              <th key={idx} className="px-4 py-3.5 whitespace-nowrap">
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={Math.max(columns.length, 1)}
                className="px-4 py-10 text-center text-sm text-slate-500"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map(renderRow)
          )}
        </tbody>
      </table>
    </div>
  );
}
