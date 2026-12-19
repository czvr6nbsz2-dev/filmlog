/**
 * Gedeelde module voor FilmLog en BoekLog: één plek voor het Claude-model,
 * de Anthropic-sleutel en het GitHub-token.
 *
 * Beide apps draaien op hetzelfde domein en delen dus localStorage. Een
 * sleutel of token die je in de ene app opslaat, geldt ook in de andere.
 *
 * Vaste regels: model zonder datum-suffix, thinking uit, geen temperature.
 */

export const CLAUDE_MODEL = 'claude-sonnet-5';

const ANTHROPIC_KEY = 'anthropic_token';
const GITHUB_KEY = 'github_token';

// Oude, per app gescheiden sleutelnamen. Bij de eerste keer laden wordt een
// bestaande waarde overgenomen; daarna worden de oude namen opgeruimd.
const OLD_ANTHROPIC_KEYS = ['filmlog_anthropic_token', 'boeklog_anthropic_token'];
const OLD_GITHUB_KEYS = ['filmlog_githubToken', 'boeklog_github_token'];

function migrate(newKey, oldKeys) {
    if (!localStorage.getItem(newKey)) {
        const found = oldKeys
            .map(k => (localStorage.getItem(k) || '').trim())
            .find(v => v);
        if (found) localStorage.setItem(newKey, found);
    }
    oldKeys.forEach(k => localStorage.removeItem(k));
}

migrate(ANTHROPIC_KEY, OLD_ANTHROPIC_KEYS);
migrate(GITHUB_KEY, OLD_GITHUB_KEYS);

function setOrRemove(key, value) {
    const v = (value || '').trim();
    if (v) localStorage.setItem(key, v);
    else localStorage.removeItem(key);
}

// ---- Sleutels ----

export function getAnthropicKey() {
    return localStorage.getItem(ANTHROPIC_KEY) || '';
}

export function setAnthropicKey(value) {
    setOrRemove(ANTHROPIC_KEY, value);
}

export function isApiKeyConfigured() {
    return !!getAnthropicKey();
}

export function getGitHubToken() {
    return localStorage.getItem(GITHUB_KEY) || '';
}

export function setGitHubToken(value) {
    setOrRemove(GITHUB_KEY, value);
}

// ---- Foto voorbereiden ----

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { resolve(img); URL.revokeObjectURL(url); };
        img.onerror = () => { reject(new Error('Kon afbeelding niet laden.')); URL.revokeObjectURL(url); };
        img.src = url;
    });
}

/**
 * Verklein een foto zodat de langste zijde maximaal maxEdge pixels is en
 * geef base64-JPEG terug (zonder "data:"-voorvoegsel).
 */
export async function imageToBase64Jpeg(file, maxEdge = 1024) {
    const img = await loadImage(file);
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

// ---- Claude aanroepen ----

/**
 * Stel Claude een vraag over één foto. Geeft de teksten uit het antwoord
 * terug. Gooit een Nederlandstalige fout bij ontbrekende sleutel of API-fout.
 */
export async function askClaudeAboutImage({ base64, prompt, system, maxTokens = 300 }) {
    const apiKey = getAnthropicKey();
    if (!apiKey) {
        throw new Error('Anthropic API-sleutel niet ingesteld. Sla deze op bij Instellingen → Fotoherkenning.');
    }

    const body = {
        model: CLAUDE_MODEL,
        max_tokens: maxTokens,
        thinking: { type: 'disabled' },
        messages: [{
            role: 'user',
            content: [
                { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
                { type: 'text', text: prompt },
            ],
        }],
    };
    if (system) body.system = system;

    let response;
    try {
        response = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true',
            },
            body: JSON.stringify(body),
        });
    } catch (fetchError) {
        throw new Error(`Netwerk-/fetch-fout: ${fetchError?.message || 'Onbekend'}`);
    }

    if (!response.ok) {
        const errorData = await response.text();
        console.error('[Claude] API-fout:', { status: response.status, body: errorData });

        if (response.status === 401) throw new Error('API-sleutel ongeldig. Controleer je Anthropic-sleutel in Instellingen.');
        if (response.status === 429) throw new Error('Te veel verzoeken. Even geduld en daarna opnieuw proberen.');
        if (response.status === 529) throw new Error('Claude is momenteel overbelast. Probeer het over een minuutje opnieuw.');

        let message = `API-fout (${response.status})`;
        try {
            const errorJson = JSON.parse(errorData);
            message = errorJson.error?.message || errorJson.message || message;
        } catch (_) { /* geen JSON */ }
        throw new Error(message);
    }

    const data = await response.json();
    const text = Array.isArray(data?.content)
        ? data.content.map(b => (b?.type === 'text' && typeof b.text === 'string' ? b.text : '')).join('\n').trim()
        : '';
    if (!text) {
        console.error('[Claude] Onverwacht API-antwoord:', data);
        throw new Error('Onverwacht API-antwoord');
    }
    return text;
}

/** Haal het eerste JSON-object uit een antwoord (ook als het in ``` staat). */
export function extractJsonObject(text) {
    if (!text) throw new Error('Leeg antwoord van API.');
    const trimmed = text.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;
    const match = candidate.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Kon geen geldig antwoord vinden.');
    return JSON.parse(match[0]);
}
