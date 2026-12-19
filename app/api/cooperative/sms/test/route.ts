// No alternate path to charge a cooperative or text arbitrary numbers.
export function POST() {
  return Response.json(
    { error: "Use the member SMS page to review recipients and units." },
    { status: 410 },
  );
}
