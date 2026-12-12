import ScriptWorkspace from "./view/workspace";
import { listFamousPlayers } from "@/lib/famous-players";

export default async function Page() {
  const famousPlayers = await listFamousPlayers();
  return <ScriptWorkspace famousPlayers={famousPlayers} />;
}
