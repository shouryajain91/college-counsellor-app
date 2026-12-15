# Fees for every college (15 Dec 2026)

`fees-2026-12-15.json` is the fee list loaded into college-finder's `colleges` table (columns fee_conf, fee_years,
fee_note, fee_est_lakh, plus fee_4yr_lakh/fee_source/fee_url/fee_year/fee_includes where a college had no fee).

Packed in groups: `[existing, confidence, years, source, url, fee year, covers, note, members]`. `existing` = 1 means the
college already had a fee and only gets its label. `members` is space-separated `idDelta:totalLakh` (ids are
delta-encoded from the previous member).

Confidence: `official` (the college or its counselling/fee body), `proxy-high` (listed online, or the same college's
other year), `proxy-low` (an estimate from similar colleges in the same state; stored only in fee_est_lakh).

`fees-mbbs-2026-12-15.json`: fees for the 403 MBBS colleges added from the NMC list (ids 8513-8915), as rows
`[id, confidence, total lakh, years, source, url, fee year, covers, note]`.
