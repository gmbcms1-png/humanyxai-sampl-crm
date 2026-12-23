import type {SupabaseClient} from '@supabase/supabase-js'
import {sendMessageToConversation} from '@/lib/whatsapp/send-message'
import {resolveConversationByPhone} from '@/lib/whatsapp/resolve-conversation'
import {dateIST} from './engine'

type Guest={phone:string;opt:boolean;name:string;joined:string;last:string;welcomePreview?:boolean}
type Reward={terms?:{gift?:string;percent?:number};phone:string;type:string;code:string;key:string;created:string;end:string;used?:string}
type Club={brand?:{name:string};rules?:{birthday:boolean;comeback:boolean};guests:Guest[];offers:Reward[]}
type Job={name:string;params:string[];key:string}
export function jobs(s:Club,num:string,day:string):Job[]{
 if(s.brand&&s.brand.name!=='The Himalayan Café')return []
 const g=s.guests.find(v=>v.phone===num&&v.opt===true)
 if(!g)return []
 const first=g.name.trim().replace(/\s+/g,' ')
 const list:Job[]=[]
 if(g.welcomePreview&&g.joined===day)list.push({name:'restaurant_welcome',params:[first],key:'welcome'})
 for(const o of s.offers){
 if(o.type==='Birthday'&&(s.rules?.birthday===false||(o.terms?.gift??'dessert')!=='dessert'))continue
 const percent=o.terms?.percent??15
 if(o.type==='Comeback'&&(s.rules?.comeback===false||!Number.isInteger(percent)||percent<1||percent>100))continue
 if(o.phone!==num||o.used||o.created!==day||o.end<day)continue
 if(o.type==='Comeback'&&o.key!=='c'+g.last)continue
 if(!['Birthday','Comeback'].includes(o.type))continue
 const expiry=new Date(o.end+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
 const variable=o.type==='Comeback'&&percent!==15
 list.push({
   name:o.type==='Birthday'?'restaurant_birthday':variable?'restaurant_comeback_dynamic':'restaurant_comeback',
   key:o.key,
   params:variable?[first,String(percent),o.code,expiry]:[first,o.code,expiry]
 })
 }
 return list
}
export async function dispatch(db:SupabaseClient,id:string,joinPhone?:string){
 const num=process.env.RETENTION_TEST_PHONE
 if(process.env.RETENTION_MODE!=='single_test'||process.env.RETENTION_ACCOUNT_ID!==id||!num||!/^([6-9]\d{9})$/.test(num)||(joinPhone!==undefined&&joinPhone!==num))return
 const pending=async()=>{
 const r=await db.from('retention_pilot').select('payload').eq('account_id',id).single()
 if(r.error||!r.data)throw Error('club lookup')
 return jobs(r.data.payload,num,dateIST())
 }
 const tasks=(await pending()).filter(j=>joinPhone===undefined||j.key==='welcome')
 if(!tasks.length)return
 // Reuse the CRM's account-scoped resolver, including its unique-key race recovery.
 const conv=await resolveConversationByPhone(db,id,'+91'+num,tasks[0].params[0])
 const target=await db.from('contacts').select('id').eq('account_id',id)
   .eq('id',conv.contactId).eq('phone_normalized','91'+num).single()
 if(target.error||!target.data)throw Error('Retention contact mismatch')
 for(const j of tasks){
 const t=await db.from('message_templates').select('status').eq('account_id',id).eq('name',j.name).eq('language','en').eq('status','APPROVED').single()
 if(!t.data||t.error){console.warn('Retention: approval or sync required',j.name);continue}
 const key={account_id:id,phone:num,event_key:j.key}
 const insert=await db.from('retention_delivery').insert(key)
 if(insert.error){if(insert.error.code==='23505')continue;throw Error('check migration 073')}
 let state='check_inbox',wamid:string|null=null
 try{
 if(!(await pending()).some(v=>v.key===j.key&&v.name===j.name&&JSON.stringify(v.params)===JSON.stringify(j.params)))state='suppressed'
 else{
 const sent=await sendMessageToConversation(db,id,{conversationId:conv.conversationId,messageType:'template',templateName:j.name,templateLanguage:'en',templateParams:j.params})
 wamid=sent.whatsappMessageId
 if(wamid)state='accepted'
 }
 }catch{console.warn('Retention: check inbox',j.name)}
 const result=await db.from('retention_delivery').update({state,wamid}).match(key)
 if(result.error)throw Error('delivery status unavailable')
 console.info('Retention',j.name,state)
 }
}
