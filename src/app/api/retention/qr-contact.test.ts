import {afterEach,expect,it,vi} from 'vitest'
import {dispatch} from './delivery'
import {dateIST} from './engine'
import {resolveConversationByPhone as resolve} from '@/lib/whatsapp/resolve-conversation'
import {sendMessageToConversation as send} from '@/lib/whatsapp/send-message'
vi.mock('@/lib/whatsapp/resolve-conversation',()=>({resolveConversationByPhone:vi.fn(async()=>({contactId:'c',conversationId:'chat'}))}))
vi.mock('@/lib/whatsapp/send-message',()=>({sendMessageToConversation:vi.fn(async()=>({whatsappMessageId:'test'}))}))
afterEach(()=>vi.unstubAllEnvs())
const phone='9000000000'
function setup(opt=true,match=true){
 vi.stubEnv('RETENTION_TEST_PHONE',phone);vi.stubEnv('RETENTION_ACCOUNT_ID','club');vi.stubEnv('RETENTION_MODE','single_test')
 let claimed=false
 return {from(table:string){
 const filters:Record<string,string>={}
 return {select(){return this},eq(k:string,v:string){filters[k]=v;return this},single(){
 expect(filters.account_id).toBe('club')
 if(table==='contacts'){expect(filters.phone_normalized).toBe('91'+phone);return {data:match?{id:'c'}:null}}
 if(table==='message_templates'){expect(filters.language).toBe('en');return {data:{status:'APPROVED'}}}
 return {data:{payload:{guests:[{name:'Test',phone,opt,joined:dateIST(),welcomePreview:true}],offers:[]}}}
 },insert(){if(claimed)return {error:{code:'23505'}};claimed=true;return {}},update(){return this},match(){return {}}}
 }} as never
}
it('resolves QR guest before sending one welcome across repeat joins',async()=>{
 const db=setup()
 await dispatch(db,'club',phone);await dispatch(db,'club',phone)
 expect(resolve).toHaveBeenCalledWith(db,'club','+91'+phone,'Test')
 expect(send).toHaveBeenCalledTimes(1)
 expect(send).toHaveBeenCalledWith(db,'club',expect.objectContaining({conversationId:'chat',templateName:'restaurant_welcome',templateLanguage:'en'}))
})
it('keeps opt-out, test phone, mode and account gates before creation',async()=>{
 await dispatch(setup(false),'club',phone)
 const db=setup()
 await dispatch(db,'other',phone);await dispatch(db,'club','9999999999')
 vi.stubEnv('RETENTION_MODE','off');await dispatch(db,'club',phone)
 expect(resolve).not.toHaveBeenCalled()
})
it('blocks nonmatching recipient',async()=>{
 await expect(dispatch(setup(true,false),'club',phone)).rejects.toThrow('mismatch')
 expect(send).not.toHaveBeenCalled()
})
