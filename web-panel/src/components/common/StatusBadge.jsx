import { AdminBadge } from "../../../adminPanel/components/ui/AdminUI";

export default function StatusBadge({ status, value, label, className = "" }) {
  return (
    <AdminBadge
      status={status}
      value={value}
      label={label}
      className={className}
    />
  );
}
