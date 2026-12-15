// Only the verified billing pipeline may change paid terms. Access restrictions use the cooperative status endpoint.
export async function POST() {
  return Response.json(
    {
      error:
        "Manual subscription changes are retired. Payments are verified automatically.",
    },
    { status: 410 },
  );
}
