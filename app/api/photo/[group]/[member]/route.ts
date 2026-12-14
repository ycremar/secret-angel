import type { NextRequest } from "next/server";
import { database } from "../../../../../lib/db";
import { identify, readGroup, RequestError } from "../../../../../lib/exchange";

export async function GET(request: NextRequest, context: { params: Promise<{ group: string; member: string }> }) {
  try {
    const { group, member } = await context.params;
    const exchange = await readGroup(group);
    if (!identify(exchange, request.headers.get("authorization"))) return new Response(null, { status: 401 });
    const db = await database();
    const photoId = request.nextUrl.searchParams.get("photo");
    const [photo] = photoId && photoId !== "legacy"
      ? await db.query<{ jpeg: Uint8Array }>(
        "SELECT jpeg FROM angel_gift_photos WHERE group_id = $1 AND member_id = $2 AND photo_id = $3", [group, member, photoId],
      )
      : await db.query<{ jpeg: Uint8Array }>(
        "SELECT jpeg FROM angel_photos WHERE group_id = $1 AND member_id = $2", [group, member],
      );
    if (!photo) return new Response(null, { status: 404 });
    return new Response(Uint8Array.from(photo.jpeg), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return new Response(null, { status: error instanceof RequestError ? error.status : 500 });
  }
}
