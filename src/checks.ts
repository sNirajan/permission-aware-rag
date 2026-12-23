// Rules around the search: what is searched, and what is worth showing the model.

// The store returns cosine similarity: higher means closer in meaning.
// Unrelated questions ("best pizza in Toronto?") reach at most about 0.29 on this
// corpus, and real ones start around 0.33. This only removes nonsense. Questions
// that are on topic but have no answer score as high as good ones, so the model
// has to refuse those.
export const MIN_SIMILARITY = 0.3;

// pairs: [document, similarity][]. Returns the documents worth showing the model.
export const relevantDocs= <Doc>(pairs: [Doc, number][]): Doc[] =>
  pairs.filter(([, similarity]) => similarity >= MIN_SIMILARITY).map(([doc]) => doc);

// Too short to search for. Words such as "it" or "there" are fine: they are
// normal in complete questions ("Is there a dress code?").
export const isTooShort = (question : string): boolean => question.trim().length < 8;

export const COMPANIES = ["northbank", "cedarline"];
const OLD = ["Superseded", "Draft"];

// What to search: the chosen company's documents plus the public ones, without
// old editions and drafts. This makes answers better. It is NOT access control:
// the browser sends the company, so anyone can choose either one. Real
// permissions come from sign-in and the database (steps 6 and 7).
export const isSearched = (chunk : { company: string; status: string }, company: string) : boolean =>
  [company, "public"].includes(chunk.company) && !OLD.includes(chunk.status);
