import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';
export const parent = sqliteTable('fixture_parent', {
  id: integer().primaryKey(),
  label: text().notNull().unique(),
});
export const child = sqliteTable('fixture_child', {
  id: integer().primaryKey(),
  parentId: integer('parent_id')
    .notNull()
    .references(() => parent.id),
});
