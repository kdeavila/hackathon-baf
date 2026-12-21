import RequireSession from "@/components/RequireSession";
import OrganizationSpace from "./OrganizationSpace";

export default function Page() {
  return (
    <RequireSession role="organization">
      <OrganizationSpace />
    </RequireSession>
  );
}
