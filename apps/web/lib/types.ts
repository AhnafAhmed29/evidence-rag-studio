export type User = { id: string; name: string; email: string };
export type Document = {
  id: string;
  name: string;
  version: number;
  version_id: string;
  mime: string;
  size: number;
  state: string;
  page_count: number;
  created_at: number;
  error: string | null;
  warnings?: string[];
};
export type SourcePage = {
  number: number;
  width: number;
  height: number;
  provenance: string;
  text: string;
};
export type DocumentDetail = Document & {
  pages: SourcePage[];
  versions: { number: number; state: string; size: number }[];
};
export type Citation = {
  id: string;
  document_id: string;
  document_name: string;
  page: number;
  quote: string;
  provenance: string;
  start: number;
  end: number;
  boxes: number[][];
  page_start?: number;
  page_end?: number;
};
export type Candidate = {
  passage_id: string;
  document_name: string;
  page: number;
  text: string;
  lexical_rank: number | null;
  vector_rank: number | null;
  score: number;
  rerank_score: number | null;
};
export type AnswerSummary = {
  id: string;
  question: string;
  created_at: number;
};
export type Answer = {
  id: string;
  question: string;
  insufficient_evidence: boolean;
  created_at: number;
  claims: { text: string; support_status: string; citations: Citation[] }[];
  candidates: Candidate[];
  diagnostics: {
    mode: string;
    provider: string;
    embedding: string;
    reranker: string | null;
    total_ms: number;
    retrieval_ms: number;
    candidate_count: number;
    input_tokens: number | null;
    output_tokens: number | null;
    estimated_cost_usd: number | null;
  };
};
export type Capabilities = {
  providers: string[];
  embedding: string;
  reranker: string;
  queue: string;
  storage: string;
  max_upload_mb: number;
  max_pages: number;
  version: string;
};
export type Evaluation = {
  id: string;
  state: "pending" | "processing" | "ready" | "failed";
  error: string | null;
  dataset?: string;
  created_at: number;
  note?: string;
  embedding?: string;
  reranker?: string;
  runs?: {
    mode: string;
    questions: number;
    recall_at_5: number;
    recall_at_10: number;
    mrr: number;
    p50_ms: number;
    p95_ms: number;
    reference_text_match: number;
    abstention_accuracy: number;
    answerable_questions: number;
    unanswerable_questions: number;
    confidence_intervals: Record<string, [number, number]>;
  }[];
};
