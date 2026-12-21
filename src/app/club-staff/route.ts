import { requireRole,toErrorResponse } from '@/lib/auth/account'
import page from './staff.json'
export const dynamic='force-dynamic'
export async function GET(){
 try{
  await requireRole('agent')
  return new Response(page.html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}})
 }catch(e){return toErrorResponse(e)}
}
