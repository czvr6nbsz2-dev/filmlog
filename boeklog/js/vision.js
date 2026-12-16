/**
 * Book cover recognition
 * Identifies a book (title + author) from a photo of its cover using the
 * Claude vision API, reusing the Anthropic token already stored for
 * recommendations.
 */

const ANTHROPIC_API_KEY_KEY = 'boeklog_anthropic_token';

export function isApiKeyConfigured() {
    return localStorage.getItem(ANTHROPIC_API_KEY_KEY) ? true : false;
}

/**
 * Downscale an image file and return base64 JPEG data (no data: prefix) plus
 * its media type. Keeps the request small and fast; cover text stays readable
 * well below the API's resolution cap.
 */
async function fileToScaledBase64(file, maxEdge = 1200) {
    const bitmap = await createImageBitmap(file);
    try {
        const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        return { data: dataUrl.split(',')[1], mediaType: 'image/jpeg' };
    } finally {
        if (typeof bitmap.close === 'function') bitmap.close();
    }
}

function extractText(data) {
    if (!data || !Array.isArray(data.content)) return '';
    return data.content
        .map(block => (typeof block?.text === 'string' ? block.text : ''))
        .join('\n')
        .trim();
}

function parseBookJson(text) {
    if (!text) throw new Error('Leeg antwoord van API.');

    const trimmed = text.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;
    const match = candidate.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Kon de kaft niet herkennen.');

    return JSON.parse(match[0]);
}

/**
 * Recognise a book from a cover image file.
 * Returns { title, author } with the text as printed on the cover.
 */
export async function recognizeBookCover(file) {
    const apiKey = localStorage.getItem(ANTHROPIC_API_KEY_KEY);
    if (!apiKey) {
        throw new Error('Anthropic API-sleutel niet ingesteld. Sla deze eerst op bij Instellingen.');
    }

    const { data, mediaType } = await fileToScaledBase64(file);

    const systemPrompt = `Je identificeert een boek op basis van een foto van de voorkant (kaft).
Antwoord UITSLUITEND met een JSON-object: {"title": "...", "author": "..."}.
- title: de hoofdtitel zoals op de kaft gedrukt, zonder reclameteksten.
- author: de naam van de auteur.
Negeer taglines zoals "A NOVEL", recensiecitaten, "AUTHOR OF ...", uitgever- en serienamen.
Als je de titel of auteur niet kunt lezen, gebruik een lege string voor dat veld.`;

    let response;
    try {
        response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true'
            },
            body: JSON.stringify({
                model: 'claude-sonnet-5',
                max_tokens: 300,
                thinking: { type: 'disabled' },
                system: systemPrompt,
                messages: [
                    {
                        role: 'user',
                        content: [
                            {
                                type: 'image',
                                source: { type: 'base64', media_type: mediaType, data }
                            },
                            { type: 'text', text: 'Welk boek is dit? Geef titel en auteur.' }
                        ]
                    }
                ]
            })
        });
    } catch (fetchError) {
        throw new Error(`Netwerk-/fetch-fout: ${fetchError?.message || 'Onbekend'}`);
    }

    if (!response.ok) {
        const errorData = await response.text();
        if (response.status === 401) {
            throw new Error('API-sleutel ongeldig. Controleer je Anthropic-token in Instellingen.');
        } else if (response.status === 429) {
            throw new Error('Te veel verzoeken. Even geduld en daarna opnieuw proberen.');
        }
        let message = `API-fout (${response.status})`;
        try {
            const errorJson = JSON.parse(errorData);
            message = errorJson.error?.message || errorJson.message || message;
        } catch (_) { /* not JSON */ }
        throw new Error(message);
    }

    const parsed = parseBookJson(extractText(await response.json()));
    const title = String(parsed.title || '').trim();
    const author = String(parsed.author || '').trim();

    if (!title && !author) {
        throw new Error('Geen titel of auteur herkend op de kaft.');
    }

    return { title, author };
}
