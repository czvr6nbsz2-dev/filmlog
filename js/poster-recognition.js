/**
 * Poster Recognition
 * Identifies a film from a photo of its poster using Claude's vision capability.
 */

const ANTHROPIC_API_KEY_KEY = 'filmlog_anthropic_token';
const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.85;

export function isApiKeyConfigured() {
    return !!localStorage.getItem(ANTHROPIC_API_KEY_KEY);
}

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { resolve(img); URL.revokeObjectURL(url); };
        img.onerror = () => { reject(new Error('Kon afbeelding niet laden.')); URL.revokeObjectURL(url); };
        img.src = url;
    });
}

async function resizeToBase64Jpeg(file) {
    const img = await loadImage(file);
    let { width, height } = img;

    if (width > height && width > MAX_DIMENSION) {
        height = Math.round((height * MAX_DIMENSION) / width);
        width = MAX_DIMENSION;
    } else if (height > MAX_DIMENSION) {
        width = Math.round((width * MAX_DIMENSION) / height);
        height = MAX_DIMENSION;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

function extractJsonObject(text) {
    if (!text) throw new Error('Leeg antwoord van API.');
    const trimmed = text.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) return JSON.parse(trimmed);
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;
    const jsonMatch = candidate.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Kon geen geldig antwoord vinden.');
    return JSON.parse(jsonMatch[0]);
}

function parsePosterResponse(data) {
    let text = '';
    if (Array.isArray(data?.content)) {
        const textBlock = data.content.find(block => block.type === 'text' && block.text);
        if (textBlock) text = textBlock.text;
    }
    if (!text) {
        console.error('[FilmLog] Onverwacht API-antwoord bij posterherkenning:', data);
        throw new Error('Onverwacht API-antwoord');
    }

    const result = extractJsonObject(text);
    if (!result.title) {
        throw new Error('Film niet herkend op de poster. Probeer een duidelijkere foto of typ de titel handmatig in.');
    }
    return {
        title: String(result.title).trim(),
        year: result.year ? String(result.year).trim() : null,
    };
}

export async function recognizePoster(file) {
    const apiKey = localStorage.getItem(ANTHROPIC_API_KEY_KEY);
    if (!apiKey) throw new Error('Anthropic API-sleutel niet ingesteld. Sla deze op in Instellingen.');

    const base64 = await resizeToBase64Jpeg(file);

    const requestBody = JSON.stringify({
        model: 'claude-sonnet-5',
        max_tokens: 300,
        thinking: { type: 'disabled' },
        messages: [{
            role: 'user',
            content: [
                { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
                {
                    type: 'text',
                    text: 'Dit is een foto of screenshot van een filmposter. Herken de titel en het releasejaar van de film. ' +
                        'Antwoord UITSLUITEND met een JSON-object: {"title": "...", "year": "..."}. ' +
                        'Als je de film niet met voldoende zekerheid kunt herkennen, antwoord dan met {"title": null, "year": null}.',
                },
            ],
        }],
    });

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
            body: requestBody,
        });
    } catch (fetchError) {
        throw new Error(`Netwerk-/fetch-fout: ${fetchError?.message || 'Onbekend'}`);
    }

    if (!response.ok) {
        const errorData = await response.text();
        console.error('[FilmLog] Poster-recognition API error:', { status: response.status, body: errorData });

        if (response.status === 401) throw new Error('API-sleutel ongeldig. Controleer je Anthropic-token in Instellingen.');
        if (response.status === 429) throw new Error('Te veel verzoeken. Even geduld en daarna opnieuw proberen.');
        if (response.status === 529) throw new Error('Claude is momenteel overbelast. Probeer het over een minuutje opnieuw.');

        let message = `API-fout (${response.status})`;
        try {
            const errorJson = JSON.parse(errorData);
            message = errorJson.error?.message || errorJson.message || message;
        } catch (_) {}
        throw new Error(message);
    }

    const data = await response.json();
    return parsePosterResponse(data);
}
