// Batak sunucusu: ihale/söz, koz seçimi ve oynanan kartı kurallara göre doğrular, puanı yazar.
import { createClient } from "npm:@supabase/supabase-js@2";
import * as K from "../_shared/king.js";
import * as B from "../_shared/batak.js";
import { ek } from "../_shared/ek.js";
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
const whoTurn = (st: any) => (st.phase === "bid" ? st.bidTurn : st.phase === "trump" ? st.declarer : st.turn);

async function step(db: any, g: any, uid: string, action: string, body: any, role = "member"): Promise<any> {
  const { data: mem } = await db.from("members").select("user_id, display_name").eq("group_id", g.group_id).in("user_id", g.players);
  const nameOf = (id: string) => (AI.BOT_NAMES as any)[id] ?? mem?.find((m: any) => m.user_id === id)?.display_name ?? "Oyuncu";
  const first = (id: string) => nameOf(id).split(" ")[0];
  if (g.status !== "active") return R.fail("Oyun bitti");
  const seat = g.players.indexOf(uid);
  const st = g.state as any;
  const notes: { to: string[]; title: string; body: string }[] = [];
  let system: string | null = null;
  let newHands: string[][] | null = null;
  let myHand: string[] | null = null;
  const others = g.players.filter((p: string) => p !== uid);

  if (action === "close") {
    if (g.created_by !== uid && role !== "admin") return R.fail("Masayı sadece açan kişi kapatabilir");
    g.status = "abandoned";
    system = `${nameOf(uid)} Batak masasını kapattı`;
  } else if (action === "bid") {
    try { B.applyBid(st, seat, body.bid); } catch (e) { return R.fail(String((e as Error).message)); }
    if (st.phase === "trump") notes.push({ to: [g.players[st.declarer]], title: "Batak · ihale sende", body: `${st.highBid} ile ihaleyi aldın, kozu seç` });
    else if (st.phase === "play") notes.push({ to: [g.players[st.turn]], title: "Batak · sıra sende", body: `Sözler tamam, ${st.hand}. el başlıyor` });
    else notes.push({ to: [g.players[st.bidTurn]], title: st.mode === "koz" ? "Batak · söz sende" : "Batak · ihale sende",
      body: st.mode === "koz" ? `${st.hand}. el: kaç el alacağını söyle` : `${first(uid)} ${body.bid === "pas" ? "pas dedi" : body.bid + " dedi"}` });
  } else if (action === "trump") {
    try { B.applyTrump(st, seat, String(body.suit || "")); } catch (e) { return R.fail(String((e as Error).message)); }
    notes.push({ to: others, title: `Batak · koz ${K.SUIT_NAME[st.contract.trump as "S"]}`, body: `${first(uid)} ${st.highBid} ile aldı, ${st.hand}. el başlıyor` });
  } else if (action === "play") {
    if (st.phase !== "play") return R.fail("Önce sözler tamamlanmalı");
    if (st.turn !== seat) return R.fail("Sıra sende değil");
    const { data: h } = await db.from("king_hands").select("cards").eq("game_id", g.id).eq("seat", seat).single();
    const hand: string[] = h?.cards ?? [];
    const card = String(body.card || "");
    if (!hand.includes(card)) return R.fail("Bu kart elinde yok");
    if (!B.legalCards(st, hand).includes(card)) return R.fail("Bu kartı şimdi oynayamazsın");
    myHand = hand.filter((c) => c !== card);
    const r = B.applyPlay(st, seat, card);
    if (r.gameDone) {
      g.status = "finished";
      const wi = B.winnerSeat(st);
      // eşlide takımın insan oyuncusu kazanan sayılır
      g.winner = st.esli && AI.isBot(g.players[wi]) ? g.players[B.partnerOf(wi)] : g.players[wi];
      const table = st.esli
        ? `${first(g.players[0])}-${first(g.players[2])} ${st.score[0]}, ${first(g.players[1])}-${first(g.players[3])} ${st.score[1]}`
        : g.players.map((p: string, i: number) => `${first(p)} ${st.score[i]}`).join(", ");
      const wn = st.esli ? `${first(g.players[wi])} ve ${first(g.players[B.partnerOf(wi)])}` : nameOf(g.players[wi]);
      system = `Batak bitti: ${wn} kazandı (${table})`;
      notes.push({ to: others, title: "Batak bitti", body: `${wn} kazandı` });
    } else if (r.handDone) {
      newHands = K.deal(rnd);
      const last = st.history[st.history.length - 1];
      const fell = st.mode === "ihale" && last.pts[last.declarer] < 0;
      notes.push({ to: [g.players[st.bidTurn]], title: st.mode === "koz" ? "Batak · söz sende" : "Batak · ihale sende",
        body: `${fell ? `${ek(first(g.players[last.declarer]), "in")} ihalesi battı! ` : ""}${st.hand}. el başladı` });
    } else if (g.players[st.turn] !== uid) {
      notes.push({ to: [g.players[st.turn]], title: "Batak · sıra sende", body: `${st.hand}. el · koz ${K.SUIT_SYM[st.contract.trump as "S"]}` });
    }
  } else return R.fail("Bilinmeyen işlem");

  const now = new Date().toISOString();
  const { data: upd, error: we } = await db.from("games")
    .update({
      state: st, status: g.status, winner: g.winner ?? null,
      turn: g.status === "active" ? g.players[whoTurn(st)] : null,
      updated_at: now, finished_at: g.status !== "active" ? now : null,
    })
    .eq("id", g.id).eq("updated_at", g.updated_at).select("id");
  if (we) return R.fail(we.message, 500);
  if (!upd?.length) return R.fail("Oyun bu arada değişti, yeniden dene", 409);
  g.updated_at = now;

  if (newHands) {
    for (let i = 0; i < 4; i++) await db.from("king_hands").upsert({ game_id: g.id, seat: i, user_id: g.players[i], cards: newHands[i] });
  } else if (myHand) {
    await db.from("king_hands").update({ cards: myHand }).eq("game_id", g.id).eq("seat", seat);
  }
  for (const n of notes) {
    n.to = n.to.filter((x: string) => !AI.isBot(x) && x !== uid);
    if (!n.to.length) continue;
    await db.from("notify_queue").insert({ user_ids: n.to, title: n.title, body: n.body, url: `./#oyun/${g.id}`, tag: `batak-${g.id}` });
  }
  if (system) await db.from("messages").insert({ group_id: g.group_id, kind: "system", payload: { type: "game", text: system, game_id: g.id } });
  return { ok: true };
}

async function botLoop(db: any, gameId: string) {
  for (let i = 0; i < 90; i++) {
    const { data: g } = await db.from("games").select("*").eq("id", gameId).single();
    if (!g || g.status !== "active") return;
    const st = g.state as any;
    const who = whoTurn(st);
    const uid = g.players[who];
    if (!AI.isBot(uid)) return;
    const { data: hs } = await db.from("king_hands").select("seat, cards").eq("game_id", g.id);
    const hands = [0, 1, 2, 3].map((k) => (hs ?? []).find((h: any) => h.seat === k)?.cards ?? []);
    let r: any;
    if (st.phase === "bid") { await sleep(1100); r = await step(db, g, uid, "bid", { bid: B.botBid(st, who, hands[who]) }); }
    else if (st.phase === "trump") { await sleep(1200); r = await step(db, g, uid, "trump", { suit: B.botTrump(hands[who]) }); }
    else {
      await sleep(!st.trick.length && st.tricksDone > 0 ? 1500 : 850);
      r = await step(db, g, uid, "play", { card: AI.chooseBatakCard({ state: st, hands }, who) });
    }
    if (!r.ok && r.status !== 409) { console.error("bot", r.hata); return; }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u, error: ue } = await db.auth.getUser(token);
    if (ue || !u?.user) return fail("Giriş gerekli", 401);
    const uid = u.user.id;
    const body = await req.json().catch(() => ({}));
    const { action, game_id } = body as { action: string; game_id: string };
    const { data: g, error: ge } = await db.from("games").select("*").eq("id", game_id).single();
    if (ge || !g) return fail("Oyun bulunamadı", 404);
    if (g.kind !== "batak") return fail("Bu oyun Batak değil");
    if (g.status !== "active") return fail("Oyun bitti");
    const { data: me } = await db.from("members").select("user_id, role").eq("group_id", g.group_id).eq("user_id", uid).eq("status", "active").maybeSingle();
    if (!me || !g.players.includes(uid)) return fail("Bu oyunda değilsin", 403);
    if (action !== "bot") {
      const r = await step(db, g, uid, action, body, me.role);
      if (!r.ok) return fail(r.hata, r.status);
    }
    const bg = botLoop(db, g.id).catch((e) => console.error(e));
    // @ts-ignore: Supabase Edge Runtime
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) EdgeRuntime.waitUntil(bg); else await bg;
    return json({ ok: true });
  } catch (e) {
    return fail(String(e), 500);
  }
});
