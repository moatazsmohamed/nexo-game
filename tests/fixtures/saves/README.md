Synthetic fixtures only, not exports from any device/account. Field sets reconstructed from actual historical `src/engine/save.ts` in Git:

- `v2-initial-ar.json`: commit `2c20c8c`, original Arabic version-2 schema.
- `v2-english.json`: commit `ff81d3e`, bilingual schema with autoQuality.
- `v2-eight-islands.json`: parent of `c9a5565`, eight-island schema with challenge, bonus, activities and companion but before the permissions-island/legacy flag.

Values are invented, valid examples (the fixtures are not copies of human records). All schemas actually use version 2; unknown future versions and version 1 are unsupported, not invented migrations. The test must keep every historically persisted field and default only newly introduced fields (plus grandfather access for completed eight-island campaigns).
