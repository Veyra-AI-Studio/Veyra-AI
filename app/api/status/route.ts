import { probe, endpoints } from "../../health.ts";
export const dynamic = "force-dynamic";
type Report = { services: Awaited<ReturnType<typeof probe>>[]; checked: number };
let recent: Report | undefined;
let pending: Promise<Report> | undefined;
export async function GET() {
  if (!recent || Date.now() - recent.checked > 60_000) {
    if (!pending) pending = Promise.all(endpoints.map(endpoint => probe(endpoint)))
      .then(services => (recent = { services, checked: Date.now() }))
      .finally(() => { pending = undefined; });
    await pending;
  }
  return Response.json(recent, { headers: { "Cache-Control": "public, max-age=60" } });
}
