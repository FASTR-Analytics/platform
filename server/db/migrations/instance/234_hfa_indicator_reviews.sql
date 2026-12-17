-- The HFA indicators' verification state. An indicator with no current row,
-- one whose indicator_updated_at equals the indicator's updated_at, needs AI
-- verification, so every existing indicator starts there and nothing is
-- inserted.
CREATE TABLE IF NOT EXISTS hfa_indicator_reviews (
  indicator_id TEXT PRIMARY KEY NOT NULL REFERENCES hfa_indicators(indicator_id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  confidence TEXT,
  note TEXT,
  before_edit TEXT,
  indicator_updated_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT hfa_indicator_reviews_state_check CHECK (state IN ('needs_human_verification', 'verified')),
  CONSTRAINT hfa_indicator_reviews_confidence_check CHECK (confidence IN ('check_closely', 'quick_check')),
  CONSTRAINT hfa_indicator_reviews_fields_check CHECK (
    (state = 'needs_human_verification' AND confidence IS NOT NULL AND note IS NOT NULL)
    OR (state = 'verified' AND confidence IS NULL AND note IS NULL AND before_edit IS NULL)
  )
);
