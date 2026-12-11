-- PowerSync replicates the synced tables through this publication (ADR 0003).
-- Add each new synced table here, in the same migration that creates it.
CREATE PUBLICATION powersync FOR TABLE notes;
