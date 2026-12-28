import Link from "next/link";
import { ActionForm, Submit } from "@/components/form";
import { Badge, ButtonLink, PageHeader, Panel, SelectField, StatusBadge, TextField } from "@/components/ui";
import { date, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { inviteMember, revokeInvitation, updateMember } from "../../actions";
import { BrandScope } from "./brand-scope";
export const metadata = { title: "Team" };
export default async function Team({ params }: { params: Promise<{ slug: string }> }) {
  const w = await getWorkspace((await params).slug); const f = w.feature("users")!; const t = w.tenant.id;
  const [{ data: members }, { data: invites }, { data: roles }, { data: brands }, { data: access }] = await Promise.all([
    w.db.from("tenant_memberships").select("id, user_id, is_owner, all_brands, status, role_id, roles(name), profiles(full_name, email)").eq("tenant_id", t).order("created_at"),
    w.can("team.view") ? w.db.from("invitations").select("id, email, expires_at, is_owner, role_id").eq("tenant_id", t).eq("status", "pending") : Promise.resolve({ data: [] }),
    w.db.from("roles").select("id, name").eq("tenant_id", t).order("name"), w.db.from("brands").select("id, name").eq("tenant_id", t).eq("status", "active").order("name"),
    w.db.from("membership_brand_access").select("membership_id, brand_id").eq("tenant_id", t)]);
  const roleOptions = (roles ?? []).map((r) => ({ value: r.id, label: r.name }));
  return (
    <>
      <PageHeader title="Team" description={f.is_unlimited ? undefined : `${number(f.consumed)} of ${number(f.limit_value ?? 0)} seats used, counting pending invitations.`} action={w.can("roles.manage") && <ButtonLink href={`/app/${w.tenant.slug}/team/roles`} variant="secondary">Manage roles</ButtonLink>} />
      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid gap-5">
          <Panel title="Members"><ul className="divide-y">{members?.map((m) => { const editable = w.can("team.manage") && !m.is_owner && m.user_id !== w.user.id; return (
            <li key={m.id} className="py-3.5 first:pt-0 last:pb-0"><div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate font-medium">{m.profiles?.full_name || m.profiles?.email}</p><p className="truncate text-sm text-muted">{m.profiles?.email}</p></div><div className="flex gap-2">{m.status === "disabled" && <StatusBadge status="disabled" />}<Badge tone={m.is_owner ? "good" : "neutral"}>{m.is_owner ? "Owner" : (m.roles?.name ?? "No role")}</Badge></div></div>
              {editable && <details className="mt-2"><summary className="text-sm font-semibold text-link">Edit access</summary><ActionForm action={updateMember} className="mt-3 space-y-4 rounded-lg bg-sunken p-4"><input type="hidden" name="slug" value={w.tenant.slug} /><input type="hidden" name="id" value={m.id} /><SelectField id={`role-${m.id}`} label="Role" name="role" options={roleOptions} defaultValue={m.role_id ?? ""} /><SelectField id={`status-${m.id}`} label="Access" name="status" options={[{ value: "active", label: "Active" }, { value: "disabled", label: "Disabled, can’t open this workspace" }]} defaultValue={m.status} /><BrandScope brands={brands ?? []} selected={m.all_brands ? undefined : (access ?? []).filter((a) => a.membership_id === m.id).map((a) => a.brand_id)} /><Submit size="sm">Save access</Submit></ActionForm></details>}</li>); })}</ul></Panel>
          {!!invites?.length && <Panel title="Waiting to join"><ul className="divide-y">{invites.map((i) => <li key={i.id} className="flex items-center justify-between gap-4 py-3"><div><p className="font-medium">{i.email}</p><p className="text-sm text-muted">{i.is_owner ? "Owner" : roles?.find((r) => r.id === i.role_id)?.name}, expires {date(i.expires_at)}</p></div>{w.can("team.invite") && <ActionForm action={revokeInvitation}><input type="hidden" name="slug" value={w.tenant.slug} /><input type="hidden" name="id" value={i.id} /><Submit variant="secondary" size="sm">Withdraw</Submit></ActionForm>}</li>)}</ul></Panel>}
        </div>
        {w.can("team.invite") && <Panel title="Invite someone"><ActionForm action={inviteMember} resetOnOk className="space-y-4"><input type="hidden" name="slug" value={w.tenant.slug} /><TextField label="Email" name="email" type="email" required /><SelectField label="Role" name="role" options={roleOptions} placeholder="Choose a role" required defaultValue="" /><BrandScope brands={brands ?? []} /><Submit disabled={!f.can_consume}>Send invitation</Submit>{f.state === "limit_reached" && <p className="text-sm text-muted">Every seat is in use. <Link href={`/app/${w.tenant.slug}/billing`} className="text-link underline">Add seats</Link></p>}</ActionForm></Panel>}
      </div>
    </>
  );
}
