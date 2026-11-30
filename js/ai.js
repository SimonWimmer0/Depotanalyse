/* Optionale KI-Funktionen über die Claude API (eigener API-Key des Nutzers).
   Die Anfrage geht direkt aus dem Browser an api.anthropic.com. */
(function () {
  const D = window.DEPOT_DATA;
  const MODEL = "claude-opus-5-5";
  const URL = "https://api.anthropic.com/v1/messages";

  async function call(apiKey, body) {
    const res = await fetch(URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2026-10-21",
        "anthropic-beta": "server-side-fallback-2026-07-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({ model: MODEL, fallbacks: "default", ...body })
    });
    let data;
    try { data = await res.json(); } catch { data = null; }
    if (!res.ok) {
      const msg = data && data.error && data.error.message ? data.error.message : res.statusText;
      if (res.status === 401) throw new Error("API-Key ungültig (401).");
      if (res.status === 429) throw new Error("Zu viele Anfragen (429). Bitte kurz warten und erneut versuchen.");
      throw new Error("Claude API Fehler " + res.status + ": " + msg);
    }
    if (data.stop_reason === "refusal") throw new Error("Die KI hat die Anfrage abgelehnt.");
    return (data.content || []).filter(b => b.type === "text").map(b => b.text).join("\n");
  }

  function extractJson(text) {
    const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const raw = m ? m[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    return JSON.parse(raw);
  }

  async function recognizeImages(apiKey, images) {
    const content = images.map(img => ({
      type: "image",
      source: { type: "base64", media_type: img.mediaType, data: img.base64 }
    }));
    content.push({
      type: "text",
      text: `Diese Screenshots zeigen ein Wertpapierdepot. Lies alle Positionen aus.
Gib für jede Position an:
- "name": Bezeichnung wie angezeigt
- "isin": ISIN, falls sichtbar, sonst ""
- "wert": aktueller Marktwert der Position in Euro als Zahl (nicht Kurs, nicht Stückzahl, nicht Gewinn)
- "art": eines von ${JSON.stringify(D.TYPES)}
- "region": Hauptregion bei Einzelaktien, eines von ${JSON.stringify(D.REGIONS)}; bei breit gestreuten ETFs ""
- "branche": Branche bei Einzelaktien, eines von ${JSON.stringify(D.SECTORS)}; bei breit gestreuten ETFs ""
Wenn eine Position auf mehreren Screenshots doppelt vorkommt, nur einmal aufnehmen. Summenzeilen weglassen.
Antworte nur mit JSON in dieser Form: {"positionen":[{"name":"","isin":"","wert":0,"art":"","region":"","branche":""}]}`
    });
    const text = await call(apiKey, {
      max_tokens: 16000,
      output_config: { effort: "low" },
      messages: [{ role: "user", content }]
    });
    const json = extractJson(text);
    return (json.positionen || []).map(p => ({
      name: String(p.name || "").trim(),
      isin: String(p.isin || "").toUpperCase().replace(/\s/g, ""),
      value: typeof p.wert === "number" ? p.wert : window.DepotParse.parseAmount(p.wert),
      type: D.TYPES.includes(p.art) ? p.art : null,
      aiRegion: p.region || "",
      aiSector: p.branche || ""
    })).filter(p => p.name && p.value > 0);
  }

  async function opinion(apiKey, summary) {
    return call(apiKey, {
      max_tokens: 16000,
      output_config: { effort: "medium" },
      system: "Du bist ein sachlicher Finanz-Erklärer für Privatanleger in Österreich und Deutschland. Du gibst keine Anlageberatung und keine Kauf- oder Verkaufsempfehlungen für einzelne Wertpapiere. Du erklärst allgemein, was an einer Depotstruktur auffällt (Streuung, Klumpenrisiken, Kosten, Passung zum Risikoprofil), und nennst Fragen, die man sich stellen kann. Schreibe auf Deutsch, kurz, in einfachen Worten, mit höchstens 8 Aufzählungspunkten. Beende die Antwort mit dem Satz: 'Dies ist keine Anlageberatung.'",
      messages: [{ role: "user", content: "Hier ist eine Zusammenfassung meines Depots und meiner Angaben. Wie ist die Struktur allgemein einzuschätzen?\n\n" + JSON.stringify(summary, null, 1) }]
    });
  }

  window.DepotAI = { recognizeImages, opinion };
})();
