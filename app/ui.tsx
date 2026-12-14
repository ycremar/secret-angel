"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, CalendarDays, Camera, Check, Copy, Gift, Heart, KeyRound, Link2, RefreshCw, Shuffle, Sparkles, Star, Users, Wallet, X } from "lucide-react";
import { giftPhotoIds, MAX_GIFT_PHOTOS, type ExchangeView, type GiftPreferences, type Phase } from "../lib/model";

function forgetGroup(id: string) {
  localStorage.removeItem(tokenKey(id));
  localStorage.setItem(groupIndexKey, JSON.stringify(savedGroups().filter(group => group.id !== id)));
}

class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

type Action = Record<string, unknown>;
type Submit = (action: Action) => Promise<boolean>;
const tokenKey = (id: string) => "secret-angel:" + id;
const groupIndexKey = "secret-angel:groups";
type SavedGroup = Pick<ExchangeView, "id" | "name" | "deadline" | "phase"> & {
  role: "组织者" | "组员" | "已查看";
};

function savedGroups(): SavedGroup[] {
  try {
    const groups = JSON.parse(localStorage.getItem(groupIndexKey) ?? "[]");
    return Array.isArray(groups) ? groups : [];
  } catch {
    return [];
  }
}

function rememberGroup(group: ExchangeView) {
  const { id, name, deadline, phase, me } = group;
  const role = me ? (me.organizer ? "组织者" : "组员") : "已查看";
  const entry: SavedGroup = { id, name, deadline, phase, role };
  const others = savedGroups().filter(previous => previous.id !== id);
  localStorage.setItem(groupIndexKey, JSON.stringify([entry, ...others]));
}
const phases: { id: Phase; title: string }[] = [
  { id: "joining", title: "召集组员" }, { id: "exchange", title: "交换礼物" },
  { id: "review", title: "评分与猜测" }, { id: "revealed", title: "揭晓天使" },
];

async function api<T = { group: ExchangeView; token?: string }>(id?: string, token?: string, action?: Action) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (action) headers["Content-Type"] = "application/json";
  const response = await fetch("/api/exchange" + (id ? "?id=" + encodeURIComponent(id) : ""), {
    method: action ? "POST" : "GET", headers, cache: "no-store",
    body: action ? JSON.stringify({ ...action, id }) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new ApiError(data.error || "操作未完成，请重试。", response.status);
  return data as T;
}

function values(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "操作未完成，请重试。";
}

function Header({ children }: { children?: ReactNode }) {
  return <header className="site-header"><div className="container nav">
    <a href="/" className="brand"><span className="brand-icon"><Gift size={19} /></span>Secret Angel</a>
    {children}
  </div></header>;
}

function Footer() {
  return <footer className="site-footer"><div className="container footer-inner">
    <a href="/" className="brand"><Gift size={17} /> Secret Angel</a>
    <span>秘密礼物交换</span>
  </div></footer>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function Alert({ children }: { children: ReactNode }) {
  return children ? <p className="alert" role="alert">{children}</p> : null;
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  return <dialog ref={node => { if (node && !node.open) node.showModal(); }} onCancel={event => {
    event.preventDefault();
    close();
  }} aria-label={title}>
    <div className="dialog-inner">
      <div className="section-heading"><h2>{title}</h2><button type="button" className="icon-button" onClick={close} aria-label="关闭"><X size={20} /></button></div>
      {children}
    </div>
  </dialog>;
}

export function Home() {
  const [dialog, setDialog] = useState<"create" | "join">();
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<SavedGroup[]>([]);
  useEffect(() => {
    const load = () => setGroups(savedGroups());
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);
  const open = (type: "create" | "join") => { setError(""); setDialog(type); };
  async function create(event: FormEvent<HTMLFormElement>) {
    const input = values(event);
    setBusy(true);
    setError("");
    try {
      const { group, token } = await api(undefined, undefined, { ...input, action: "create" });
      if (token) localStorage.setItem(tokenKey(group.id), token);
      location.assign("/g/" + group.id);
    } catch (error) {
      setError(errorMessage(error));
      setBusy(false);
    }
  }
  function join(event: FormEvent<HTMLFormElement>) {
    const input = String(values(event).invite).trim();
    const match = input.match(/^(?:https?:\/\/[^/]+)?\/g\/([A-Za-z0-9_-]{12})\/?(?:[?#].*)?$/);
    const id = match?.[1] ?? input;
    if (/^[A-Za-z0-9_-]{12}$/.test(id)) location.assign("/g/" + id);
    else setError("请输入有效的邀请链接或小组代码。");
  }
  return <>
    <Header><div className="nav-actions">
      {groups.length > 0 && <a className="button text-button small" href="#my-groups">我的小组</a>}
      <button className="button outline small" onClick={() => open("join")}><Link2 size={16} /> 加入小组</button>
    </div></Header>
    <main>
      <section className="container hero">
        <div className="hero-copy">
          <p className="eyebrow"><Sparkles size={15} /> 和朋友玩一场秘密礼物交换</p>
          <h1>今年冬天，<br />送一份<span>秘密惊喜。</span></h1>
          <p className="hero-description">创建小组，邀请朋友，让抽签决定你是谁的秘密天使。等礼物都到了，再一起猜猜是谁送的。</p>
          <div className="hero-actions">
            <button className="button primary" onClick={() => open("create")}><Gift size={19} /> 创建小组 <ArrowRight size={17} /></button>
            <a className="button text-button" href="#how">怎么玩 <ArrowDown size={17} /></a>
          </div>
        </div>
        <div className="hero-art" role="img" aria-label="松枝和暖色灯光旁摆着用红色、绿色和牛皮纸包装的礼物" />
      </section>
      {groups.length > 0 && <section id="my-groups" className="container saved-groups">
        <h2>我的小组</h2>
        <ul className="saved-grid">{groups.map(group => <li key={group.id}>
          <a href={"/g/" + group.id}>
            <span className="step-icon green"><Gift size={19} /></span>
            <div><strong>{group.name}</strong><span className="fine muted">{group.role} · {phases.find(phase => phase.id === group.phase)?.title} · 截止 {group.deadline}</span></div>
            <ArrowRight size={17} />
          </a>
        </li>)}</ul>
      </section>}
      <section id="how" className="steps">
        <div className="container">
          <h2>礼物交换怎么玩</h2>
          <div className="step-grid">
            <article><div className="step-icon green"><Users size={23} /></div><h3>邀请朋友</h3><p>定好预算和截止日期，把链接分享给朋友。大家加入小组，填写自己的名字和礼物偏好。</p></article>
            <article><div className="step-icon red"><Shuffle size={23} /></div><h3>抽签送礼</h3><p>用应用随机抽签，或登记线下抽签结果。每个人都可以私下查看自己的送礼对象。</p></article>
            <article><div className="step-icon gold"><Sparkles size={23} /></div><h3>猜猜是谁送的</h3><p>晒出收到的礼物，留言、打分，猜自己的秘密天使。组织者最后统一揭晓。</p></article>
          </div>
        </div>
      </section>
    </main>
    <Footer />
    {dialog === "create" && <Dialog title="创建礼物小组" close={() => setDialog(undefined)}>
      <form onSubmit={create} className="form">
        <Field label="小组名称"><input name="groupName" placeholder="例如 周末朋友的圣诞交换" maxLength={80} required /></Field>
        <Field label="活动说明（选填）"><textarea name="description" placeholder="写下送礼约定或今年的主题" maxLength={800} /></Field>
        <div className="form-grid">
          <Field label="礼物预算"><input name="budget" placeholder="例如 ¥150–200" maxLength={60} required /></Field>
          <Field label="送礼截止日期"><input name="deadline" type="date" required /></Field>
        </div>
        <fieldset><legend>抽签方式</legend>
          <label className="radio"><input type="radio" name="mode" value="online" checked={!offline} onChange={() => setOffline(false)} /><span>应用随机抽签</span></label>
          <label className="radio"><input type="radio" name="mode" value="offline" checked={offline} onChange={() => setOffline(true)} /><span>登记线下抽签结果</span></label>
        </fieldset>
        {offline && <RosterField />}
        <MemberFields showAddress={!offline} />
        <Alert>{error}</Alert>
        <button className="button primary" disabled={busy}>{busy ? "正在创建…" : "创建并加入"} <ArrowRight size={17} /></button>
      </form>
    </Dialog>}
    {dialog === "join" && <Dialog title="加入礼物小组" close={() => setDialog(undefined)}>
      <form onSubmit={join} className="form">
        <Field label="邀请链接或小组代码"><input name="invite" required placeholder="粘贴朋友分享的链接" /></Field>
        <Alert>{error}</Alert>
        <button className="button primary">打开小组 <ArrowRight size={17} /></button>
      </form>
    </Dialog>}
  </>;
}

function PreferenceFields({ preferences }: { preferences?: GiftPreferences }) {
  return <>
    <Field label="想收到的礼物方向（选填）"><textarea name="likes" defaultValue={preferences?.likes} maxLength={400} placeholder="例如 茶、桌游或实用的小物" /></Field>
    <Field label="希望避开的礼物（选填）"><textarea name="avoid" defaultValue={preferences?.avoid} maxLength={400} placeholder="例如 香薰，或含坚果的食物" /></Field>
  </>;
}

function RosterField() {
  return <Field label="其他组员名单（选填，每行一人）">
    <textarea name="roster" maxLength={4100} placeholder={"小林\n小陈"} />
  </Field>;
}

function AddressField({ address }: { address?: string }) {
  return <Field label="收件地址（选填）">
    <textarea name="address" autoComplete="street-address" defaultValue={address} maxLength={500} />
  </Field>;
}

function MemberFields({ showAddress, hideName = false }: { showAddress: boolean; hideName?: boolean }) {
  return <>
    {!hideName && <Field label="你的名字"><input name="name" autoComplete="name" maxLength={40} required /></Field>}
    {showAddress && <AddressField />}
    <PreferenceFields />
  </>;
}

function CopyButton({ value, children, className = "button outline small" }: { value: string; children: ReactNode; className?: string }) {
  const [status, setStatus] = useState("");
  return <button type="button" className={className} onClick={async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("已复制");
    } catch {
      setStatus("复制失败");
    }
  }}>{status === "已复制" ? <Check size={16} /> : <Copy size={16} />}{status || children}</button>;
}

export function Group({ id }: { id: string }) {
  const [group, setGroup] = useState<ExchangeView>();
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [slot, setSlot] = useState("");
  const [joinMode, setJoinMode] = useState<"join" | "restore">("join");
  const [shareUrl, setShareUrl] = useState("");
  const refresh = useCallback(async (current: string) => {
    try {
      const result = await api(id, current);
      setGroup(result.group);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        forgetGroup(id);
        setGroup(undefined);
      }
      throw error;
    }
  }, [id]);
  useEffect(() => {
    const saved = localStorage.getItem(tokenKey(id)) ?? "";
    setToken(saved);
    setShareUrl(location.origin + "/g/" + id);
    refresh(saved).catch(async error => {
      setError(errorMessage(error));
      if (saved && error instanceof ApiError && error.status === 401) {
        setToken("");
        await refresh("").catch(() => {});
      }
    });
  }, [id, refresh]);
  const submit: Submit = async action => {
    setBusy(true);
    setError("");
    try {
      if (action.action === "delete") {
        await api<{ deleted: true }>(id, token, action);
        forgetGroup(id);
        location.assign("/#my-groups");
        return true;
      }
      const result = await api(id, token, action);
      setGroup(result.group);
      if (result.token) {
        setToken(result.token);
        localStorage.setItem(tokenKey(id), result.token);
        setCredentials(true);
      }
      return true;
    } catch (error) {
      setError(errorMessage(error));
      if (error instanceof ApiError && error.status === 404) {
        forgetGroup(id);
        setGroup(undefined);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return false;
    } finally {
      setBusy(false);
    }
  };
  async function restore(event: FormEvent<HTMLFormElement>) {
    const saved = String(values(event).token).trim();
    setBusy(true);
    setError("");
    try {
      await refresh(saved);
      localStorage.setItem(tokenKey(id), saved);
      setToken(saved);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (group) rememberGroup(group);
  }, [group]);
  const me = group?.me;
  return <>
    <Header><div className="nav-actions">
      <a href="/#my-groups" className="button text-button small">我的小组</a>
      {me && <button className="button outline small" onClick={() => setCredentials(true)}><KeyRound size={16} /> 个人通行码</button>}
    </div></Header>
    <main className="container group-page">
      <a href="/" className="back"><ArrowLeft size={16} /> 返回首页</a>
      <Alert>{error}</Alert>
      {!group && !error && <p role="status">正在加载礼物小组…</p>}
      {group && <>
        <div className="group-hero">
          <div><p className="eyebrow"><Gift size={16} /> {group.mode === "online" ? "线上抽签" : "线下抽签"}</p>
            <h1>{group.name}</h1>{group.description && <p className="group-description">{group.description}</p>}
            <div className="meta"><span><CalendarDays size={17} /> 截止 {group.deadline}</span><span><Wallet size={17} /> {group.budget}</span><span><Users size={17} /> {group.memberCount} 人</span></div>
          </div>
          {me && <CopyButton value={shareUrl}>复制邀请链接</CopyButton>}
        </div>
        {!me ? <section className="panel join-panel">
          <div className="section-heading"><h2>{joinMode === "join" ? "加入小组" : "恢复身份"}</h2>
            <button className="button text-button small" onClick={() => { setError(""); setJoinMode(joinMode === "join" ? "restore" : "join"); }}>{joinMode === "join" ? "已有通行码" : "返回加入"}</button>
          </div>
          {joinMode === "restore" ? <form className="form" onSubmit={restore}>
            <Field label="个人通行码"><input name="token" required spellCheck={false} autoComplete="off" /></Field><button className="button primary" disabled={busy}>进入小组</button>
          </form> : group.phase === "joining" ? <form className="form" onSubmit={event => void submit({ ...values(event), action: "join" })}>
            {group.availableSlots.length > 0 && <Field label="从名单认领你的名字">
              <select name="slot" value={slot} onChange={event => setSlot(event.target.value)}>
                <option value="">我的名字不在名单里</option>
                {group.availableSlots.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
            </Field>}
            <MemberFields showAddress={group.mode === "online"} hideName={Boolean(slot && group.availableSlots.some(person => person.id === slot))} /><button className="button primary" disabled={busy}>加入小组 <ArrowRight size={17} /></button>
          </form> : <p>小组已停止接受新成员。已有个人通行码的组员仍可进入。</p>}
        </section> : <Workspace group={group} token={token} submit={submit} busy={busy} refresh={() => {
          setError("");
          void refresh(token).catch(error => setError(errorMessage(error)));
        }} />}
        {me?.organizer && <div className="group-management">
          <button className="button outline small danger" disabled={busy} onClick={() => setConfirmDelete(true)}>删除小组</button>
        </div>}
      </>}
    </main>
    <Footer />
    {confirmDelete && group && <Dialog title="删除小组？" close={() => setConfirmDelete(false)}>
      <p>「{group.name}」及其组员资料、抽签结果、照片和评价会被永久删除。原邀请链接会失效。</p>
      <div className="dialog-actions">
        <button className="button outline" onClick={() => setConfirmDelete(false)}>取消</button>
        <button className="button danger-fill" disabled={busy} onClick={() => {
          setConfirmDelete(false);
          void submit({ action: "delete" });
        }}>永久删除</button>
      </div>
    </Dialog>}
    {credentials && me && <Dialog title="你的个人通行码" close={() => setCredentials(false)}>
      <p className="muted">请保存此通行码。换设备后，可通过邀请链接打开小组，再用它恢复你的身份。</p>
      <div className="credential"><code>{token}</code><CopyButton value={token}>复制</CopyButton></div>
      <button className="button text-button" onClick={() => {
        localStorage.removeItem(tokenKey(id));
        setCredentials(false);
        setToken("");
        setJoinMode("restore");
        void refresh("").catch(error => setError(errorMessage(error)));
      }}>退出当前设备</button>
    </Dialog>}
  </>;
}

function PersonSelect({ name, group, selected, required = false }: {
  name: string; group: ExchangeView; selected?: string; required?: boolean;
}) {
  return <select name={name} defaultValue={selected ?? ""} required={required}>
    <option value="" disabled>选择一位组员</option>
    {group.members.filter(person => person.id !== group.me?.id).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
  </select>;
}

function Workspace({ group, token, submit, busy, refresh }: {
  group: ExchangeView; token: string; submit: Submit; busy: boolean; refresh: () => void;
}) {
  const me = group.me!;
  const self = group.members.find(person => person.id === me.id)!;
  const exchange = group.phase !== "joining" || group.mode === "offline";
  const preparing = group.phase === "joining" || group.phase === "exchange";
  const delivered = group.members.filter(person => person.shipped && person.gift).length;
  const guessed = group.members.filter(person => person.guessed).length;
  const name = (id: string) => group.members.find(person => person.id === id)?.name;
  const [confirm, setConfirm] = useState<"draw" | "reveal">();
  const [editing, setEditing] = useState(false);
  const [removeSlot, setRemoveSlot] = useState<ExchangeView["members"][number]>();
  return <>
    <div className="progress-bar">
      <ol>{phases.map(phase => <li className={group.phase === phase.id ? "current" : ""} key={phase.id} aria-current={group.phase === phase.id ? "step" : undefined}>{phase.title}</li>)}</ol>
      <button className="icon-button" aria-label="刷新进度" onClick={refresh}><RefreshCw size={17} /></button>
    </div>
    {group.revealed && <section className="panel reveal">
      <p className="eyebrow"><Sparkles size={17} /> 揭晓时刻</p>
      <h2>谁是谁的秘密天使</h2>
      <ul className="reveal-grid">{group.revealed.map(pair => <li key={pair.giver}>
        <strong>{name(pair.giver)}</strong> <ArrowRight size={17} /> {name(pair.recipient)}
      </li>)}</ul>
      {me.guess && <p>{group.revealed.find(pair => pair.recipient === me.id)?.giver === me.guess ? "你猜对了！" : `你猜的是 ${name(me.guess)}。`}</p>}
    </section>}
    <div className="workspace-grid">
      <section className="panel">
        <div className="section-heading"><h2>我的送礼对象</h2><Gift size={20} /></div>
        {me.recipient ? <><strong className="recipient">{me.recipient.name}</strong>{group.mode === "online" && <p className={me.recipient.address ? "address" : "muted"}>{me.recipient.address || "对方尚未填写收件地址。"}</p>}</> :
          <p className="muted">{group.mode === "offline" ? "请选择你在线下抽到的组员。" : "组织者抽签后，你可以在这里查看送礼对象和对方填写的资料。"}</p>}
        {me.recipient && <dl className="gift-preferences">
          <dt>想收到的礼物方向</dt>
          <dd>{me.recipient.preferences?.likes || "未填写"}</dd>
          <dt>希望避开的礼物</dt>
          <dd>{me.recipient.preferences?.avoid || "未填写"}</dd>
        </dl>}
        {group.mode === "offline" && <form className="inline-form" key={me.recipient?.id ?? "unset"} onSubmit={event => void submit({ ...values(event), action: "recipient" })}>
          <Field label="线下抽签结果"><PersonSelect name="recipient" group={group} selected={me.recipient?.id} required /></Field>
          <button className="button outline small" disabled={busy}>保存</button>
        </form>}
        {group.mode === "offline" && group.phase === "revealed" && <p className="muted fine">揭晓页面保留揭晓当时的结果。</p>}
        {exchange && preparing && <button className="button outline small" disabled={busy} onClick={() => void submit({ action: "shipped", shipped: !self.shipped })}>{self.shipped ? "取消已送出标记" : "标记已送出"}</button>}
        {self.shipped && <p className="fine status"><Check size={15} /> 已送出礼物</p>}
        <details className="address-editor"><summary>编辑我的礼物偏好</summary>
          <form className="form" onSubmit={async event => {
            const form = event.currentTarget;
            if (await submit({ ...values(event), action: "preferences" })) {
              form.closest("details")?.removeAttribute("open");
            }
          }}>
            <PreferenceFields preferences={me.preferences} />
            <button className="button outline small" disabled={busy}>保存礼物偏好</button>
          </form>
        </details>
        {group.mode === "online" && <details className="address-editor"><summary>编辑我的收件地址</summary>
          <form className="form" key={me.address} onSubmit={event => void submit({ ...values(event), action: "profile" })}>
            <AddressField address={me.address} />
            <button className="button outline small" disabled={busy}>保存地址</button>
          </form>
        </details>}
      </section>
      <section className="panel">
        <div className="section-heading"><h2>组员</h2><span className="pill">{group.memberCount} 人</span></div>
        <ul className="member-list">{group.members.map(person => <li key={person.id}>
          <span className="avatar">{Array.from(person.name)[0]}</span>
          <strong>{person.name}{person.id === me.id && <small>你</small>}</strong>
          <span className="fine muted">{!person.joined ? "待认领" : group.phase === "review" || group.phase === "revealed" ? (person.guessed ? "已猜测" : "待猜测") : person.gift && person.shipped ? "已送出和收礼" : person.gift ? "已收礼" : person.shipped ? "已送出" : "已加入"}</span>
          {me.organizer && !person.joined && <button className="button outline small danger" disabled={busy} aria-label={`移除 ${person.name}`} onClick={() => setRemoveSlot(person)}>移除</button>}
        </li>)}</ul>
        {me.organizer && group.mode === "offline" && group.phase === "joining" && <details className="address-editor">
          <summary>添加组员名单</summary>
          <form className="form" onSubmit={async event => {
            const form = event.currentTarget;
            const input = values(event);
            if (String(input.roster).trim() && await submit({ ...input, action: "addRoster" })) form.reset();
          }}>
            <RosterField />
            <button className="button outline small" disabled={busy}>添加到名单</button>
          </form>
        </details>}
        {me.organizer && <div className="organizer">
          {group.mode === "online" && group.phase === "joining" && <button className="button primary small" disabled={busy || group.memberCount < 2} onClick={() => setConfirm("draw")}><Shuffle size={16} /> 开始抽签</button>}
          {exchange && preparing && <><p className="fine muted">{delivered} / {group.memberCount} 位组员已送出并收到礼物</p>
            <button className="button primary small" disabled={busy || group.memberCount < 2 || delivered !== group.memberCount} onClick={() => void submit({ action: "review" })}>开始复盘 <ArrowRight size={16} /></button></>}
          {group.phase === "review" && <><p className="fine muted">{guessed} / {group.memberCount} 位组员已提交猜测</p>
            <button className="button primary small" disabled={busy || guessed !== group.memberCount} onClick={() => setConfirm("reveal")}><Sparkles size={16} /> 揭晓秘密天使</button></>}
        </div>}
      </section>
    </div>
    {exchange && <section className="panel received">
      <div className="section-heading"><h2>我收到的礼物</h2><Camera size={20} /></div>
      {self.gift && !editing ? <><p className="status"><Check size={16} /> 已登记收到礼物</p><button className="button outline small" onClick={() => setEditing(true)}>编辑礼物记录</button></> :
        <GiftForm group={group} token={token} submit={submit} busy={busy} saved={() => setEditing(false)} />}
    </section>}
    {group.phase === "review" && <section className="panel">
      <div className="section-heading"><h2>猜猜你的秘密天使</h2><Sparkles size={20} /></div>
      <form className="inline-form" key={me.guess ?? "unset"} onSubmit={event => void submit({ ...values(event), action: "guess" })}>
        <Field label="你觉得是谁送给你的？"><PersonSelect name="guess" group={group} selected={me.guess} required /></Field>
        <button className="button primary small" disabled={busy}>{me.guess ? "更新猜测" : "提交猜测"}</button>
      </form>
      {me.guess && <p className="status fine"><Check size={15} /> 已提交猜测</p>}
    </section>}
    {exchange && <section className="gallery">
      <div className="section-heading"><h2>礼物相册</h2><Heart size={21} /></div>
      {group.members.some(person => person.gift) ? <div className="gallery-grid">
        {group.members.filter(person => person.gift).map(person => <GiftCard key={person.id} person={person} group={group} token={token} busy={busy} submit={submit} />)}
      </div> : <p className="muted">组员登记收礼后，礼物照片和留言会出现在这里。</p>}
    </section>}
    {removeSlot && <Dialog title="移除名单中的组员？" close={() => setRemoveSlot(undefined)}>
      <p>「{removeSlot.name}」还未认领。如果有人已登记抽到这位组员，对应的登记会被清空。</p>
      <div className="dialog-actions">
        <button className="button outline" onClick={() => setRemoveSlot(undefined)}>取消</button>
        <button className="button danger-fill" disabled={busy} onClick={() => {
          void submit({ action: "removeRoster", slot: removeSlot.id });
          setRemoveSlot(undefined);
        }}>确认移除</button>
      </div>
    </Dialog>}
    {confirm && <Dialog title={confirm === "draw" ? "开始抽签？" : "揭晓秘密天使？"} close={() => setConfirm(undefined)}>
      <p>{confirm === "draw" ? "抽签会为每位组员分配一位送礼对象，并关闭新成员加入。" : "揭晓后，组员将看到完整的送礼配对和礼物评分。"}</p>
      <button className="button primary" disabled={busy} onClick={async () => {
        const action = confirm;
        setConfirm(undefined);
        await submit({ action });
      }}>确认{confirm === "draw" ? "抽签" : "揭晓"}</button>
    </Dialog>}
  </>;
}

async function preparePhoto(file: File, budget: number) {
  if (file.size > 25_000_000) throw new Error("请选择 25 MB 以内的照片。");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("无法读取这张照片，请尝试 JPEG、PNG 或 WebP。"); });
  try {
    const canvas = document.createElement("canvas");

    const context = canvas.getContext("2d");
    if (!context) throw new Error("无法处理照片。");
    for (const size of [1280, 960, 720, 540, 400]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/jpeg", 0.78).split(",")[1];
      if (encoded.length <= budget) return encoded;
    }
    throw new Error("照片压缩后仍然太大，请换一张较小的照片。");
  } finally {
    bitmap.close();
  }
}

function GiftForm({ group, token, submit, busy, saved }: { group: ExchangeView; token: string; submit: Submit; busy: boolean; saved: () => void }) {
  const self = group.members.find(person => person.id === group.me?.id)!;
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState(false);
  const existing = giftPhotoIds(self.gift);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const files = form.getAll("file").filter((file): file is File => file instanceof File && file.size > 0);
    const removePhotos = form.getAll("removePhotos");
    if (existing.length - removePhotos.length + files.length > MAX_GIFT_PHOTOS) {
      setError(`每份礼物最多可上传 ${MAX_GIFT_PHOTOS} 张照片。`);
      return;
    }
    setProcessing(true);
    setError("");
    try {
      const photos: string[] = [];
      for (const file of files) {
        photos.push(await preparePhoto(file, Math.floor(1_350_000 / files.length)));
      }
      if (await submit({ caption: form.get("caption"), photos, removePhotos, action: "gift" })) saved();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setProcessing(false);
    }
  }
  return <form className="form" onSubmit={save}>
    <Field label="礼物照片（选填）"><input type="file" name="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif" /></Field>
    <p className="fine muted">最多 {MAX_GIFT_PHOTOS} 张。新照片会追加到现有照片后面。</p>
    {self.gift && existing.length > 0 && <div className="gift-photo-grid">
      {existing.map((photoId, index) => <div key={photoId}>
        <PrivatePhoto id={group.id} member={self.id} photoId={photoId} version={self.gift!.version} token={token} alt={`现有照片 ${index + 1}`} />
        <label className="radio"><input name="removePhotos" type="checkbox" value={photoId} /> 移除照片 {index + 1}</label>
      </div>)}
    </div>}
    <Field label="礼物说明（选填）"><textarea name="caption" defaultValue={self.gift?.caption} maxLength={400} placeholder="和大家分享你收到了什么" /></Field>
    <Alert>{error}</Alert>
    <button className="button primary small" disabled={busy || processing}>{processing ? "正在保存…" : self.gift ? "保存礼物记录" : "登记已收到"}</button>
  </form>;
}

function PrivatePhoto({ id, member, photoId, version, token, alt }: { id: string; member: string; photoId: string; version: number; token: string; alt: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    fetch(`/api/photo/${id}/${member}?photo=${photoId}&v=${version}`, {
      headers: { Authorization: "Bearer " + token }, signal: controller.signal,
    }).then(response => {
      if (!response.ok) throw new Error("Photo");
      return response.blob();
    }).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    }).catch(() => {});
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, member, photoId, version, token]);
  return src ? <img className="gift-photo" src={src} alt={alt} /> : <div className="photo-placeholder"><Camera size={26} /></div>;
}

function GiftCard({ person, group, token, busy, submit }: {
  person: ExchangeView["members"][number]; group: ExchangeView; token: string; busy: boolean; submit: Submit;
}) {
  const gift = person.gift!;
  const photos = giftPhotoIds(gift);
  const reactions = group.reactions.filter(reaction => reaction.gift === person.id);
  const mine = reactions.find(reaction => reaction.author === group.me?.id);
  const scores = reactions.flatMap(reaction => reaction.score === undefined ? [] : [reaction.score]);
  const [score, setScore] = useState(mine?.score ?? 0);
  return <article className="gift-card">
    {photos.length ? <div className="gift-photo-grid">
      {photos.map((photoId, index) => <PrivatePhoto key={photoId} id={group.id} member={person.id} photoId={photoId} version={gift.version} token={token} alt={`${person.name}收到的礼物 · 照片 ${index + 1}`} />)}
    </div> :
      <div className="photo-placeholder"><Gift size={28} /></div>}
    <div className="gift-content">
      <h3>{person.name}收到的礼物</h3>
      {gift.caption && <p className="address">{gift.caption}</p>}
      {group.phase === "revealed" && scores.length > 0 && <p className="score"><Star size={17} fill="currentColor" /> {(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)} · {scores.length} 人评分</p>}
      {reactions.some(reaction => reaction.comment) && <ul className="comments">{reactions.filter(reaction => reaction.comment).map(reaction => <li key={reaction.author}>
        <strong>{group.members.find(member => member.id === reaction.author)?.name}</strong> {reaction.comment}
      </li>)}</ul>}
      <form className="form" onSubmit={event => {
        const input = values(event);
        void submit({ action: "react", gift: person.id, comment: input.comment, score: group.phase === "review" && score ? score : undefined });
      }}>
        {group.phase === "review" && <fieldset><legend>给礼物打分</legend><div className="stars">
          {[1, 2, 3, 4, 5].map(number => <button key={number} type="button" className="icon-button" aria-label={number + " 星"} aria-pressed={number === score} onClick={() => setScore(number)}>
            <Star size={22} fill={number <= score ? "currentColor" : "none"} />
          </button>)}
        </div></fieldset>}
        <Field label="留言"><input name="comment" placeholder="写下你的感想" defaultValue={mine?.comment} maxLength={300} /></Field>
        <button className="button outline small" disabled={busy}>{group.phase === "review" ? "保存评价" : "保存留言"}</button>
      </form>
    </div>
  </article>;
}
