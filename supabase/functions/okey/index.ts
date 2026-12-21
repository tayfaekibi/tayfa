// Okey ve 101 sunucusu: taşları dağıtır, çekme/açma/işleme/atma hamlelerini kurallara göre doğrular, puanı yazar.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as O from "../_shared/okey.js";
import * as AI from "../_shared/botai.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (msg: string, status = 400) => json({ hata: msg }, status);

function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (keys) {
    try { const o = JSON.parse(keys); return o.default ?? Object.values(o)[0]; } catch (_) { /* */ }
  }
  throw new Error("Sunucu anahtarı bulunamadı");
}
// Eşit olasılıklı rastgele sayı (0..n-1)
function rnd(n: number): number {
  const b = new Uint32Array(1);
  const lim = Math.floor(0x100000000 / n) * n;
  do { crypto.getRandomValues(b); } while (b[0] >= lim);
  return b[0] % n;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const R = { fail: (msg: string, status = 400) => ({ ok: false, hata: msg, status }) as any };
const label = (t: string) => (t === "F" ? "sahte okey" : `${O.COLOR_NAME[t[0] as "R"].toLocaleLowerCase("tr-TR")} ${t.slice(1)}`);

async function loadHands(db: any, g: any) {
  const [{ data: hs }, { data: dk }] = await Promise.all([
    db.from("king_hands").select("seat, cards").eq("game_id", g.id),
    db.from("okey_deck").select("tiles").eq("game_id", g.id).maybeSingle(),
  ]);
  return { hands: [0, 1, 2, 3].map((k) => [...((hs ?? []).find((h: any) => h.seat === k)?.cards ?? [])]), deck: [...(dk?.tiles ?? [])] };
}

async function step(db: any, g: any, uid: string, action: string, body: any, role = "member"): Promise<any> {
  const [{ data: mem }, loaded] = await Promise.all([
    db.from("members").select("user_id, display_name").eq("group_id", g.group_id).in("user_id", g.players),
    loadHands(db, g),
  ]);
  const nameOf = (id: string) => (AI.BOT_NAMES as any)[id] ?? mem?.find((m: any) => m.user_id === id)?.display_name ?? "Oyuncu";
  const first = (id: string) => nameOf(id).split(" ")[0];
  if (g.status !== "active") return R.fail("Oyun bitti");
  const st = g.state as any;
  const GN = st.variant === "101" ? "101" : "Okey";
  const seat = g.players.indexOf(uid);
  const notes: { to: string[]; title: string; body: string }[] = [];
  let system: string | null = null;
  let { hands, deck } = loaded;
  let dealt = false;
  const touched = new Set<number>();

  if (action === "deal") {
    if (st.phase !== "deal") return { ok: true, noop: true };
    ({ hands, deck } = O.dealHand(st, rnd)); dealt = true;
    notes.push({ to: [g.players[st.turn]], title: `${GN} · sıra sende`, body: `${st.hand}. el başladı, ilk taşı sen atacaksın` });
  } else if (action === "close") {
    if (g.created_by !== uid && role !== "admin") return R.fail("Masayı sadece açan kişi kapatabilir");
    g.status = "abandoned";
    system = `${nameOf(uid)} ${GN} masasını kapattı`;
  } else {
    if (st.phase === "deal") return R.fail("Taşlar dağıtılıyor, birazdan tekrar dene", 409);
    try {
      if (action === "draw") { O.applyDraw(st, seat, hands, deck, body.from === "side" ? "side" : "deck"); touched.add(seat); }
      else if (action === "open") { O.applyOpen(st, seat, hands, body.melds); touched.add(seat); st.last = { by: seat, opened: true }; }
      else if (action === "add") { O.applyAdd(st, seat, hands, Number(body.meld), body.tiles ?? [], body.where); touched.add(seat); }
      else if (action === "discard") {
        const r = O.applyDiscard(st, seat, hands, deck, String(body.tile || ""), st.variant === "okey" && Array.isArray(body.groups) ? body.groups : null);
        touched.add(seat);
        if (st.last?.note === "side") notes.push({ to: g.players.filter((p: string) => p !== uid), title: GN, body: `${first(uid)} yandan aldığı taşı kullanmadı, +101 ceza` });
        if (r.handDone) {
          const fin = r.finisher;
          const e = O.endHand(st, hands, r);
          const how = fin == null ? "Deste bitti, kimse bitiremedi" : `${first(g.players[fin])} bitirdi${r.okeyFinish ? " (okey attı!)" : ""}${r.pairs ? " (çiftten)" : ""}`;
          if (e.gameDone) {
            g.status = "finished";
            const wi = O.winnerSeat(st);
            g.winner = g.players[wi];
            const table = g.players.map((p: string, i: number) => `${first(p)} ${st.score[i]}`).join(", ");
            system = `${GN} bitti: ${nameOf(g.winner)} kazandı (${table})`;
            notes.push({ to: g.players.filter((p: string) => p !== uid), title: `${GN} bitti`, body: `${how}. ${nameOf(g.winner)} kazandı` });
          } else {
            ({ hands, deck } = O.dealHand(st, rnd)); dealt = true;
            notes.push({ to: g.players.filter((p: string) => p !== uid), title: `${GN} · ${st.hand - 1}. el bitti`, body: `${how}. Yeni el başladı` });
          }
        } else if (g.players[st.turn] !== uid) {
          notes.push({ to: [g.players[st.turn]], title: `${GN} · sıra sende`, body: `${first(uid)} ${label(String(body.tile))} attı` });
        }
      } else return R.fail("Bilinmeyen işlem");
    } catch (e) { return R.fail(String((e as Error).message)); }
  }

  const now = new Date().toISOString();
  const { data: upd, error: we } = await db.from("games")
    .update({ state: st, status: g.status, winner: g.winner ?? null, turn: g.status === "active" ? g.players[st.turn] : null,
      updated_at: now, finished_at: g.status !== "active" ? now : null })
    .eq("id", g.id).eq("updated_at", g.updated_at).select("id");
  if (we) return R.fail(we.message, 500);
  if (!upd?.length) return R.fail("Oyun bu arada değişti, yeniden dene", 409);
  g.updated_at = now;

  // Kalan yazmalar birbirini beklemez (taş atınca deste değişmez, yazılmaz)
  const w: any[] = [];
  if (dealt) for (let i = 0; i < 4; i++) w.push(db.from("king_hands").upsert({ game_id: g.id, seat: i, user_id: g.players[i], cards: hands[i] }));
  else for (const i of touched) w.push(db.from("king_hands").update({ cards: hands[i] }).eq("game_id", g.id).eq("seat", i));
  if (dealt || action === "draw") w.push(db.from("okey_deck").upsert({ game_id: g.id, tiles: deck }));
  for (const n of notes) {
    n.to = n.to.filter((x: string) => !AI.isBot(x) && x !== uid);
    if (!n.to.length) continue;
    w.push(db.from("notify_queue").insert({ user_ids: n.to, title: n.title, body: n.body, url: `./#oyun/${g.id}`, tag: `okey-${g.id}` }));
  }
  for (const r of await Promise.all(w)) if (r?.error) console.error("okey yazma", r.error.message);
  // Maç sonuçları artık genel sohbete yazılmaz
  void system;
  return { ok: true, hand: seat >= 0 ? hands[seat] : null };
}

// Botlar: her adım ayrı kaydedilir. Hesap süresi sınırlı: uzun sürerse durur, uygulama yeniden dürter.
async function botLoop(db: any, gameId: string) {
  let cpu = 0;
  for (let i = 0; i < 40; i++) {
    const { data: g } = await db.from("games").select("*").eq("id", gameId).single();
    if (!g || g.status !== "active") return;
    const st = g.state as any;
    if (st.phase === "deal") { await step(db, g, g.players[0], "deal", {}); continue; }
    const uid = g.players[st.turn];
    if (!AI.isBot(uid)) return;
    if (cpu > 1100) return;
    const { hands } = await loadHands(db, g);
    await sleep(st.phase === "draw" ? 700 : 900);
    const t0 = Date.now();
    const a = O.botStep(st, st.turn, hands[st.turn]);
    cpu += Date.now() - t0;
    const { action, ...args } = a as any;
    const r = await step(db, g, uid, action, args);
    if (!r.ok && r.status !== 409) {
      console.error("bot", r.hata);
      if (action !== "discard") { // açma/işleme reddedildiyse taş atarak devam et
        const { data: g2 } = await db.from("games").select("*").eq("id", gameId).single();
        if (g2?.state?.phase === "discard") await step(db, g2, uid, "discard", { tile: O.botDiscard(hands[st.turn], st.okey) });
      } else return;
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const body = await req.json().catch(() => ({}));
    const { action, game_id } = body as { action: string; game_id: string };
    const [{ data: u, error: ue }, { data: g, error: ge }] = await Promise.all([
      db.auth.getUser(token), db.from("games").select("*").eq("id", game_id).single(),
    ]);
    if (ue || !u?.user) return fail("Giriş gerekli", 401);
    const uid = u.user.id;
    if (ge || !g) return fail("Oyun bulunamadı", 404);
    if (g.kind !== "okey" && g.kind !== "okey101") return fail("Bu oyun Okey değil");
    if (g.status !== "active") return fail("Oyun bitti");
    const { data: me } = await db.from("members").select("user_id, role").eq("group_id", g.group_id).eq("user_id", uid).eq("status", "active").maybeSingle();
    if (!me || !g.players.includes(uid)) return fail("Bu oyunda değilsin", 403);
    if (g.state?.phase === "deal") {
      const d = await step(db, g, uid, "deal", {});
      if (!d.ok && d.status !== 409) return fail(d.hata, d.status);
      const { data: g2 } = await db.from("games").select("*").eq("id", game_id).single();
      Object.assign(g, g2);
    }
    let out: any = {};
    if (action !== "bot" && action !== "deal") {
      const r = await step(db, g, uid, action, body, me.role);
      if (!r.ok) return fail(r.hata, r.status);
      // Yeni masa ve yalnız oyuncunun kendi eli: uygulama ayrıca yüklemek zorunda kalmaz
      if (r.hand) out = { game: { id: g.id, state: structuredClone(g.state), status: g.status, winner: g.winner ?? null, turn: g.status === "active" ? g.players[g.state.turn] : null, updated_at: g.updated_at }, hand: r.hand };
    }
    const bg = botLoop(db, g.id).catch((e) => console.error(e));
    // @ts-ignore: Supabase Edge Runtime
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) EdgeRuntime.waitUntil(bg); else await bg;
    return json({ ok: true, ...out });
  } catch (e) {
    return fail(String(e), 500);
  }
});
