import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://jwdmvpmmqpaatdunobta.supabase.co'
const supabaseAnonKey = 'sb_publishable_pEYQDb1LVTP352rBpVRreQ_Uil_bGap'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)