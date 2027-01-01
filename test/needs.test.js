"use strict";
// What a team needs (F02, DEC-061): the counts behind it, the sentences, and that nothing is called certain without proof.
// Run: node test/needs.test.js (part of `npm test`). Uses small made-up seasons and the pinned engine data, never the network.
const assert = require("assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "src/template.html"), "utf8").match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const pinned = fs.readFileSync(path.join(root, "test/fixtures/engine-data.js"), "utf8");
const data = () => new Function(pinned + ";return D")();
const engine = (D) => new Function("__D", src.replace("var D=/*DATA*/;", "var D=__D;") + ";return {simulate,GAMES,TM,DM,CM,needView,needHead,certain,shareText,BW,BL,BT}")(D);
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }, eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

// A late season made from the pinned data: every game but the last `keep` is played, the favorite winning by 7.
function late(keep) {
  const D = data(), g = D.games.slice().sort((a, b) => a[1] - b[1]), done = g.slice(0, g.length - keep);
  done.forEach((x, i) => D.played.push((i * 7919) % 10 < 6 ? [x[2], x[3], 17, 24] : [x[2], x[3], 24, 17]));
  D.games = g.slice(g.length - keep).map((x) => x.slice(0, 6).concat([null, null])); return engine(D);
}
const E = late(32), none = E.GAMES.map(() => 0), sum = (nd, k) => Object.values(nd.c).reduce((s, x) => s + x[k], 0);
eq(E.TM.map((t, i) => E.GAMES.filter((g) => g[2] === i || g[3] === i).length).every((x) => x === 2), true, "the made-up season leaves every team two games");

const runs = E.TM.map((t, i) => E.simulate(none, i, 4000));
runs.forEach((r, i) => {
  const nd = r.need; assert.ok(nd.team === i && nd.own.length === 2);
  assert.ok(sum(nd, 0) === r.n && sum(nd, 1) === r.po[i] && sum(nd, 2) === r.dv[i] && sum(nd, 3) === r.seedC[i][0], "the parts add up to the page's own counts");
  E.GAMES.forEach((g, k) => { const o = k * 8; assert.ok(nd.g[o] === r.lev[k][0] && nd.g[o + 1] === r.lev[k][1] && nd.g[o + 4] === r.lev[k][2] && nd.g[o + 5] === r.lev[k][3]); });
}); n++;
eq(Array.from(runs[0].po), Array.from(runs[9].po), "the team asked about does not change anyone's odds");

// the conditional figures against a separate run where those results are picked
const open = E.TM.map((t, i) => i).filter((i) => { const v = E.needView(runs[i].need, none, 0); return v.p > 0.25 && v.p < 0.75; }).slice(0, 3);
ok(open.length >= 2, "the made-up season has teams still in doubt");
open.forEach((i) => {
  const v = E.needView(E.simulate(none, i, 20000).need, none, 0);
  v.rows.forEach((row) => {
    if (row.n < 800) return;
    const pk = none.slice(); E.simulate(none, i, 1).need.own.forEach((gi, j) => { pk[gi] = (E.GAMES[gi][3] === i) === (row.key[j] === "W") ? 2 : 1; });
    const r = E.simulate(pk, i, 8000, null, false, null, 77), se = Math.sqrt(0.25 / row.n + 0.25 / r.n);
    ok(Math.abs(r.po[i] / r.n - row.p) < 4 * se + 0.03, E.TM[i].a + " " + row.text + ": " + row.p.toFixed(3) + " and " + (r.po[i] / r.n).toFixed(3));   // 3 points of room: a team that wins is also a bit better than thought
  });
  ok(v.rows[0].key === "WW" && v.rows[3].key === "LL" && v.rows[0].p >= v.rows[3].p, "best first");
  ok(v.roots.length > 0 && v.roots.every((x, k) => x.up >= 0.03 && x.with > x.without && (k === 0 || v.roots[k - 1].up >= x.up)), "largest swing first, small ones left out");
  ok(v.roots.every((x) => [E.GAMES[x.gi][2], E.GAMES[x.gi][3]].indexOf(i) < 0), "their own games are not in the list of others");
  const x = v.roots[0], pk = none.slice(); pk[x.gi] = x.winner === E.GAMES[x.gi][3] ? 2 : 1; const up = E.simulate(pk, i, 8000, null, false, null, 78).po[i]; pk[x.gi] = 3 - pk[x.gi];
  ok(up > E.simulate(pk, i, 8000, null, false, null, 78).po[i], "picking the team to root for does help");
});

// nothing is called certain unless every way the other games can go agrees: every combination of the last games is tried
const S = late(10);
let called = 0;
S.TM.forEach((t, i) => {
  const own = S.GAMES.map((g, k) => k).filter((k) => S.GAMES[k][2] === i || S.GAMES[k][3] === i), v = S.needView(S.simulate(S.GAMES.map(() => 0), i, 300).need, S.GAMES.map(() => 0), 0);
  v.rows.forEach((row) => {
    if (!row.certain) return; called++;
    for (let m = 0; m < 1 << S.GAMES.length; m += 1 + (m % 7)) {   // about a quarter of them
      const pk = S.GAMES.map((g, k) => (m >> k & 1) + 1); own.forEach((k, j) => { pk[k] = (S.GAMES[k][3] === i) === (row.key[j] === "W") ? 2 : 1; });
      const inn = S.simulate(pk, i, 1).po[i]; assert.ok(row.certain === "in" ? inn === 1 : inn === 0, t.a + " " + row.text + " is called " + row.certain);
    }
  });
});
ok(called > 20, "and it does call some: " + called);

// words
eq([0, 0.004, 0.5, 0.996, 1].map(E.shareText), ["<1%", "<1%", "50%", ">99%", ">99%"], "never 0% or 100% from a simulation");
const nd = (c, own) => ({ team: 0, own, c, g: new Float64Array(E.GAMES.length * 8), w: new Float64Array(E.GAMES.length * 8) });
const own0 = runs[0].need.own, fake = (c) => E.needView(nd(c, own0), none, 0), sure = E.certain(none)[0];
if (!sure) {
  ok(/nearly every one of 1,000 simulated seasons\. That is not the same as having clinched/.test(E.needHead(E.needView(nd({ WW: [1000, 1000, 1000, 1000] }, own0), none, 0))), "all seasons is not called clinched");
  ok(/almost none of 1,000 .*not the same as being eliminated/.test(E.needHead(fake({ LL: [1000, 0, 0, 0] }))), "none is not called eliminated");
  ok(/50% of simulated seasons\. If they win both of their last two, (that becomes 80%, so they also need help|it is certain)\./.test(E.needHead(fake({ WW: [500, 400, 0, 0], LL: [500, 100, 0, 0] }))), "the usual sentence");
}
eq(E.needView(nd({}, []), none, 0), null, "nothing simulated: no view");
// the headline never rests on a handful of seasons, or on a row that is not all wins
const plain = (v) => E.needHead(v).split("simulated seasons.")[1];
if (!sure) {
  ok(plain(fake({ WW: [2, 2, 0, 0], LL: [998, 300, 0, 0] })) === "" || E.needView(nd({ WW: [2, 2, 0, 0], LL: [998, 300, 0, 0] }, own0), none, 0).best.certain, "two seasons are not a headline");
  ok(plain(fake({ WL: [500, 490, 0, 0], LL: [500, 100, 0, 0] })) === "", "a split is not called winning both");
}
// a visitor's picks are never told as facts: every team, with only its own games picked as wins
E.TM.forEach((t, i) => {
  const pk = none.slice(); runs[i].need.own.forEach((gi) => { pk[gi] = E.GAMES[gi][3] === i ? 2 : 1; });
  const h = E.needHead(E.needView(E.simulate(pk, i, 300).need, pk, null, true));
  assert.ok(/^With your picks, the /.test(h) && !/have clinched (a|the)|have no games left|last game|last two/.test(h), h);
}); n++;
const allPicked = E.GAMES.map(() => 2), va = E.needView(E.simulate(allPicked, 0).need, allPicked, null);
ok(va.open === 0 && va.rows.length === 1 && va.roots.length === 0 && va.help.length === 0 && typeof E.needHead(va) === "string", "every game picked");
const early = engine(data()), ve = early.needView(early.simulate(early.GAMES.map(() => 0), 3, 1000).need, early.GAMES.map(() => 0), null);
ok(ve.open > 2 && ve.rows.every((x) => /^(Win all|Lose all|Go) /.test(x.text)) && ve.rows.every((x, k) => !k || ve.rows[k - 1].wins > x.wins), "with many games left the rows are records");
const tot = [0, 1, 2].map((g) => E.needView(runs[open[0]].need, none, g).p); ok(tot[0] >= tot[1] && tot[1] >= tot[2], "playoffs, division, No. 1 seed: each is harder");
console.log("ok: " + n + " checks on what a team needs pass");
