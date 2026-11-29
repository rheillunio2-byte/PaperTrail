// Test fixtures. These are SYNTHETIC records shaped like provider responses. They are not real publications.
export const oaWork = (over = {}) => ({
  id: 'https://openalex.org/W1001', doi: 'https://doi.org/10.9999/Fixture.One', title: 'Fixture paper one', display_name: 'Fixture paper one', publication_year: 2022,
  authorships: [{ author: { display_name: 'Ada Example' } }, { author: { display_name: 'Ben Sample' } }],
  primary_location: { source: { display_name: 'Journal of Fixtures', host_organization_name: 'Fixture Press' }, landing_page_url: 'https://example.org/one' },
  abstract_inverted_index: { Testing: [0], is: [1], fun: [2], 'and': [3], useful: [4] }, cited_by_count: 42,
  keywords: [{ display_name: 'Testing' }, { display_name: 'Fixtures' }], primary_topic: { display_name: 'Software testing' }, topics: [{ display_name: 'Software testing' }],
  referenced_works: ['https://openalex.org/W2002', 'https://openalex.org/W3003'], type: 'article', ...over,
});
export const crItem = (over = {}) => ({
  DOI: '10.9999/CROSSREF.two', title: ['Fixture paper two'], author: [{ given: 'Cleo', family: 'Tester' }, { name: 'The Fixture Consortium' }], issued: { 'date-parts': [[2021, 5]] },
  'container-title': ['Crossref Fixture Review'], publisher: 'CR Press', abstract: '<jats:p>Plain <jats:italic>abstract</jats:italic> &amp; more.</jats:p>', 'is-referenced-by-count': 7,
  reference: [{ DOI: '10.9999/fixture.one' }, { unstructured: 'No DOI here' }, { DOI: 'not-a-doi' }], subject: ['Testing', 'Methods'], type: 'journal-article', URL: 'https://doi.org/10.9999/crossref.two', ...over,
});
export const jsonRes = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
export const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; };
