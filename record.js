// The lines of the page that decide what a reader believes.

// The headline of the record.
function scoreLine(rows, error) {
  if (error) return "The record did not load: " + error
  if (!rows || rows.length === 0) return "No forecast settled yet"
  const mean = rows.reduce((s, r) => s + r.brier, 0) / rows.length
  const replayed = rows.filter((r) => r.replayed).length
  let line = "Brier " + mean.toFixed(3) + " over " + rows.length + " settled forecasts"
  if (replayed === rows.length) line += " (all replayed, none published in advance)"
  else if (replayed > 0) line += " (" + replayed + " replayed, not published in advance)"
  return line
}

// Say when the scheduled run has stopped.
function staleNote(lastRun, now) {
  if (!lastRun) return "The forecaster has never run"
  const hours = (now - lastRun) / 3600000
  if (hours < 0) return "The last run is dated in the future: check the clock"
  if (hours > 36) {
    const ago = hours < 48 ? Math.floor(hours) + " hours" : Math.floor(hours / 24) + " days"
    return "Last run " + ago + " ago: the daily schedule may have stopped"
  }
  return ""
}

// One score per forecaster on the series: the agent and the simple model are never mixed into one mean unseen.
function versionLine(rows) {
  const by = {}
  for (const r of rows || []) {
    if (r.model_version === "crowd") continue
    ;(by[r.model_version] = by[r.model_version] || []).push(r.brier)
  }
  return Object.keys(by).sort().map((v) => {
    const b = by[v]
    return v + ": " + (b.reduce((s, x) => s + x, 0) / b.length).toFixed(3) + " over " + b.length
  }).join("; ")
}

// Say what the agent did on the last run, when the reader needs to know.
function agentNote(agent) {
  if (!agent) return ""
  const notes = {
    ok: "",
    idle: "",
    waiting: "The agent's answers for the new round are on their way",
    off: "The agent is off: the simple model forecasts every series line",
    "over-budget": "The agent is paused: this month's spending cap is reached, so the simple model forecasts the series",
    late: "The agent's answers came too late for the last round: the simple model forecast it",
    failed: "The agent failed on the last round: the simple model forecast it",
  }
  if (agent.state in notes) return notes[agent.state]
  return "The agent's state is unknown: " + agent.state
}

if (typeof module !== "undefined") module.exports = { scoreLine, staleNote, versionLine, agentNote }
