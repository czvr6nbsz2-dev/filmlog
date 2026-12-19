/**
 * Boekaanbevelingen
 * De app roept zelf geen AI meer aan. Claude (in een Code-sessie met toegang tot de repo)
 * leest boeklog/data/boeken.json, maakt aanbevelingen en zet die in
 * boeklog/data/aanbevelingen.json. De app toont alleen die laatste lijsten.
 *
 * Formaat:
 * { "bijgewerkt": "2026-12-12",
 *   "lijsten": [ { "titel", "datum", "toelichting",
 *                  "items": [ { "title", "author", "year", "why", "genre" } ] } ] }
 */

const URL_AANBEVELINGEN = 'https://raw.githubusercontent.com/czvr6nbsz2-dev/filmlog/main/boeklog/data/aanbevelingen.json';

export async function loadRecommendations() {
    const res = await fetch(URL_AANBEVELINGEN, { cache: 'no-store' });
    if (res.status === 404) return { bijgewerkt: null, lijsten: [] };
    if (!res.ok) throw new Error(`Aanbevelingen ophalen mislukt (${res.status})`);
    const data = await res.json();
    return { bijgewerkt: data.bijgewerkt || null, lijsten: Array.isArray(data.lijsten) ? data.lijsten : [] };
}
