import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.1";

const SUPABASE_URL = "https://rctqkvlxftcasawkzaot.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_41tRD39hhmNLfCx9FDLIVQ__Os99rSO";

// This publishable key is safe to include in browser code.
// Never place a Supabase secret or service_role key in this file.
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
