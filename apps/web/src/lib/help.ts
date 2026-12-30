import "server-only";
import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import { cache } from "react";
import { anonClient } from "./supabase/server";
import type { Article } from "./support";
export const HELP_TAG = "help";
const load = unstable_cache(async () => {
  const { data, error } = await anonClient().rpc("get_help"); if (error) throw new Error(`Help unavailable: ${error.message}`);
  return data as unknown as Article[];
}, ["help"], { tags: [HELP_TAG], revalidate: 300 });
/** Published help articles, in order. */
export const getHelp = cache(async () => { await connection(); return load(); });
