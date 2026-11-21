import { useEffect, useState } from 'react';
import { client } from '@/state/api';
import type { HubHit } from './ModelReview';

export interface HubSearch {
  query: string;
  direct?: HubHit;
}

interface Outcome {
  project: string;
  pipeline: string;
  search: HubSearch;
  hits: HubHit[] | null;
  problem?: string;
}

export function useHubSearch(project: string | undefined, pipeline: string, search: HubSearch) {
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    if (!project || search.direct) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      const request = { project, pipeline, search };
      client.call<{ models: HubHit[] }>('ai.hub.search', { query: search.query, pipeline }).then(
        ({ models }) => { if (!stale) setOutcome({ ...request, hits: models }); },
        (error) => { if (!stale) setOutcome({ ...request, hits: null, problem: error instanceof Error ? error.message : String(error) }); },
      );
    }, 0);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [project, pipeline, search]);

  if (!project) return { hits: null, searching: false };
  if (search.direct) return { hits: [search.direct], searching: false };
  if (outcome?.project !== project || outcome.pipeline !== pipeline || outcome.search !== search) {
    return { hits: null, searching: true };
  }
  return { hits: outcome.hits, problem: outcome.problem, searching: false };
}
