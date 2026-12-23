// Draws the record. The lines that decide what a reader believes come from record.js.
const TOPICS = { acled: "Conflicts", dbnomics: "Exchange rates and yields", fred: "The economy", serpapi: "Flights and prices",
  yfinance: "Stocks", wikipedia: "Wikipedia facts", kalshi: "Kalshi market", metaculus: "Metaculus question", polymarket: "Polymarket market" }
const PAGE = 30
const $ = (id) => document.getElementById(id)
const view = { kind: "series", state: "settled", shown: PAGE, open: null }
let doc = null
let error = null

// ---------- small tools ----------
function el(tag, props, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children.filter((c) => c !== null))
  return node
}
function svg(tag, attrs, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag)
  for (const k in attrs) node.setAttribute(k, attrs[k])
  if (text !== undefined) node.textContent = text
  return node
}
const percent = (p) => (p > 0 && p < 0.01 ? "<1%" : p < 1 && p > 0.99 ? ">99%" : Math.round(p * 100) + "%")
const day = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
const isCrowd = (r) => r.model_version === "crowd"
const mean = (rows) => rows.reduce((s, r) => s + r.brier, 0) / rows.length
const swatch = (yes) => el("i", { style: "--c:var(" + (yes ? "--yes" : "--no") + ")" })

// A settled row and a waiting one, in the same shape. The key holds the source, the question, the round, the date.
function line(r) {
  const [source, id, due, on] = r.key.split("|")
  const text = (doc.questions || {})[source + "|" + id]
  const said = text ? text.replaceAll("{forecast_due_date}", day(due)).replaceAll("{resolution_date}", on === "market" ? "its end" : day(on)) : id
  return { ...r, source, id, due, on, text: said, settled: r.outcome !== undefined }
}
function tip(node, text) {
  const show = (e) => {
    const t = $("tip")
    t.textContent = text
    t.hidden = false
    const x = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 10)
    t.style.left = x + "px"
    t.style.top = Math.max(8, e.clientY - t.offsetHeight - 12) + "px"
  }
  node.addEventListener("pointermove", show)
  node.addEventListener("pointerdown", show)
  node.addEventListener("pointerleave", () => { $("tip").hidden = true })
}
function choices(box, options, current, pick) {
  box.replaceChildren(...options.map(([value, label]) =>
    el("button", { type: "button", textContent: label, ariaPressed: String(value === current), onclick: () => pick(value) })))
}

// ---------- the record ----------
// One row per forecaster, on one scale. The crowd answers other questions: it has its own row, never one mean of both.
function drawScale(rows) {
  const by = {}
  for (const r of rows) (by[r.model_version] = by[r.model_version] || []).push(r)
  const max = Math.max(0.32, ...Object.values(by).map((v) => mean(v) + 0.05))
  const at = (v) => (v / max) * 100 + "%"
  const names = Object.keys(by).sort((a, b) => (a === "crowd") - (b === "crowd") || a.localeCompare(b))
  $("scale").hidden = !names.length
  $("scale").replaceChildren(...names.map((v) => {
    const m = mean(by[v])
    return el("div", {},
      el("span", {}, el("b", { textContent: m.toFixed(3) }), v === "crowd" ? " the crowd, on markets" : " " + v + ", on series"),
      el("span", { className: "rule" }, el("u", { style: "width:" + at(m) }), el("strong", { style: "left:" + at(m) }),
        el("s", { style: "left:" + at(0.25) }), el("em", { style: "left:" + at(0.25) }, "0.250", el("span", { textContent: ", always 0.5" }))))
  }))
}

// Twenty bars from 0% to 100%: up, the times it happened; down, the times it did not. Waiting forecasts have no side yet.
function drawSpread(rows, waiting) {
  const small = innerWidth < 760, W = small ? 354 : 1064, H = small ? 240 : 330, n = 20, step = W / n, gap = small ? 1 : 3
  const settled = rows.length > 0
  const all = settled ? rows : waiting
  const bins = Array.from({ length: n }, () => [0, 0])
  for (const r of all) bins[Math.min(n - 1, Math.floor(r.p * n))][settled && !r.outcome ? 1 : 0]++
  const up = Math.max(1, ...bins.map((b) => b[0])), down = settled ? Math.max(1, ...bins.map((b) => b[1])) : 0
  const room = H - 34 - 40, unit = room / (up + down), zero = 20 + up * unit
  const chart = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Number of forecasts by the probability it gave, split by what happened" })
  bins.forEach(([yes, no], i) => {
    const x = i * step + gap, w = step - 2 * gap
    const bar = (count, top, colour) => count && chart.append(svg("rect", { x, y: top, width: w, height: Math.max(2, count * unit - 1), rx: 3, fill: colour }))
    bar(yes, zero - yes * unit, settled ? "var(--yes)" : "var(--soft)")
    bar(no, zero + 1, "var(--no)")
    const name = (count, y) => chart.append(svg("text", { x: x + w / 2, y, "text-anchor": "middle", class: "strong" }, count))
    if (yes && yes === up) name(yes, zero - yes * unit - 7)
    if (no && no === down) name(no, zero + no * unit + 17)
    const hit = svg("rect", { x: i * step, y: 0, width: step, height: H - 30, class: "hit" })
    const range = "It said " + i * 5 + " to " + (i + 1) * 5 + "%"
    tip(hit, settled ? range + "\n" + yes + " happened, " + no + " did not" : range + "\n" + yes + " still waiting")
    chart.append(hit)
  })
  chart.append(svg("line", { x1: 0, x2: W, y1: zero, y2: zero, stroke: "var(--ink)", "stroke-width": 1.5 }))
  for (const v of [0, 25, 50, 75, 100]) {
    chart.append(svg("text", { x: (v / 100) * W, y: H - 6, "text-anchor": v === 0 ? "start" : v === 100 ? "end" : "middle" }, v === 0 ? "It said 0%" : v + "%"))
  }
  $("spread").replaceChildren(all.length ? chart : el("p", { className: "note", textContent: "No forecast here yet." }))
  $("spread-title").textContent = settled || !all.length ? "What it said, and what happened" : "What it said, before reality answers"
  const count = (yes) => rows.filter((r) => Boolean(r.outcome) === yes).length
  $("spread-legend").replaceChildren(...(settled
    ? [el("span", {}, swatch(true), count(true) + " happened"), el("span", {}, swatch(false), count(false) + " did not happen")]
    : [el("span", { textContent: all.length + " forecasts, written down and dated, still waiting" })]))
}

function drawRounds(rows) {
  const byRound = {}
  for (const r of rows) {
    const part = r.due_date + "|" + (isCrowd(r) ? "markets" : "series")
    ;(byRound[part] = byRound[part] || []).push(r)
  }
  $("rounds").hidden = !rows.length
  $("rounds").tBodies[0].replaceChildren(...Object.keys(byRound).sort().reverse().map((part) => {
    const rs = byRound[part]
    const [due, what] = part.split("|")
    const replayed = rs.filter((r) => r.replayed)
    const mark = replayed.length ? "replayed on " + day(replayed[0].replayed_on) : "published in advance"
    return el("tr", {}, ...[day(due), what, rs.length, mean(rs).toFixed(3), mark].map((t) => el("td", { textContent: t })))
  }))
}

// ---------- the questions ----------
function ending(r) {
  if (!r.settled) return el("span", { className: "end" }, el("i", { className: "wait" }), "Waiting", el("small", { textContent: r.on === "market" ? "until its end" : "until " + day(r.on) }))
  return el("span", { className: "end" }, swatch(r.outcome), r.outcome ? "It happened" : "It did not", el("small", { textContent: "Brier " + r.brier.toFixed(3) }))
}
function item(r, lines) {
  const meta = [TOPICS[r.source] || r.source, "round of " + day(r.due), isCrowd(r) ? "the crowd's price, copied" : "by " + r.model_version,
    r.replayed ? "replayed" : "published in advance"].join(", ")
  const same = lines.filter((x) => x.source === r.source && x.id === r.id).sort((a, b) => (a.due + a.on).localeCompare(b.due + b.on))
  const many = same.length > 1, open = many && view.open === r.key
  const parts = [el("span", { className: "said", textContent: percent(r.p) }),
    el("span", {}, el("span", { className: "ask", textContent: r.text }), el("span", { className: "meta", textContent: meta }),
      many ? el("span", { className: "dig", textContent: open ? "Hide its other dates" : "See its " + same.length + " dates" }) : null), ending(r)]
  const li = el("li", {}, many
    ? el("button", { type: "button", className: "row", ariaExpanded: String(open), onclick: () => { view.open = open ? null : r.key; drawList() } }, ...parts)
    : el("div", { className: "row" }, ...parts))
  if (open) {
    li.append(el("div", { className: "dates" }, el("p", { textContent: "This question, at every date it was asked for" }), ...same.map((x) =>
      el("div", {}, el("span", { textContent: day(x.due) + (x.on === "market" ? "" : " for " + day(x.on)) }),
        el("span", { style: "display:grid;grid-template-columns:1fr 48px;gap:14px;align-items:center" }, el("span", { className: "track", style: "--p:" + x.p * 100 + "%" }), percent(x.p)), ending(x)))))
  }
  return li
}
function drawList() {
  const lines = doc.rows.concat(doc.waiting || []).map(line)
  const state = (s) => lines.filter((r) => r.settled === (s === "settled"))
  choices(document.querySelector(".states"), [["settled", state("settled").length + " settled"], ["waiting", state("waiting").length + " waiting"]], view.state,
    (s) => { view.state = s; view.shown = PAGE; drawList() })
  const topic = $("topic").value, find = $("find").value.trim().toLowerCase(), order = $("order").value
  const kept = state(view.state).filter((r) => (!topic || r.source === topic) && (!find || r.text.toLowerCase().includes(find)))
  const rank = { new: (a, b) => b.due.localeCompare(a.due) || a.on.localeCompare(b.on), best: (a, b) => a.brier - b.brier, worst: (a, b) => b.brier - a.brier }
  kept.sort(rank[view.state === "waiting" ? "new" : order])
  $("count").textContent = kept.length + (kept.length === 1 ? " forecast" : " forecasts")
  $("list").replaceChildren(...kept.slice(0, view.shown).map((r) => item(r, lines)))
  $("more").hidden = kept.length <= view.shown
}

// ---------- the calibration ----------
function drawCalibration(rows) {
  const S = innerWidth < 760 ? 354 : 500, L = 50, B = 44, side = S - L - 12, x = (p) => L + p * side, y = (p) => S - B - p * (S - B - 12)
  const groups = Array.from({ length: 10 }, () => [])
  for (const r of rows) groups[Math.min(9, Math.floor(r.p * 10))].push(r)
  const chart = svg("svg", { viewBox: "0 0 " + S + " " + S, role: "img", "aria-label": "How often it happened, by the probability it gave" })
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    chart.append(svg("line", { x1: x(0), x2: x(1), y1: y(v), y2: y(v), class: "grid" }))
    chart.append(svg("text", { x: L - 10, y: y(v) + 4, "text-anchor": "end" }, v * 100 + "%"))
    chart.append(svg("text", { x: x(v), y: S - B + 24, "text-anchor": "middle" }, v * 100 + "%"))
  }
  chart.append(svg("line", { x1: x(0), y1: y(0), x2: x(1), y2: y(1), stroke: "var(--soft)", "stroke-width": 1.5, "stroke-dasharray": "5 6" }))
  const most = Math.max(1, ...groups.map((g) => g.length))
  const body = []
  groups.forEach((g, i) => {
    if (!g.length) return
    const said = g.reduce((s, r) => s + r.p, 0) / g.length, was = g.filter((r) => r.outcome).length / g.length
    const dot = svg("circle", { cx: x(said), cy: y(was), r: 4 + (S / 32) * Math.sqrt(g.length / most), fill: "var(--yes)", stroke: "var(--panel)", "stroke-width": 2 })
    tip(dot, "It said " + percent(said) + " on average\nIt happened " + percent(was) + " of the time\n" + g.length + " forecasts")
    chart.append(dot)
    body.push(el("tr", {}, ...[i * 10 + " to " + (i + 1) * 10 + "%", g.length, percent(was)].map((t) => el("td", { textContent: t }))))
  })
  $("dots").replaceChildren(rows.length ? chart : el("p", { className: "note", textContent: "No forecast settled yet: this chart starts with the first answers." }))
  $("groups").hidden = !rows.length
  $("groups").tBodies[0].replaceChildren(...body)
}

// ---------- the page ----------
function drawCharts() {
  const kind = (r) => isCrowd(r) === (view.kind === "markets")
  const rows = doc.rows.filter(kind)
  const all = doc.rows.concat(doc.waiting || [])
  for (const box of document.querySelectorAll(".kinds")) {
    box.hidden = !all.some(isCrowd) || all.every(isCrowd)
    choices(box, [["series", "Series"], ["markets", "Markets"]], view.kind, (k) => { view.kind = k; drawCharts() })
  }
  drawSpread(rows, (doc.waiting || []).filter(kind))
  drawCalibration(rows)
}
function go() {
  const name = ["questions", "calibration"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "record"
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== name
  for (const a of document.querySelectorAll("nav a")) a.toggleAttribute("aria-current", a.hash === "#" + name)
  scrollTo(0, 0)
}
function say(id, text) {
  $(id).textContent = text
  $(id).hidden = !text || !!error
}
async function main() {
  try {
    const res = await fetch("record.json", { cache: "no-store" })
    if (!res.ok) throw new Error("HTTP " + res.status)
    doc = await res.json()
  } catch (e) {
    error = String(e.message || e)
  }
  const rows = doc ? doc.rows : []
  // The agent and the simple model forecast the series; on markets the app copies the crowd. Never one mean of both.
  const series = rows.filter((r) => !isCrowd(r))
  const markets = rows.filter(isCrowd)
  $("headline").textContent = "On series: " + scoreLine(series, error)
  const versions = versionLine(series)
  say("versions", versions && "By forecaster, each on the lines it forecast: " + versions)
  say("agent", agentNote(doc ? doc.agent : null))
  say("crowd", markets.length ? "The crowd, copied on markets: " + scoreLine(markets, null) : "")
  say("stale", staleNote(doc && doc.last_run ? new Date(doc.last_run) : null, new Date()))
  addEventListener("hashchange", go)
  go()
  if (!doc) return
  if (doc.last_run) $("run").textContent = "Last run " + day(doc.last_run.slice(0, 10))
  $("open").textContent = doc.open + " forecasts still waiting for reality."
  if (!rows.length) view.state = "waiting"
  const sources = [...new Set(rows.concat(doc.waiting || []).map((r) => r.key.split("|")[0]))].sort()
  $("topic").append(el("option", { value: "", textContent: "All" }), ...sources.map((s) => el("option", { value: s, textContent: TOPICS[s] || s })))
  $("filters").onsubmit = (e) => e.preventDefault()
  for (const id of ["topic", "order", "find"]) $(id).addEventListener("input", () => { view.shown = PAGE; drawList() })
  addEventListener("resize", drawCharts)
  $("more").onclick = () => { view.shown += PAGE; drawList() }
  drawScale(rows)
  drawCharts()
  drawRounds(rows)
  drawList()
}
main()
