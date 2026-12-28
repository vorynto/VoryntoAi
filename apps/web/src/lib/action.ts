import "server-only";
import { revalidatePath } from "next/cache";
import { getWorkspace } from "./session";
import { UUID } from "./studio";
/* Small readers shared by the workspace's server actions. */
export const ws = (data: FormData) => getWorkspace(String(data.get("slug")));
export const str = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
export const id = (d: FormData, k: string) => { const v = str(d, k); return UUID.test(v) ? v : null; };
export const refresh = (slug: string) => revalidatePath(`/app/${slug}`, "layout");
