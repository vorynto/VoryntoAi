import { notFound, redirect } from "next/navigation";
import { Submit } from "@/components/form";
import { Notice } from "@/components/ui";
import { env } from "@/lib/env";
import { money } from "@/lib/format";
import { requireUser } from "@/lib/session";
import { userClient } from "@/lib/supabase/server";
import { simulatePayment } from "../../actions";
import { RazorpayButton } from "./razorpay-button";
export default async function Pay({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<{ failed?: string }> }) {
  const user = await requireUser(); const { orderId } = await params;
  const { data: o } = await (await userClient()).from("orders").select("*").eq("id", orderId).eq("user_id", user.id).maybeSingle();
  if (!o || !o.provider_order_id) notFound();
  if (["paid", "fulfilled"].includes(o.status)) redirect(`/checkout/status/${o.id}`);
  const failed = (await searchParams).failed;
  return (
    <div className="card mx-auto max-w-[480px] p-[22px]! md:p-8!">
      <p className="eyebrow">Payment</p><h1 className="text-[27px] md:text-[36px]">Pay {money(o.total_minor, o.currency)}</h1>
      {failed && <div className="mt-4"><Notice tone="danger" title="Payment didn’t go through">You haven’t been charged. Try again or use another method.</Notice></div>}
      {o.provider === "sandbox" ? (
        <><p className="mt-2 text-muted">This is the test gateway. Choose what should happen.</p>
          <div className="mt-6 grid gap-3">{([["success", "Simulate successful payment", "primary"], ["failure", "Simulate declined payment", "secondary"]] as const).map(([v, l, k]) => <form key={v} action={simulatePayment}><input type="hidden" name="order" value={o.id} /><input type="hidden" name="outcome" value={v} /><Submit variant={k} className="w-full">{l}</Submit></form>)}</div></>
      ) : <RazorpayButton orderId={o.id} keyId={env().RAZORPAY_KEY_ID!} providerOrderId={o.provider_order_id} amount={o.total_minor} currency={o.currency} email={user.email ?? ""} />}
    </div>
  );
}
