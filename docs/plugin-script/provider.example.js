// Example script plugin (docs/PLUGIN_SCRIPT_FORMAT.md): reads the download lists the player adds, in the format
// { name, downloads: [{ title, uris, fileSize, uploadDate }] }.
async function readList(url, saved) {
  const answer = await ga.fetchText(url);
  if (answer.status !== 200) throw new Error("HTTP " + answer.status);
  const revision = await ga.sha256(answer.text);
  if (revision === saved) return "unchanged";
  const list = JSON.parse(answer.text);
  const source = String(list.name || new URL(url).hostname);
  const entries = new Map();
  for (const item of list.downloads || []) {
    const title = String(item.title || "").trim();
    const links = [].concat(item.uris || []).map(uri => ({ url: String(uri), size: String(item.fileSize || "") }));
    if (!title || !links.length) continue;
    const entry = entries.get(title) || { title, source, uploadedAt: String(item.uploadDate || ""), links: [] };
    entry.links.push(...links);
    entries.set(title, entry);
  }
  const all = [...entries.values()];
  for (let at = 0; at === 0 || at < all.length; at += 5000) {
    await ga.emit({ schema: 1, kind: "batch", list: url, revision, full: true, last: at + 5000 >= all.length, added: all.slice(at, at + 5000), removed: [] });
  }
  return "updated";
}

globalThis.gaProvider = {
  async update({ revisions }) {
    const { lists = [] } = await ga.settings();
    const states = [];
    for (const url of lists) {
      try {
        states.push({ list: url, status: await readList(url, revisions[url]) });
      } catch (error) {
        states.push({ list: url, status: "failed", error: String(error.message || error) });
      }
    }
    for (const url of Object.keys(revisions)) if (!lists.includes(url)) states.push({ list: url, status: "removed" });
    return { schema: 1, kind: "summary", lists: states };
  },
};
