import ScriptWorkspace from "../view/workspace";
import { listFamousPlayers } from "@/lib/famous-players";

export default async function CreatePage() {
  const famousPlayers = await listFamousPlayers();
  return <ScriptWorkspace createPage famousPlayers={famousPlayers} />;
}
