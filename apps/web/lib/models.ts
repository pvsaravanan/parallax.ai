"use client";

import useSWR from "swr";
import { MODEL_FAMILIES, type ModelFamily, type ModelListEntry } from "@parallax/shared";
import { publicFetcher } from "./api";
import { GATEWAY_URL } from "./config";

/** The catalog. Retired models are included only when asked (for names on the leaderboard). */
export function useModels({ includeRetired = false } = {}) {
  const { data, error, isLoading } = useSWR<{ data: ModelListEntry[] }>(
    `${GATEWAY_URL}/v1/models${includeRetired ? "?include_retired=1" : ""}`,
    publicFetcher,
    { revalidateOnFocus: false },
  );
  return { models: data?.data ?? [], error, isLoading };
}

export function familyColor(family: ModelFamily | string): string {
  return MODEL_FAMILIES.find((f) => f.id === family)?.color ?? "#A1A19D";
}

/** Model page URL. Catalog ids contain a slash, which the catch-all route keeps as path segments. */
export const modelHref = (id: string) => `/models/${id}`;
