'use strict';

// INTENTIONALLY SYNTHETIC FAKE SECRET FOR THE RED-GATE DEMO ONLY.
// This is NOT a real credential — it matches the custom demo rule in .gitleaks.toml
// so Gate 1 (Gitleaks) triggers safely without risking real keys or Push Protection blocks.
module.exports = {
  DEMO_DATABASE_PASSWORD: 'GATEKEEPER_DEMO_SECRET_FAKE_KEY_DO_NOT_USE_998877',
  NOTE: 'Synthetic test string only — never commit real secrets to Git.'
};
