/**
 * Book search with two sources for robustness.
 *
 * Open Library is queried first (it has good cover images and is the original
 * source). If it returns nothing — or is unreachable — the search falls back
 * to Google Books, which has much broader coverage. Both the manual search and
 * the cover-scan flow go through searchBooks(), so both get the fallback.
 *
 * Every result carries a `source` field so getFullBookDetail knows where to
 * fetch extra details from.
 */

const OL_SEARCH_URL = 'https://openlibrary.org/search.json';
const GB_SEARCH_URL = 'https://www.googleapis.com/books/v1/volumes';

// Only request the Open Library fields we actually use — smaller, faster.
const OL_FIELDS =
    'key,title,subtitle,author_name,first_publish_year,cover_i,number_of_pages_median';

// ---------------------------------------------------------------------------
// Open Library
// ---------------------------------------------------------------------------

async function olRunSearch(params) {
    params.set('fields', OL_FIELDS);
    params.set('limit', '10');

    const res = await fetch(`${OL_SEARCH_URL}?${params}`);
    if (!res.ok) throw new Error('Netwerkfout bij Open Library.');

    const data = await res.json();
    return Array.isArray(data.docs) ? data.docs : [];
}

function mapOpenLibraryDoc(doc) {
    return {
        source: 'openlibrary',
        // Show the full title incl. subtitle so the match is recognisable.
        title: doc.subtitle ? `${doc.title}: ${doc.subtitle}` : doc.title,
        author: (doc.author_name || []).join(', '),
        year: doc.first_publish_year ? String(doc.first_publish_year) : null,
        workKey: doc.key, // e.g. "/works/OL123W"
        coverId: doc.cover_i || null,
        coverURL: doc.cover_i
            ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
            : null,
        pages: doc.number_of_pages_median || null,
        description: null,
        subjects: null,
    };
}

async function searchOpenLibrary(title, author) {
    let docs = [];

    // 1. Free-text query combining everything the user typed. Far more forgiving
    //    than the strict title= field: matches subtitles, punctuation and word
    //    order, and ranks by relevance.
    const queryParts = [title, author].filter(Boolean);
    if (queryParts.length) {
        docs = await olRunSearch(new URLSearchParams({ q: queryParts.join(' ') }));
    }

    // 2. Fallback: title only, in case a slightly-wrong author narrowed it to
    //    nothing.
    if (!docs.length && title && author) {
        docs = await olRunSearch(new URLSearchParams({ q: title }));
    }

    // 3. Last resort: structured field search (also handles an author-only
    //    lookup, which has no free-text title to query on).
    if (!docs.length) {
        const params = new URLSearchParams();
        if (title) params.set('title', title);
        if (author) params.set('author', author);
        if ([...params].length) {
            docs = await olRunSearch(params);
        }
    }

    return docs.map(mapOpenLibraryDoc);
}

// ---------------------------------------------------------------------------
// Google Books (fallback)
// ---------------------------------------------------------------------------

function mapGoogleVolume(item) {
    const info = (item && item.volumeInfo) || {};
    const images = info.imageLinks || {};

    let coverURL = images.thumbnail || images.smallThumbnail || null;
    if (coverURL) coverURL = coverURL.replace(/^http:/, 'https:');

    const year = info.publishedDate ? String(info.publishedDate).slice(0, 4) : null;

    return {
        source: 'googlebooks',
        title: info.subtitle ? `${info.title}: ${info.subtitle}` : (info.title || ''),
        author: (info.authors || []).join(', '),
        year,
        workKey: null,
        coverId: null,
        coverURL,
        pages: info.pageCount || null,
        // Google Books returns these inline, so no second request is needed.
        description: info.description || null,
        subjects: (info.categories || []).slice(0, 5).join(', ') || null,
    };
}

async function searchGoogleBooks(title, author) {
    const query = [title, author].filter(Boolean).join(' ').trim();
    if (!query) return [];

    const params = new URLSearchParams({
        q: query,
        maxResults: '6',
        printType: 'books',
        country: 'NL',
    });

    const res = await fetch(`${GB_SEARCH_URL}?${params}`);
    if (!res.ok) throw new Error('Netwerkfout bij Google Books.');

    const data = await res.json();
    if (!Array.isArray(data.items)) return [];

    return data.items
        .map(mapGoogleVolume)
        .filter(book => book.title);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function searchBooks(title, author) {
    title = (title || '').trim();
    author = (author || '').trim();

    let results = [];

    // Primary source: Open Library. If it errors (network/CORS), keep going and
    // let Google Books try instead of failing the whole search.
    try {
        results = await searchOpenLibrary(title, author);
    } catch (err) {
        console.warn('[BoekLog] Open Library search failed, trying Google Books:', err?.message);
    }

    // Fallback source: Google Books, with much broader coverage.
    if (!results.length) {
        results = await searchGoogleBooks(title, author);
    }

    if (!results.length) {
        throw new Error('Geen boeken gevonden.');
    }

    return results.slice(0, 6);
}

/**
 * Exact lookup by ISBN (10 or 13 digits). Returns [] when nothing matches so
 * the caller can fall back to a title/author search. Never throws for an empty
 * result — only a hard network failure propagates.
 */
export async function searchByISBN(isbn) {
    isbn = String(isbn || '').replace(/[^0-9Xx]/g, '').toUpperCase();
    if (isbn.length !== 10 && isbn.length !== 13) return [];

    // Google Books gives a reliable ISBN lookup with full metadata inline.
    try {
        const params = new URLSearchParams({ q: `isbn:${isbn}`, maxResults: '5', country: 'NL' });
        const res = await fetch(`${GB_SEARCH_URL}?${params}`);
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.items) && data.items.length) {
                const mapped = data.items.map(mapGoogleVolume).filter(book => book.title);
                if (mapped.length) return mapped;
            }
        }
    } catch {
        // Fall through to Open Library.
    }

    // Open Library ISBN search as a fallback.
    try {
        const docs = await olRunSearch(new URLSearchParams({ isbn }));
        if (docs.length) return docs.map(mapOpenLibraryDoc);
    } catch {
        // Ignore — return empty below.
    }

    return [];
}

export async function fetchWorkDetail(workKey) {
    // workKey is like "/works/OL123W"
    const res = await fetch(`https://openlibrary.org${workKey}.json`);
    if (!res.ok) throw new Error('Kon boekgegevens niet ophalen.');

    const data = await res.json();

    let description = null;
    if (data.description) {
        description = typeof data.description === 'string'
            ? data.description
            : data.description.value || null;
    }

    const subjects = (data.subjects || []).slice(0, 5).join(', ');

    return {
        description,
        subjects: subjects || null,
    };
}

export async function getFullBookDetail(searchResult) {
    const detail = {
        ...searchResult,
        description: searchResult.description || null,
        subjects: searchResult.subjects || null,
    };

    // Only Open Library results need a second request for the description;
    // Google Books already supplies it in the search result.
    if (searchResult.source !== 'googlebooks' && searchResult.workKey) {
        try {
            const workData = await fetchWorkDetail(searchResult.workKey);
            if (workData.description) detail.description = workData.description;
            if (workData.subjects) detail.subjects = workData.subjects;
        } catch {
            // Continue without description
        }
    }

    return detail;
}

export function enrichBook(book, detail) {
    return {
        ...book,
        openLibraryKey: detail.workKey || null,
        publishYear: detail.year || null,
        coverURL: detail.coverURL || null,
        description: detail.description || null,
        subjects: detail.subjects || null,
        numberOfPages: detail.pages || null,
    };
}
