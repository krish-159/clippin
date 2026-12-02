-- Hard database-level CHECK constraints for clippin.in financial & anti-fraud invariants
ALTER TABLE "Campaign" DROP CONSTRAINT IF EXISTS chk_campaign_cpm_floor;
ALTER TABLE "Campaign" ADD CONSTRAINT chk_campaign_cpm_floor CHECK ("cpmPaise" >= 3000);

ALTER TABLE "Campaign" DROP CONSTRAINT IF EXISTS chk_campaign_budget_floor;
ALTER TABLE "Campaign" ADD CONSTRAINT chk_campaign_budget_floor CHECK ("budgetPaise" >= 200000);

ALTER TABLE "Campaign" DROP CONSTRAINT IF EXISTS chk_campaign_cap_half;
ALTER TABLE "Campaign" ADD CONSTRAINT chk_campaign_cap_half CHECK ("capPaise" <= ("budgetPaise" / 2));

ALTER TABLE "Submission" DROP CONSTRAINT IF EXISTS chk_submission_bot_score;
ALTER TABLE "Submission" ADD CONSTRAINT chk_submission_bot_score CHECK ("botScore" >= 0 AND "botScore" <= 100);
