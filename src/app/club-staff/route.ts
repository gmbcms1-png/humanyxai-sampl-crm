import { requireRole,toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import page from './staff.json'
export const dynamic='force-dynamic'
export async function GET(){
 try{
  const {accountId}=await requireRole('agent')
  const db=supabaseAdmin()
  const read=()=>db.from('retention_pilot').select('payload,invite').eq('account_id',accountId).maybeSingle()
  const [club,logs]=await Promise.all([
    read(),
    db.from('retention_delivery').select('phone,event_key,state').eq('account_id',accountId)
  ])
  if(club.error||logs.error)throw Error('Club read failed')
  let row=club.data
  if(!row){
    const init=await db.from('retention_pilot').upsert({account_id:accountId},{onConflict:'account_id',ignoreDuplicates:true})
    if(init.error)throw Error('Club initialization failed')
    row=(await read()).data
  }
  if(!row)throw Error('Club unavailable')
  const data=JSON.stringify({...row.payload,invite:row.invite,delivery:logs.data||[]}).replace(/</g,'\\u003c')
  const html=page.html.replace('__CLUB_DATA__',()=>data)
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}})
 }catch(e){return toErrorResponse(e)}
}
