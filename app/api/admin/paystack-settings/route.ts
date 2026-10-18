import {NextResponse} from 'next/server'
export async function GET(){return NextResponse.json({error:'Platform payment credentials are managed in deployment environment variables.'},{status:410})}
export const POST=GET
