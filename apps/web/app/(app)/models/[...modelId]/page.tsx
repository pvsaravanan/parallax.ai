import { ModelDetail } from "@/components/leaderboard";

/** /models/meta/llama-3.3-70b-instruct: catalog ids contain a slash, so this is a catch-all route. */
export default function ModelPage({ params }: { params: { modelId: string[] } }) {
  const modelId = params.modelId.map(decodeURIComponent).join("/");
  return <ModelDetail modelId={modelId} />;
}
