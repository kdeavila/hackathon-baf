import RequireSession from "@/components/RequireSession";
import AdminDashboard from "./AdminDashboard";

export default function Page() {
  return (
    <RequireSession role="admin">
      <AdminDashboard />
    </RequireSession>
  );
}
