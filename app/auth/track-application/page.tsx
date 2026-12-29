import {ApplicationTracker} from "@/components/auth/application-tracker";
export default function Page(){
  return <main className="grid min-h-dvh place-items-center bg-slate-50 p-4 text-[#092353]">
    <section className="w-full max-w-lg space-y-5 rounded-2xl border bg-white p-6 shadow-sm md:p-9">
      <a href="/" className="font-semibold text-blue-700">CoovantaOS</a>
      <h1 className="text-2xl font-semibold">Track application</h1>
      {process.env.VERCEL_ENV==="preview"?<p>Open the <a className="underline" href="https://coovantaos.com.ng/auth/track-application">main website</a> to check a saved application.</p>:<ApplicationTracker/>}
      <a className="block border-t pt-4 text-sm text-blue-700" href="/find-cooperative">Already registered? Sign in</a>
    </section>
  </main>
}
