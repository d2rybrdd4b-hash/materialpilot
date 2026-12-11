// Minimaler robots.txt-Parser (RFC 9309): Gruppen je User-agent, Allow/Disallow mit * und $, längste Regel gewinnt.
export function parseRobots(text) {
  const groups = [];
  let cur = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent) groups.push((cur = { agents: [], rules: [], crawlDelay: null }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow" || key === "disallow") cur.rules.push({ allow: key === "allow", path: val });
    if (key === "crawl-delay") cur.crawlDelay = Number(val) || null;
  }
  return groups;
}

function pick(groups, agent) {
  const a = agent.toLowerCase();
  return groups.find((g) => g.agents.some((x) => x !== "*" && a.includes(x))) ?? groups.find((g) => g.agents.includes("*")) ?? null;
}

const toRe = (p) => new RegExp("^" + p.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$|\$$/, "$"));

/** true = Pfad darf abgerufen werden. Fehlende robots.txt (404) = erlaubt. */
export function robotsAllows(groups, agent, pathWithQuery) {
  const g = pick(groups, agent);
  if (!g) return true;
  let best = null;
  for (const r of g.rules) {
    if (r.path === "") continue; // "Disallow:" leer = alles erlaubt
    if (toRe(r.path).test(pathWithQuery) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return best ? best.allow : true;
}

export function crawlDelay(groups, agent) {
  return pick(groups, agent)?.crawlDelay ?? null;
}
