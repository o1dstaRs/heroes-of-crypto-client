import { buildKnowledgeGraph } from "../lib/knowledge/graph-builder";
import { knowledgePreviewEntries } from "../lib/knowledge-preview-entries";

export function GET() {
    return Response.json({ entries: knowledgePreviewEntries(buildKnowledgeGraph().nodes) });
}
