-- Add bank_name column to members table if it doesn't exist
-- This column stores the bank name for member bank accounts

DO $$ 
BEGIN
  -- Add bank_name column if it doesn't exist
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'members' AND column_name = 'bank_name'
  ) THEN
    ALTER TABLE members ADD COLUMN bank_name TEXT;
    RAISE NOTICE 'Added bank_name column to members table';
  ELSE
    RAISE NOTICE 'bank_name column already exists in members table';
  END IF;
END $$;

-- Add comment to the column
COMMENT ON COLUMN members.bank_name IS 'The name of the bank where the member holds their account';

-- Update existing records to populate bank_name from bank_code if possible
-- This is optional but helps maintain data consistency
UPDATE members 
SET bank_name = CASE bank_code
  WHEN '044' THEN 'Access Bank'
  WHEN '023' THEN 'Citibank Nigeria'
  WHEN '063' THEN 'Diamond Bank'
  WHEN '050' THEN 'Ecobank Nigeria'
  WHEN '084' THEN 'Enterprise Bank'
  WHEN '070' THEN 'Fidelity Bank'
  WHEN '011' THEN 'First Bank of Nigeria'
  WHEN '214' THEN 'First City Monument Bank'
  WHEN '058' THEN 'Guaranty Trust Bank'
  WHEN '030' THEN 'Heritage Bank'
  WHEN '301' THEN 'Jaiz Bank'
  WHEN '082' THEN 'Keystone Bank'
  WHEN '014' THEN 'MainStreet Bank'
  WHEN '076' THEN 'Polaris Bank'
  WHEN '039' THEN 'Stanbic IBTC Bank'
  WHEN '232' THEN 'Sterling Bank'
  WHEN '032' THEN 'Union Bank of Nigeria'
  WHEN '033' THEN 'United Bank for Africa'
  WHEN '215' THEN 'Unity Bank'
  WHEN '035' THEN 'Wema Bank'
  WHEN '057' THEN 'Zenith Bank'
  WHEN '100' THEN 'Opay'
  WHEN '101' THEN 'PalmPay'
  WHEN '102' THEN 'Kuda Bank'
  WHEN '103' THEN 'Moniepoint'
  ELSE NULL
END
WHERE bank_code IS NOT NULL AND bank_name IS NULL;
