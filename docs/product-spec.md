# Product Specification

## Objective

Evidence RAG Studio will let an authenticated user upload supported documents,
ask questions, inspect claim-level citations, and navigate to the exact source
passage or image region used as evidence.

## Intended users

- Engineers evaluating retrieval and citation behavior
- Researchers constructing reproducible evidence-grounded RAG benchmarks
- Teams that need private, inspectable document question answering

## Version 1 requirements

The planned first release covers private document ownership, secure ingestion,
native extraction with OCR fallback, metadata-aware passages, lexical and vector
retrieval, deterministic reciprocal-rank fusion, optional cross-encoder
reranking, structured answers, independent citation validation, exact evidence
navigation, and reproducible evaluation.

## Explicit non-goals

- Claiming native visual retrieval before visual embeddings are implemented
- Enabling query decomposition before a baseline is measured
- Training custom foundation models
- Storing original document bytes in queue messages
- Treating retrieval as proof that a passage semantically supports a claim
- Claiming production scale or benchmark quality without measured evidence

## Current implementation

Issue #2 implements the local document-to-answer workflow, with private collections,
native/OCR ingestion, four retrieval modes, optional trained models and providers,
validated source locations, light/dark themes, and actual fixture evaluations.
The default portable profile and optional infrastructure profile are described in
architecture.md and ADR 0002. Validation and limitations are recorded separately;
this specification does not imply production certification or independent benchmark accuracy.
