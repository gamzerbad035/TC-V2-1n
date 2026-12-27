import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { cooperativePortalUrl } from "@/lib/cooperative-portal-url";
import { moneyInput } from "@/lib/cooperative-wallet";
import {
  start,
  verify,
  validGateway,
  parseKeys,
} from "@/lib/collections/provider";
import {
  identify,
  liveAllowed,
  reply,
  sameOrigin,
} from "@/lib/collections/access";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const a = await identify(params.get("scope"));
  if (!a) return reply({ error: "Sign in to use checkout." }, 403);
  const db = createAdminClient();
  const permitted = a.test || (await liveAllowed(a.org));
  const { data, error } = await db
    .from("collection_connections")
    .select("id,gateway,environment,enabled,retired_at")
    .eq("organization_id", a.org)
    .eq("environment", a.test ? "sandbox" : "live");
  if (error || !data) return reply({ error: "Connections unavailable." }, 503);
  const options = permitted
    ? data
        .filter((c) => !c.retired_at && (a.test || c.enabled))
        .map((c) => ({
          id: c.id,
          gateway: c.gateway,
          environment: c.environment,
        }))
    : [];
  const page = Math.max(
    0,
    Math.min(10000, parseInt(params.get("page") || "0") || 0),
  );
  let pending = db
    .from("collection_checkouts")
    .select("reference,amount,created_at,connection_id")
    .eq("organization_id", a.org)
    .eq("actor_id", a.actor)
    .is("verified_at", null);
  pending = a.member
    ? pending.eq("member_id", a.member)
    : pending.is("member_id", null);
  const result = data.length
    ? await pending
        .in(
          "connection_id",
          data.map((c) => c.id),
        )
        .order("created_at", { ascending: false })
        .range(page * 5, page * 5 + 5)
    : { data: [], error: null };
  if (result.error)
    return reply({ error: "Payment history unavailable." }, 503);
  return reply({
    options,
    more: (result.data?.length || 0) > 5,
    pending: result.data
      ?.slice(0, 5)
      .map((p) => ({
        ...p,
        gateway: data.find((c) => c.id === p.connection_id)?.gateway,
      })),
  });
}
export async function POST(req: Request) {
  if (!sameOrigin(req))
    return reply(
      { error: "Use the checkout on your cooperative website." },
      403,
    );
  const body = await req.json().catch(() => null);
  const a = await identify(body?.scope);
  if (!a) return reply({ error: "Sign in to use checkout." }, 403);
  const db = createAdminClient(),
    org = a.org;
  const checking = body.action === "verify";
  try {
    if (!a.test && !(await liveAllowed(org)))
      return reply(
        {
          error:
            "Live deposits require verification and a live wallet. Contact your cooperative.",
        },
        403,
      );
    let intent;
    if (checking) {
      if (!/^CV[A-F0-9]{32}$/.test(body.reference))
        return reply({ error: "Invalid reference." }, 400);
      let q = db
        .from("collection_checkouts")
        .select("reference,connection_id,amount,external_reference,verified_at")
        .eq("organization_id", org)
        .eq("actor_id", a.actor)
        .eq("reference", body.reference);
      q = a.member ? q.eq("member_id", a.member) : q.is("member_id", null);
      const r = await q.maybeSingle();
      if (r.error || !r.data)
        return reply({ error: "Checkout unavailable for this account." }, 404);
      intent = r.data;
    } else if (body.action !== "start" || !body.connection)
      return reply({ error: "Choose a provider." }, 400);
    const { data: c, error } = await db
      .from("collection_connections")
      .select("id,gateway,environment,enabled,retired_at")
      .eq("organization_id", org)
      .eq("id", intent?.connection_id || body.connection)
      .eq("environment", a.test ? "sandbox" : "live")
      .maybeSingle();
    if (
      error ||
      !c ||
      !validGateway(c.gateway) ||
      (!checking && (c.retired_at || (!a.test && !c.enabled)))
    )
      return reply(
        { error: "This connection is unavailable. Refresh and try again." },
        409,
      );
    if (intent?.verified_at)
      return reply({
        message: a.test
          ? "Sandbox verification already completed."
          : "This payment was already credited.",
      });
    const keys = await db.rpc("collection_credentials", {
      p_org: org,
      p_connection: c.id,
    });
    if (keys.error) throw Error();
    const credentials = parseKeys(c.gateway, a.test, keys.data);
    if (checking && intent) {
      const claim = await db
        .from("collection_checkouts")
        .update({ last_check: new Date().toISOString() })
        .eq("organization_id", org)
        .eq("reference", intent.reference)
        .is("verified_at", null)
        .or(
          "last_check.is.null,last_check.lt." +
            new Date(Date.now() - 10000).toISOString(),
        )
        .select("reference")
        .maybeSingle();
      if (claim.error || !claim.data)
        return reply(
          { error: "Wait 10 seconds before checking again. Do not pay twice." },
          429,
        );
      const result = await verify(c, credentials, intent);
      const receipt = await db.rpc("settle_collection", {
        p_org: org,
        p_reference: intent.reference,
        p_connection: c.id,
        p_provider_id: result.providerId,
        p_amount: intent.amount,
        p_fee: result.fee,
      });
      if (receipt.error || !receipt.data) throw Error();
      return reply({
        message: a.test
          ? "Sandbox payment verified. No balance changed."
          : "Payment verified and wallet credited.",
      });
    }
    const amount = a.test ? 100 : moneyInput.parse(body.amount);
    if (amount < 100 || !a.email)
      return reply(
        { error: "A valid email and at least ₦100 are required." },
        400,
      );
    const reference = "CV" + randomUUID().replaceAll("-", "").toUpperCase();
    const callback = new URL(
      await cooperativePortalUrl(org, "/api/collections/return"),
    );
    callback.searchParams.set("scope", body.scope);
    callback.searchParams.set("checkout", reference);
    const prepared = await start(
      c,
      credentials,
      { amount, reference },
      a.email,
      a.name || "Cooperative",
      callback.href,
    );
    const saved = await db
      .from("collection_checkouts")
      .insert({
        organization_id: org,
        connection_id: c.id,
        actor_id: a.actor,
        member_id: a.member,
        reference,
        amount,
        external_reference: prepared.external || null,
      });
    if (saved.error) throw Error();
    return reply({ destination: prepared.destination, reference });
  } catch {
    return reply(
      {
        error: checking
          ? "Payment not confirmed. Keep your reference and check again before making another payment."
          : "Could not start checkout. Check the amount and provider settings.",
      },
      409,
    );
  }
}
