// Draws the record. The two lines that decide what a reader believes come from record.js.
async function main() {
  let doc = null
  let error = null
  try {
    const res = await fetch("record.json", { cache: "no-store" })
    if (!res.ok) throw new Error("HTTP " + res.status)
    doc = await res.json()
  } catch (e) {
    error = String(e.message || e)
  }
  const rows = doc ? doc.rows : []
  // The agent and the simple model forecast the series; on markets the app copies the crowd. Never one mean of both.
  const isCrowd = (r) => r.model_version === "crowd"
  const series = rows.filter((r) => !isCrowd(r))
  const markets = rows.filter(isCrowd)
  document.getElementById("headline").textContent = "On series: " + scoreLine(series, error)
  const versions = versionLine(series)
  const versionsEl = document.getElementById("versions")
  versionsEl.textContent = versions ? "By forecaster, each on the lines it forecast: " + versions : ""
  versionsEl.hidden = !versions || !!error
  const note = agentNote(doc ? doc.agent : null)
  const agentEl = document.getElementById("agent")
  agentEl.textContent = note
  agentEl.hidden = !note || !!error
  const crowdEl = document.getElementById("crowd")
  crowdEl.textContent = markets.length ? "The crowd, copied on markets: " + scoreLine(markets, null) : ""
  crowdEl.hidden = !markets.length
  const stale = staleNote(doc && doc.last_run ? new Date(doc.last_run) : null, new Date())
  const staleEl = document.getElementById("stale")
  staleEl.textContent = stale
  staleEl.hidden = !stale || !!error
  if (doc) document.getElementById("open").textContent = doc.open + " forecasts still waiting for reality."
  const byRound = {}
  for (const r of rows) {
    const part = r.due_date + "|" + (isCrowd(r) ? "markets" : "series")
    ;(byRound[part] = byRound[part] || []).push(r)
  }
  const body = document.querySelector("#rounds tbody")
  for (const part of Object.keys(byRound).sort().reverse()) {
    const rs = byRound[part]
    const [due, what] = part.split("|")
    const mean = rs.reduce((s, r) => s + r.brier, 0) / rs.length
    const replayed = rs.filter((r) => r.replayed)
    const mark = replayed.length ? "replayed on " + replayed[0].replayed_on : "published in advance"
    const tr = document.createElement("tr")
    for (const text of [due, what, String(rs.length), mean.toFixed(3), mark]) {
      const td = document.createElement("td")
      td.textContent = text
      tr.appendChild(td)
    }
    body.appendChild(tr)
  }
}
main()
