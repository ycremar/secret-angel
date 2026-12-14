import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { type Exchange, type Member, giftPhotoIds, MAX_GIFT_PHOTOS, view } from "./model";
import { database } from "./db";

type Input = Record<string, unknown>;

export class RequestError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function requireCondition(condition: unknown, message: string, status?: number): asserts condition {
  if (!condition) throw new RequestError(message, status);
}

function field(input: Input, key: string, max: number, required = true) {
  const value = typeof input[key] === "string" ? input[key].trim() : "";
  requireCondition(value.length <= max, "有一项内容超出了长度限制。");
  requireCondition(!required || value, "请填写所有必填项。");
  return value;
}

export function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function identify(exchange: Exchange, authorization: string | null) {
  if (!authorization || !/^Bearer [A-Za-z0-9_-]{32}$/.test(authorization)) return;
  const tokenHash = hash(authorization.slice(7));
  return exchange.members.find(member => member.tokenHash === tokenHash);
}

function giftPreferences(input: Input) {
  return { likes: field(input, "likes", 400, false), avoid: field(input, "avoid", 400, false) };
}

function addRoster(input: Input, members: Member[]) {
  const entries = field(input, "roster", 4100, false).split(/\r?\n/).map(name => name.trim()).filter(Boolean);
  requireCondition(members.length + entries.length <= 100, "小组最多 100 人。");
  const names = new Set(members.map(member => member.name.toLowerCase()));
  for (const name of entries) {
    requireCondition(name.length <= 40, "组员名字不能超过 40 个字符。");
    requireCondition(!names.has(name.toLowerCase()), `「${name}」已在名单里，请给重名组员加上昵称。`);
    names.add(name.toLowerCase());
    members.push({ id: randomUUID(), name, address: "", tokenHash: "", shipped: false });
  }
}

function register(input: Input, members: Member[], mode: Exchange["mode"], reserved?: Member) {
  const token = randomBytes(24).toString("base64url");
  const name = reserved?.name ?? field(input, "name", 40);
  const address = mode === "online" ? field(input, "address", 500, false) : "";
  const preferences = giftPreferences(input);
  if (reserved) {
    Object.assign(reserved, { address, preferences, tokenHash: hash(token) });
    return { member: reserved, token };
  }
  requireCondition(members.length < 100, "小组已满。");
  requireCondition(!members.some(person => person.name.toLowerCase() === name.toLowerCase()), "这个名字已在名单里。请从名单认领自己的名字，或填写不同的昵称。");
  const member: Member = {
    id: randomUUID(), name, address, tokenHash: hash(token), shipped: false, preferences,
  };
  members.push(member);
  return { member, token };
}

export async function readGroup(id: string) {
  const db = await database();
  const [row] = await db.query<{ state: Exchange }>("SELECT state FROM angel_groups WHERE id = $1", [id]);
  requireCondition(row, "找不到这个礼物小组。", 404);
  return row.state;
}

export async function createGroup(input: Input) {
  const name = field(input, "groupName", 80);
  const description = field(input, "description", 800, false);
  const budget = field(input, "budget", 60);
  const deadline = field(input, "deadline", 10);
  const date = new Date(deadline + "T00:00:00Z");
  requireCondition(/^\d{4}-\d{2}-\d{2}$/.test(deadline) && Number.isFinite(+date) && date.toISOString().slice(0, 10) === deadline, "请选择有效的送礼截止日期。");
  requireCondition(input.mode === "online" || input.mode === "offline", "请选择抽签方式。");
  const members: Member[] = [];
  const { member, token } = register(input, members, input.mode);
  if (input.mode === "offline") addRoster(input, members);
  const exchange: Exchange = {
    id: randomBytes(9).toString("base64url"), name, description, budget, deadline,
    mode: input.mode, phase: "joining", organizer: member.id, members, reactions: [],
  };
  const db = await database();
  await db.query("INSERT INTO angel_groups (id, state) VALUES ($1, $2::text::jsonb)", [exchange.id, JSON.stringify(exchange)]);
  return { group: view(exchange, member), token };
}

const canExchange = (group: Exchange) => group.phase !== "joining" || group.mode === "offline";

function choose(group: Exchange, member: Member, input: Input, key: string) {
  const id = field(input, key, 36);
  requireCondition(id !== member.id && group.members.some(person => person.id === id), "请选择另一位组员。");
  return id;
}

function draw(group: Exchange) {
  const recipients = group.members.map(person => person.id);
  do {
    for (let index = recipients.length - 1; index > 0; index--) {
      const other = randomInt(index + 1);
      [recipients[index], recipients[other]] = [recipients[other], recipients[index]];
    }
  } while (group.members.some((member, index) => member.id === recipients[index]));
  group.members.forEach((member, index) => { member.recipient = recipients[index]; });
  group.phase = "exchange";
}

function assigned(group: Exchange) {
  const recipients = new Set(group.members.map(person => person.recipient));
  return !recipients.has(undefined) && recipients.size === group.members.length;
}

function jpeg(input: unknown) {
  requireCondition(typeof input === "string" && input.length <= 1_400_000 && /^[A-Za-z0-9+/]+={0,2}$/.test(input), "照片过大或格式无效。");
  const bytes = Buffer.from(input, "base64");
  requireCondition(bytes.length >= 4 && bytes[0] === 255 && bytes[1] === 216 &&
    bytes[bytes.length - 2] === 255 && bytes[bytes.length - 1] === 217, "请上传有效的 JPEG 照片。");
  return bytes;
}

export async function updateGroup(id: string, input: Input, authorization: string | null) {
  const db = await database();
  return db.transaction(async tx => {
    const [row] = await tx.query<{ state: Exchange }>("SELECT state FROM angel_groups WHERE id = $1 FOR UPDATE", [id]);
    requireCondition(row, "找不到这个礼物小组。", 404);
    const group = row.state;
    const action = input.action;
    const authenticated = identify(group, authorization);
    let member = authenticated;
    let token: string | undefined;
    if (action === "join") {
      requireCondition(!member, "你已经加入这个小组。");
      requireCondition(group.phase === "joining", "这个小组已经停止接受新成员。");
      const slot = field(input, "slot", 36, false);
      const reserved = group.members.find(person => person.id === slot && !person.tokenHash);
      if (slot) requireCondition(group.mode === "offline" && reserved, "这个名字已被认领或移出名单。请刷新后重试。", 409);
      ({ member, token } = register(input, group.members, group.mode, reserved));
    } else {
      const member = authenticated;
      requireCondition(member, "请输入有效的个人通行码。", 401);
      const organizer = member.id === group.organizer;
      switch (action) {
        case "delete":
          requireCondition(organizer, "只有组织者可以删除小组。", 403);
          await tx.query("DELETE FROM angel_groups WHERE id = $1", [id]);
          return { deleted: true };
        case "preferences":
          member.preferences = giftPreferences(input);
          break;
        case "addRoster":
          requireCondition(organizer, "只有组织者可以管理名单。", 403);
          requireCondition(group.mode === "offline" && group.phase === "joining", "只有尚未开始复盘的线下抽签小组可以添加名单。");
          addRoster(input, group.members);
          break;
        case "removeRoster": {
          requireCondition(organizer, "只有组织者可以管理名单。", 403);
          const target = field(input, "slot", 36);
          requireCondition(group.mode === "offline" && group.phase === "joining" &&
            group.members.some(person => person.id === target && !person.tokenHash), "只能移除尚未认领的名单。");
          group.members = group.members.filter(person => person.id !== target);
          for (const person of group.members) {
            if (person.recipient === target) delete person.recipient;
          }
          break;
        }
        case "draw":
          requireCondition(organizer, "只有组织者可以抽签。", 403);
          requireCondition(group.mode === "online" && group.phase === "joining" && group.members.length >= 2, "需要至少两位组员才能开始线上抽签。");
          draw(group);
          break;
        case "profile":
          requireCondition(group.mode === "online", "线下抽签小组无需登记收件地址。");
          member.address = field(input, "address", 500, false);
          break;
        case "recipient":
          requireCondition(group.mode === "offline", "这个小组使用线上抽签。");
          member.recipient = choose(group, member, input, "recipient");
          break;
        case "shipped":
          requireCondition(canExchange(group) && (group.phase === "joining" || group.phase === "exchange"), "当前阶段无法更新寄送状态。");
          member.shipped = input.shipped === true;
          break;
        case "gift": {
          requireCondition(canExchange(group), "抽签后可以登记礼物。");
          const existing = giftPhotoIds(member.gift);
          const removals = input.removePhotos ?? [];
          const uploads = input.photos ?? [];
          requireCondition(Array.isArray(removals) && removals.length <= MAX_GIFT_PHOTOS &&
            removals.every(photo => typeof photo === "string"), "要移除的照片格式无效。");
          requireCondition(Array.isArray(uploads) && uploads.length <= MAX_GIFT_PHOTOS, "上传的照片格式或数量无效。");
          const removeLegacy = input.removePhoto === true || removals.includes("legacy");
          const photo = Boolean(input.photo || (!removeLegacy && member.gift?.photo));
          const photos = (member.gift?.photos ?? []).filter(photoId => !removals.includes(photoId));
          requireCondition(Number(photo) + photos.length + uploads.length <= MAX_GIFT_PHOTOS, "每份礼物最多可上传 5 张照片。");
          const newJpegs = uploads.map(jpeg);
          if (input.photo) {
            await tx.query(
              "INSERT INTO angel_photos (group_id, member_id, jpeg) VALUES ($1, $2, $3) ON CONFLICT (group_id, member_id) DO UPDATE SET jpeg = EXCLUDED.jpeg",
              [id, member.id, jpeg(input.photo)],
            );
          } else if (removeLegacy) {
            await tx.query("DELETE FROM angel_photos WHERE group_id = $1 AND member_id = $2", [id, member.id]);
          }
          for (const photoId of existing) {
            if (photoId === "legacy" || !removals.includes(photoId)) continue;
            await tx.query("DELETE FROM angel_gift_photos WHERE group_id = $1 AND member_id = $2 AND photo_id = $3", [id, member.id, photoId]);
          }
          for (const bytes of newJpegs) {
            const photoId = randomUUID();
            await tx.query("INSERT INTO angel_gift_photos (group_id, member_id, photo_id, jpeg) VALUES ($1, $2, $3, $4)", [id, member.id, photoId, bytes]);
            photos.push(photoId);
          }
          member.gift = { caption: field(input, "caption", 400, false), photo, photos, version: (member.gift?.version ?? 0) + 1 };
          break;
        }
        case "react": {
          const gift = field(input, "gift", 36);
          requireCondition(group.members.some(person => person.id === gift && person.gift), "找不到这份礼物。");
          const existing = group.reactions.find(reaction => reaction.author === member.id && reaction.gift === gift);
          const reaction = existing ?? { author: member.id, gift };
          if (input.comment !== undefined) reaction.comment = field(input, "comment", 300, false);
          if (input.score !== undefined) {
            requireCondition(group.phase === "review", "当前阶段无法打分。");
            requireCondition(typeof input.score === "number" && Number.isInteger(input.score) && input.score >= 1 && input.score <= 5, "请选择 1 到 5 星。");
            reaction.score = input.score;
          }
          if (!existing) group.reactions.push(reaction);
          break;
        }
        case "review":
          requireCondition(organizer, "只有组织者可以开始复盘。", 403);
          requireCondition(canExchange(group) && (group.phase === "joining" || group.phase === "exchange"), "当前阶段无法开始复盘。");
          requireCondition(group.members.length >= 2 && group.members.every(person => person.shipped && person.gift), "请等所有组员标记已送出和已收到礼物。");
          requireCondition(assigned(group), "线下抽签记录尚未齐全，或有收礼人重复。请组员各自核对后再试。");
          group.phase = "review";
          break;
        case "guess":
          requireCondition(group.phase === "review", "复盘开始后可以猜测。");
          member.guess = choose(group, member, input, "guess");
          break;
        case "reveal":
          requireCondition(organizer, "只有组织者可以揭晓。", 403);
          requireCondition(group.phase === "review" && group.members.every(person => person.guess), "请等所有组员提交猜测。");
          requireCondition(assigned(group), "线下抽签记录尚未齐全，或有收礼人重复。请组员各自核对后再试。");
          group.revealed = group.members.map(person => ({ giver: person.id, recipient: person.recipient! }));
          group.phase = "revealed";
          break;
        default:
          throw new RequestError("无法识别这个操作。");
      }
    }
    await tx.query("UPDATE angel_groups SET state = $2::text::jsonb WHERE id = $1", [id, JSON.stringify(group)]);
    return { group: view(group, member), token };
  });
}
