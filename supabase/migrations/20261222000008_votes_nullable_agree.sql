-- Allow NULL in votes.agree to represent "看不出來"
-- (true = 同意, false = 不是, null = 看不出來)
alter table votes alter column agree drop not null;
