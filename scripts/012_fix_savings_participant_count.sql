-- Migration: Fix savings participant count trigger
-- This migration fixes the trigger that updates participant count when members enroll in savings programs
-- The issue was that the trigger was looking for 'savings_program_id' column which is the correct column name

-- Drop existing trigger if it exists
DROP TRIGGER IF EXISTS trigger_update_participant_count ON member_program_enrollments;

-- Drop existing function if it exists
DROP FUNCTION IF EXISTS update_program_participant_count();

-- Create the corrected function to update participant count
CREATE OR REPLACE FUNCTION update_program_participant_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Increment participant count for new enrollment
    UPDATE savings_programs
    SET current_participants = COALESCE(current_participants, 0) + 1
    WHERE id = NEW.savings_program_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    -- Decrement participant count when enrollment is deleted
    UPDATE savings_programs
    SET current_participants = GREATEST(0, COALESCE(current_participants, 0) - 1)
    WHERE id = OLD.savings_program_id;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    -- Handle status changes (e.g., cancelled enrollments)
    IF OLD.status = 'active' AND NEW.status IN ('cancelled', 'completed') THEN
      UPDATE savings_programs
      SET current_participants = GREATEST(0, COALESCE(current_participants, 0) - 1)
      WHERE id = NEW.savings_program_id;
    ELSIF OLD.status IN ('cancelled', 'completed') AND NEW.status = 'active' THEN
      UPDATE savings_programs
      SET current_participants = COALESCE(current_participants, 0) + 1
      WHERE id = NEW.savings_program_id;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- Recreate the trigger for INSERT, UPDATE, and DELETE operations
CREATE TRIGGER trigger_update_participant_count
  AFTER INSERT OR UPDATE OR DELETE ON member_program_enrollments
  FOR EACH ROW EXECUTE FUNCTION update_program_participant_count();

-- Also sync the current participant counts based on actual enrollments
-- This fixes any existing mismatches
UPDATE savings_programs sp
SET current_participants = (
  SELECT COUNT(*)
  FROM member_program_enrollments mpe
  WHERE mpe.savings_program_id = sp.id
  AND mpe.status = 'active'
);

-- Add comment for documentation
COMMENT ON FUNCTION update_program_participant_count() IS 'Trigger function to keep savings_programs.current_participants in sync with actual enrollments';
