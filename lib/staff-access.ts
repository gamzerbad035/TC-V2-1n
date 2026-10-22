import { getStaffSession } from "@/lib/staff-auth";
import { staffCan, type StaffPermission } from "@/lib/staff-permissions";
import { NextResponse } from "next/server";
export async function staffAccess(permission: StaffPermission) {
  const session = await getStaffSession();
  if (!session)
    return {
      session: null,
      denied: NextResponse.json(
        { error: "Sign in to your staff account." },
        { status: 401 },
      ),
    };
  if (!staffCan(session.role, permission))
    return {
      session: null,
      denied: NextResponse.json(
        { error: "Your staff role does not permit this action." },
        { status: 403 },
      ),
    };
  return { session, denied: null };
}
