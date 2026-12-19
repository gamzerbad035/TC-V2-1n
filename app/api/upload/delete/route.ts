// Photos are detached by saving the edited product. Never accept a blob URL for deletion.
export function DELETE() {
  return Response.json(
    { error: "Remove photos in the product editor and save your changes." },
    { status: 410 },
  );
}
