import { probe, endpoints } from "../../health";
export const dynamic = "force-dynamic";
export async function GET() {
  const services = await Promise.all(endpoints.map(endpoint => probe(endpoint)));
  return Response.json(
    { services, checked: Date.now() },
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
