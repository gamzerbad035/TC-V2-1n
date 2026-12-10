import { NextResponse } from "next/server";
import { businessAccess } from "@/lib/business/server";
import { z } from "zod";
const headers = { "Cache-Control": "private, no-store" };
const sale = z.object({
  org: z.string().uuid(),
  actor: z.string().uuid(),
  branch: z.string().uuid(),
  id: z.string().uuid(),
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        quantity: z.number().int().positive().max(1000000),
        price: z.number().finite().nonnegative(),
      }),
    )
    .min(1)
    .max(250),
  date: z.string().datetime(),
  amount: z.string().regex(/^\d+\.\d{2}$/),
});
export async function GET() {
  const ctx = await businessAccess();
  if (!ctx)
    return NextResponse.json(
      { error: "Business owner session required" },
      { status: 403, headers },
    );
  const [branches, profile] = await Promise.all([
    ctx.db
      .from("business_branches")
      .select("id,name")
      .eq("organization_id", ctx.org)
      .order("id"),
    ctx.db
      .from("business_profiles")
      .select("name")
      .eq("organization_id", ctx.org)
      .single(),
  ]);
  if (branches.error || profile.error)
    return NextResponse.json(
      { error: "Set up a business and branch first." },
      { status: 409, headers },
    );
  const products = [];
  for (let offset = 0; ; offset += 500) {
    const result = await ctx.db
      .from("business_products")
      .select("id,name,sku,barcode,price,kind")
      .eq("organization_id", ctx.org)
      .eq("archived", false)
      .order("id")
      .range(offset, offset + 499);
    if (result.error)
      return NextResponse.json(
        { error: "Catalogue unavailable" },
        { status: 503, headers },
      );
    products.push(...result.data);
    if (result.data.length < 500) break;
  }
  return NextResponse.json(
    {
      org: ctx.org,
      actor: ctx.actor.userId,
      name: profile.data.name,
      branches: branches.data,
      products,
      expires: Date.now() + 8 * 60 * 60 * 1000,
    },
    { headers },
  );
}
export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return NextResponse.json(
      { error: "Origin mismatch" },
      { status: 403, headers },
    );
  const input = sale.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return NextResponse.json(
      { error: "Invalid pending transaction" },
      { status: 400, headers },
    );
  const ctx = await businessAccess();
  const data = input.data;
  if (!ctx || ctx.org !== data.org || ctx.actor.userId !== data.actor)
    return NextResponse.json(
      { error: "Sign in with the original till account." },
      { status: 403, headers },
    );
  const result = await ctx.db.rpc("business_sync_cash", {
    p_org: ctx.org,
    p_actor: ctx.actor.userId,
    p_branch: data.branch,
    p_id: data.id,
    p_items: data.items,
    p_date: data.date,
    p_amount: data.amount,
  });
  if (result.error)
    return NextResponse.json(
      {
        error:
          result.error.code === "P0001"
            ? result.error.message
            : "Sale needs review. Original record retained.",
      },
      { status: 409, headers },
    );
  if (result.data?.error)
    return NextResponse.json(result.data, { status: 409, headers });
  return NextResponse.json({ id: data.id }, { headers });
}
