type WikipediaPage = { title?: string; index?: number; extract?: string; missing?: boolean; pageprops?: {disambiguation?: string} };

export async function lookupHelp(question: string, signal: AbortSignal) {
  const term = question.trim().slice(0, 160)
    .replace(/^(what is|what are|what does|who is|who was|define|tell me about)\s+/i, "")
    .replace(/\s+(?:mean|meaning)\??$/i, "")
    .replace(/[?!.]+$/, "").trim();
  if (term.length < 2) return;
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query", format: "json", formatversion: "2", origin: "*",
    generator: "search", gsrsearch: term, gsrnamespace: "0", gsrlimit: "4",
    prop: "extracts|pageprops", ppprop: "disambiguation",
    exintro: "1", explaintext: "1", exchars: "550", exlimit: "4",
  }).toString();
  const response = await fetch(url, { signal, referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("Wikipedia is temporarily unavailable.");
  const data = await response.json() as { query?: {pages?: WikipediaPage[]} };
  const article = data.query?.pages?.filter(page =>
    !page.missing && page.title && page.extract?.trim() && page.pageprops?.disambiguation === undefined,
  ).sort((a,b) => (a.index ?? 10) - (b.index ?? 10))[0];
  if (!article?.title || !article.extract) return;
  return {
    title: article.title,
    answer: article.extract.trim(),
    href: "https://en.wikipedia.org/wiki/" + encodeURIComponent(article.title.replaceAll(" ", "_")),
  };
}
