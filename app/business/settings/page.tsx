import { requestTenant } from "@/lib/tenant-host";
import Link from "next/link";
import { redirect } from "next/navigation";
import { businessAccess } from "@/lib/business/server";
import { BusinessForm } from "@/components/business/forms";
import { Input } from "@/components/ui/input";

export const dynamic = "force-dynamic";
const panel = "rounded-xl border bg-card p-5 shadow-sm space-y-4";
import { Field } from "@/components/business/field";
export default async function Business() {
  const access = await businessAccess();
  if (!access) redirect("/business/login");
  const { db, org } = access;
  const standalone = (await requestTenant())?.kind === "business";
  const [profile, branches] = await Promise.all([
    db
      .from("business_profiles")
      .select("*")
      .eq("organization_id", org)
      .maybeSingle(),
    db
      .from("business_branches")
      .select("id,name,address")
      .eq("organization_id", org)
      .order("name"),
  ]);
  if (profile.error || branches.error) throw Error("Settings unavailable.");
  const p = profile.data;
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <header>
        <Link className="text-primary" href="/business">
          ← Dashboard
        </Link>
        <h1 className="text-3xl font-bold">Workspace settings</h1>
        <p>{p?.name || access.actor.organization.name}</p>
      </header>
      {p && standalone && (
        <details className={panel}>
          <summary>Cashier access</summary>
          <BusinessForm action="cashier" label="Save cashier access">
            <label>
              Cashier email
              <Input type="email" name="email" required />
            </label>
            <label>
              Assigned branch
              <select name="branch">
                <option value="">Revoke access</option>
                {branches.data?.map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          </BusinessForm>
        </details>
      )}
      {p && (
        <section className={panel}>
          <h2>Branches</h2>
          {branches.data?.map((b) => (
            <p key={b.id}>
              {b.name} · {b.address}
            </p>
          ))}
          <BusinessForm action="branch" label="Add branch">
            <Field name="name" title="Branch name" required />
            <Field name="address" title="Address" />
            <Field name="phone" title="Phone" />
          </BusinessForm>
        </section>
      )}
      <section className={panel}>
        <h2>Business profile</h2>
        <BusinessForm action="profile" label="Save profile">
          <Field
            name="name"
            title="Business name"
            value={p?.name ?? access.actor.organization.name}
            required
          />
          <label>
            Business category
            <select name="category" defaultValue={p?.category}>
              {[
                "Retail",
                "Supermarket",
                "Restaurant",
                "Pharmacy",
                "Fashion",
                "Services",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <Field name="phone" title="Phone" value={p?.phone} />
          <Field name="email" title="Email" type="email" value={p?.email} />
          <Field name="address" title="Address" value={p?.address} />
          <Field name="footer" title="Receipt footer" value={p?.footer} />
        </BusinessForm>
      </section>
    </main>
  );
}
