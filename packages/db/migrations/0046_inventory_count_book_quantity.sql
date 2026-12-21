-- Book stock at the moment of each count. Close compares against it, so movements between preparation and counting are no difference.
-- Rows recorded before this migration keep NULL and continue to use the prepared expected quantity.
ALTER TABLE inventory_count_observations ADD COLUMN book_quantity numeric(20,6) CHECK(book_quantity IS NULL OR book_quantity>=0);
