import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Badge, PageHeader, Panel, TextField } from "@/components/ui";
import { getWorkspace } from "@/lib/session";
import { deleteRole, saveRole } from "../../../actions";
export const metadata = { title: "Roles" };
export default async function Roles({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); if (!w.can("roles.manage")) notFound();
  const [{ data: perms }, { data: roles }] = await Promise.all([w.db.from("permissions").select("*").order("sort_order"), w.db.from("roles").select("id, name, is_system, role_permissions(permission_key)").eq("tenant_id", w.tenant.id).order("is_system").order("name")]);
  const modules = [...new Set((perms ?? []).map((p) => p.module))];
  const form = (r?: NonNullable<typeof roles>[number]) => { const has = new Set(r?.role_permissions.map((p) => p.permission_key)); return (
    <ActionForm action={saveRole} resetOnOk={!r} className="space-y-5"><input type="hidden" name="slug" value={w.tenant.slug} /><input type="hidden" name="id" value={r?.id ?? ""} /><TextField id={`name-${r?.id ?? "new"}`} label="Role name" name="name" defaultValue={r?.name} required maxLength={60} />
      <div className="grid gap-5 sm:grid-cols-2">{modules.map((m) => <fieldset key={m}><legend className="mb-1.5 text-sm font-semibold">{m}</legend>{perms!.filter((p) => p.module === m).map((p) => { const mine = w.can(p.key); return <label key={p.key} className="flex gap-2 py-1 text-sm"><input type="checkbox" name="permissions" value={p.key} defaultChecked={has.has(p.key)} disabled={!mine} className="mt-0.5 accent-brand" /><span className={mine ? "" : "text-muted"}>{p.description}</span></label>; })}</fieldset>)}</div><Submit size="sm">Save role</Submit></ActionForm>); };
  return (
    <>
      <Link href={`/app/${w.tenant.slug}/team`} className="text-sm font-semibold text-link">Team</Link>
      <div className="mt-2"><PageHeader title="Roles" description="A role says what someone may do. They also need the feature to be in your plan." /></div>
      <div className="grid gap-3">
        <Panel><details><summary className="font-semibold text-link">Create a role</summary><div className="mt-5">{form()}</div></details></Panel>
        {roles?.map((r) => <Panel key={r.id}><details><summary className="flex list-none items-center justify-between gap-3 font-semibold">{r.name}<span className="flex items-center gap-2 text-sm font-normal text-muted">{r.role_permissions.length} permissions{!r.is_system && <Badge>Custom</Badge>}</span></summary><div className="mt-5 space-y-4">{form(r)}{!r.is_system && <ActionForm action={deleteRole} confirm={`Delete the ${r.name} role?`}><input type="hidden" name="slug" value={w.tenant.slug} /><input type="hidden" name="id" value={r.id} /><Submit variant="danger" size="sm">Delete role</Submit></ActionForm>}</div></details></Panel>)}
      </div>
    </>
  );
}
