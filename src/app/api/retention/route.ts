import {dispatch} from './delivery'
import { requireRole,toErrorResponse } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { change,dateIST } from './engine'
import { timingSafeEqual } from 'node:crypto'

function validCron(req:Request){
 const expected=process.env.RETENTION_CRON_SECRET
 if(!expected||expected.length<32)return false
 const x=Buffer.from(req.headers.get('x-retention-secret')||''), y=Buffer.from(expected)
 return x.length===y.length&&timingSafeEqual(x,y)
}
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
export async function POST(req:Request){
 try{
 const db=supabaseAdmin()
 const table=()=>db.from('retention_pilot')
 const cron=validCron(req)
 if(!cron&&(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('content-type')!=='application/json'))return json({},403)
 const input=cron?{action:'scan'}:await req.json()
 if(input.action==='publicBrand'){
 if(typeof input.invite!=='string'||!/^[a-f0-9-]{36}$/i.test(input.invite))return json({},400)
 const result=await table().select('brand:payload->brand').eq('invite',input.invite).maybeSingle()
 if(result.error)return json({},503)
 if(!result.data)return json({},404)
 const {name,address,phone,color,logo}=result.data.brand??{name:'The Himalayan Café',address:'Rishikesh',phone:'',color:'#145344',logo:''}
 return json({brand:{name,address,phone,color,logo}})
 }
 if(input.action==='branding')return json({error:'Branding is locked.'},403)
 const join=input.action==='join'
 let ids:string[]=[]
 if(cron){
 const r=await table().select('account_id').limit(10)
 if(r.error)return json({},503)
 ids=(r.data||[]).map(x=>x.account_id)
 }else if(join){
 if(typeof input.invite!=='string'||input.invite.length!==36)return json({},400)
 const r=await table().select('account_id').eq('invite',input.invite).single()
 if(!r.data)return json({error:'Invalid QR link.'},404)
 ids=[r.data.account_id]
 }else{
 const {accountId}=await requireRole(input.action==='settings'?'admin':'agent')
 ids=[accountId]
 const r=await table().upsert({account_id:accountId},{onConflict:'account_id',ignoreDuplicates:true})
 if(r.error)return json({error:'Check the pilot migration.'},503)
 }
 for(const id of ids){
 let saved=false
 for(let i=0;i<4;i++){
 const r=await table().select('payload,revision,invite').eq('account_id',id).single()
 if(!r.data)return json({},503)
 const {payload,revision,invite}=r.data
 try{change(payload,input,dateIST())}catch{return json({error:'Check the entered details, permission, date or coupon.'},400)}
 if(payload.guests.length>100||payload.offers.length>500)return json({error:'Pilot limit reached.'},409)
 const w=await table().update({payload,revision:revision+1}).eq('account_id',id).eq('revision',revision).select('revision')
 if(w.error)return json({},503)
 if(w.data?.length){
 saved=true
 if(cron||join||input.action==='scan'){
 try{await dispatch(db,id,join?input.phone:undefined)}catch{console.error('Retention: check delivery configuration')}
 }
 if(!cron){
 if(join)return json({ok:true})
 const logs=await db.from('retention_delivery').select('phone,event_key,state').eq('account_id',id)
 return json({...payload,invite,delivery:logs.data||[]})
 }
 break
 }
 }
 if(!saved)return json({},409)
 }
 return json({processed:ids.length})
 }catch(e){return toErrorResponse(e)}
}
