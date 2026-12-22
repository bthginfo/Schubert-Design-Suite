-- The introduction gained stations for services and the assistant. The saved station is a position in that list.
ALTER TABLE user_onboarding DROP CONSTRAINT IF EXISTS user_onboarding_step_check;
ALTER TABLE user_onboarding ADD CONSTRAINT user_onboarding_step_check CHECK(step BETWEEN 0 AND 40);
