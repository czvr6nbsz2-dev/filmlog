/**
 * Book cover recognition
 * Identifies a book (title + author + ISBN) from a photo of its cover or back.
 * Model, sleutel en API-aanroep staan in de gedeelde module ../../js/claude.js.
 */

import { askClaudeAboutImage, extractJsonObject, imageToBase64Jpeg } from '../../js/claude.js';

export { isApiKeyConfigured } from '../../js/claude.js';

const SYSTEM_PROMPT = `Je identificeert een boek op basis van een foto. Dit kan de voorkant (kaft) zijn of de achterkant met de streepjescode/ISBN.
Antwoord UITSLUITEND met een JSON-object: {"title": "...", "author": "...", "isbn": "..."}.
- title: de hoofdtitel zoals gedrukt, zonder reclameteksten.
- author: de naam van de auteur.
- isbn: als er een streepjescode of ISBN zichtbaar is, geef de cijfers (10 of 13 cijfers, zonder streepjes of spaties, de "978"/"979"-code onder de streepjescode). Anders een lege string.
Negeer taglines zoals "A NOVEL", recensiecitaten, "AUTHOR OF ...", uitgever- en serienamen.
Als je een veld niet kunt lezen, gebruik een lege string voor dat veld.`;

/**
 * Recognise a book from a cover image file.
 * Returns { title, author, isbn } with the text as printed on the cover.
 */
export async function recognizeBookCover(file) {
    const base64 = await imageToBase64Jpeg(file, 1568);
    const text = await askClaudeAboutImage({
        base64,
        system: SYSTEM_PROMPT,
        prompt: 'Welk boek is dit? Geef titel en auteur.',
    });

    const parsed = extractJsonObject(text);
    const title = String(parsed.title || '').trim();
    const author = String(parsed.author || '').trim();
    const isbn = String(parsed.isbn || '').replace(/[^0-9Xx]/g, '').toUpperCase();

    if (!title && !author && !isbn) {
        throw new Error('Geen titel, auteur of ISBN herkend op de foto.');
    }

    return { title, author, isbn };
}
