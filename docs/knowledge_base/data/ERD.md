# ERD (Entity Relationship Design)

## Source of truth

- `erd.canvas.json` is the canonical editable representation (ERD Canvas).
- `schema.prisma` and `erd.mmd` are generated exports.

## Modeling conventions

- Prefer explicit primary keys.
- Foreign keys must reference a primary key or unique key.
- Many-to-many should be modeled via explicit join tables.

## Entities

Describe core entities at a high level here. The detailed representation lives in the canvas JSON.

- 

## Invariants

- 
