import { Input } from "@/components/ui/input";
export function Field({
  name,
  title,
  value = "",
  required = false,
  type = "text",
}: {
  name: string;
  title: string;
  value?: string;
  required?: boolean;
  type?: string;
}) {
  return (
    <label>
      {title}
      <Input
        name={name}
        defaultValue={value}
        required={required}
        type={type}
        step={type === "number" ? "any" : undefined}
      />
    </label>
  );
}
