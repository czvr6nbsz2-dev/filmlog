/**
 * Poster Recognition
 * Identifies a film from a photo of its poster using Claude's vision capability.
 * Model, sleutel en API-aanroep staan in claude.js.
 */

import { askClaudeAboutImage, extractJsonObject, imageToBase64Jpeg } from './claude.js';

export { isApiKeyConfigured } from './claude.js';

const PROMPT =
    'Dit is een foto of screenshot van een filmposter. Herken de titel en het releasejaar van de film. ' +
    'Antwoord UITSLUITEND met een JSON-object: {"title": "...", "year": "..."}. ' +
    'Als je de film niet met voldoende zekerheid kunt herkennen, antwoord dan met {"title": null, "year": null}.';

export async function recognizePoster(file) {
    const base64 = await imageToBase64Jpeg(file, 1024);
    const text = await askClaudeAboutImage({ base64, prompt: PROMPT });

    const result = extractJsonObject(text);
    if (!result.title) {
        throw new Error('Film niet herkend op de poster. Probeer een duidelijkere foto of typ de titel handmatig in.');
    }
    return {
        title: String(result.title).trim(),
        year: result.year ? String(result.year).trim() : null,
    };
}
