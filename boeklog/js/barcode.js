/**
 * Local ISBN barcode detection.
 *
 * Uses the native BarcodeDetector API where it exists (Chrome / Android and
 * some desktops) to read an EAN-13 book barcode without a network call. On
 * browsers that lack the API — notably iOS Safari — it simply returns null and
 * the caller falls back to vision-based recognition.
 */

export async function detectIsbnFromFile(file) {
    if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
        return null;
    }

    let formats;
    try {
        formats = await window.BarcodeDetector.getSupportedFormats();
    } catch {
        return null;
    }
    if (!Array.isArray(formats) || !formats.includes('ean_13')) {
        return null;
    }

    let bitmap;
    try {
        bitmap = await createImageBitmap(file);
    } catch {
        return null;
    }

    try {
        const detector = new window.BarcodeDetector({ formats: ['ean_13'] });
        const codes = await detector.detect(bitmap);
        for (const code of codes) {
            const value = String(code.rawValue || '').replace(/[^0-9]/g, '');
            // Book barcodes are ISBN-13 EANs starting with 978 or 979.
            if (value.length === 13 && (value.startsWith('978') || value.startsWith('979'))) {
                return value;
            }
        }
        return null;
    } catch {
        return null;
    } finally {
        if (bitmap && typeof bitmap.close === 'function') bitmap.close();
    }
}
