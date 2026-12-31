// Lists the finished videos from the Releases page (public, so no key is needed).
(async () => {
  const list = document.getElementById('done');
  const show = (text) => { const li = document.createElement('li'); li.textContent = text; list.replaceChildren(li); };
  try {
    const res = await fetch('https://api.github.com/repos/Jexu54/zack-d-films-styles-automation-toool/releases?per_page=12');
    if (!res.ok) throw new Error(`GitHub said ${res.status}`);
    const files = (await res.json()).flatMap((r) => r.assets)
      .filter((a) => a.name.endsWith('.mp4'))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, 30);
    if (!files.length) return show('No videos yet.');
    list.replaceChildren(...files.map((f) => {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = f.browser_download_url;
      a.textContent = `${f.name} (${new Date(f.updated_at).toLocaleDateString()})`;
      li.append(a);
      return li;
    }));
  } catch (e) {
    show('Could not load the videos: ' + e.message);
  }
})();
