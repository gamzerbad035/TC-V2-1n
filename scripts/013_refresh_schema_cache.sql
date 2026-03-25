-- Script: 013_refresh_schema_cache.sql
-- Purpose: Notify PostgREST to reload its schema cache for tables that have
--          been recently altered. This fixes "column not found in schema cache"
--          errors without restarting the server.

-- Ensure savings_plans has the correct columns (idempotent)
ALTER TABLE public.savings_plans
  ADD COLUMN IF NOT EXISTS start_date date,
  ADD COLUMN IF NOT EXISTS withdrawal_date date,
  ADD COLUMN IF NOT EXISTS contribution_frequency text,
  ADD COLUMN IF NOT EXISTS lock_until_target boolean DEFAULT false;

-- Ensure withdrawal_requests has savings_plan_id (idempotent)
ALTER TABLE public.withdrawal_requests
  ADD COLUMN IF NOT EXISTS savings_plan_id uuid REFERENCES public.savings_plans(id) ON DELETE SET NULL;

-- Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
