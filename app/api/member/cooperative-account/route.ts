// Older clients used this URL for shared transfer details. Never return a merchant account here.
export function GET() {
  return Response.json({ account: null }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
