import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL = "https://jmqkwxufvjvxwzankldy.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt";
export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
