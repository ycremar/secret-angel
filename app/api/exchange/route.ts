import { NextRequest, NextResponse } from "next/server";
import { createGroup, identify, readGroup, RequestError, updateGroup } from "../../../lib/exchange";
import { DatabaseSetupError, databaseErrorCode } from "../../../lib/db";
import { view } from "../../../lib/model";

const headers = { "Cache-Control": "private, no-store" };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });

function errorResponse(error: unknown) {
  if (error instanceof RequestError) return json({ error: error.message }, error.status);
  const code = databaseErrorCode(error);
  console.error("Secret Angel request failed", { code: code ?? "EXCHANGE_ERROR" });
  if (error instanceof DatabaseSetupError || code === "42501") {
    const message = code === "DATABASE_URL_MISSING" || code === "DATABASE_URL_INVALID" || code === "ERR_INVALID_URL"
      ? "应用尚未配置有效的 Postgres 连接。请联系部署者检查数据库环境变量。"
      : code === "42501"
        ? "应用的数据库账号权限不足。请联系部署者检查数据库权限。"
        : "应用暂时无法连接数据库。请联系部署者检查连接配置和运行日志。";
    return json({ error: message }, 503);
  }
  return json({ error: "暂时无法连接到礼物小组，请稍后重试。" }, 500);
}

export async function GET(request: NextRequest) {
  try {
    const group = await readGroup(request.nextUrl.searchParams.get("id") ?? "");
    const authorization = request.headers.get("authorization");
    const member = identify(group, authorization);
    if (authorization && !member) throw new RequestError("个人通行码无效。", 401);
    return json({ group: view(group, member) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    if (raw.length > 1_450_000) throw new RequestError("照片过大。", 413);
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      throw new RequestError("请求格式不正确。");
    }
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new RequestError("请求格式不正确。");
    }
    if (input.action === "create") return json(await createGroup(input), 201);
    return json(await updateGroup(typeof input.id === "string" ? input.id : "", input, request.headers.get("authorization")));
  } catch (error) {
    return errorResponse(error);
  }
}
