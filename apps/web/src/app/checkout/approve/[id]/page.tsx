import { notFound, redirect } from "next/navigation";
import { Submit } from "@/components/form";
import { ButtonLink } from "@/components/ui";
import { env } from "@/lib/env";
import { money } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { serviceClient, userClient } from "@/lib/supabase/server";
import { simulateApproval } from "../../actions";
import { RazorpayButton } from "../../pay/[orderId]/razorpay-button";
export const metadata = { title: "Approve automatic renewal" };
export default async function Approve({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(), { id } = await params;
  const { data: m } = await (await userClient()).from("autopay_mandates").select("id, status, provider, limit_minor, currency, tenants(name, slug)").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!m?.tenants) notFound();
  const back = `/app/${m.tenants.slug}/billing`; if (m.status !== "pending") redirect(back);
  const gateway = m.provider === "razorpay" ? (await serviceClient().from("autopay_mandates").select("approval_order_id, customer_ref").eq("id", m.id).single()).data : null;
  return (
    <div className="card mx-auto max-w-[480px] p-[22px]! md:p-8!">
      <p className="eyebrow">{m.tenants.name}</p><h1 className="text-[27px] md:text-[36px]">Approve automatic renewal</h1>
      <ul className="mt-4 list-disc space-y-2 pl-5"><li>We take ₹1 now to check your card or UPI, and send it back.</li><li>No renewal is ever above {money(m.limit_minor, m.currency)}.</li><li>We email you the amount and date at least a day before each charge.</li><li>You can turn it off in Billing at any time.</li></ul>
      {m.provider === "sandbox" ? <div className="mt-6 grid gap-3"><p className="text-muted">This is the test gateway. Choose what should happen.</p>{([["yes", "Simulate approval", "primary"], ["later_fails", "Approve, but later charges fail", "secondary"], ["no", "Simulate refusal", "secondary"]] as const).map(([v, l, k]) => <form key={v} action={simulateApproval}><input type="hidden" name="mandate" value={m.id} /><input type="hidden" name="outcome" value={v} /><Submit variant={k} className="w-full">{l}</Submit></form>)}</div>
        : gateway?.approval_order_id && gateway.customer_ref ? <RazorpayButton orderId={m.id} keyId={env().RAZORPAY_KEY_ID!} providerOrderId={gateway.approval_order_id} amount={100} currency={m.currency} email={user.email ?? ""} approval={{ customer: gateway.customer_ref, back: `${back}?autopay=on` }} /> : null}
      <ButtonLink href={back} variant="secondary" className="mt-3 w-full">Not now</ButtonLink>
    </div>
  );
}
