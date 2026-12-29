import "server-only";
import { cache } from "react";
import { serviceClient } from "@/lib/supabase/server";
export type PublicForm = { open: boolean; title: string; intro: string; options: string[]; thanks: string; brand: string; company: string; website: string | null; color: string | null };
export const TOKEN = /^[0-9a-f]{24}$/;
export const getForm = cache(async (token: string) => {
  if (!TOKEN.test(token)) return null; const { data, error } = await serviceClient().rpc("get_lead_form", { p_token: token }); if (error) throw new Error(error.message); return data as unknown as PublicForm | null;
});
/** Shown beside the box, and saved with the enquiry, so the words a person agreed to are always on record. */
export const consentText = (f: PublicForm) => `I agree that ${f.brand}${f.company !== f.brand ? ` (${f.company})` : ""} may call, message or email me about this enquiry.`;
