import RequireSession from "@/components/RequireSession";
import NewCampaignForm from "./NewCampaignForm";

export default function Page() {
  return (
    <RequireSession role="organization">
      <NewCampaignForm />
    </RequireSession>
  );
}
