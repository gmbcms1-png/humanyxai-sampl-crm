export function dateIST(offset=0){return new Date(Date.now()+19800000+offset*86400000).toISOString().slice(0,10)}
export function change(s,a,d){
 const {guests,offers}=s
 const p=guests.find(g=>g.phone===a.phone)
 function issue(g,type,key){
  if(!g.opt||offers.some(o=>o.phone===g.phone&&o.key===key))return
  let code
  do{code=type[0]+Array.from(crypto.getRandomValues(new Uint8Array(4)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()}while(offers.some(o=>o.code===code))
  offers.unshift({code,type,key,phone:g.phone,created:d,end:new Date(Date.parse(d)+6*86400000).toISOString().slice(0,10)})
 }
 switch(a.action){
 case 'join':{
  const {name,phone,birth,opt}=a
  if(typeof name!=='string'||!name.trim()||name.length>50||typeof phone!=='string'||!/^([6-9][0-9]{9})$/.test(phone)||typeof birth!=='string'||birth&&(!/^\d\d-\d\d$/.test(birth)||!Number.isFinite(Date.parse('2000-'+birth+'T00:00Z'))||new Date('2000-'+birth+'T00:00Z').toISOString().slice(5,10)!==birth)||opt!==true)throw Error('Check name, number, birthday and permission.')
  if(!p)guests.unshift({name:name.trim(),phone,birth,joined:d,last:d,count:1,opt:true,welcomePreview:true})
  return
 }
 case 'visit':
  if(!p)throw Error('Guest not found.')
  if(p.last!==d){p.count++;p.last=d}
  break
 case 'stop':
  if(!p)throw Error('Guest not found.')
  p.opt=false;p.stopped=d;break
 case 'redeem':{
  const o=offers.find(x=>x.code===a.code)
  if(!o||o.used||o.end<d||o.created>d)throw Error('Unknown, expired or already used code.')
  const g=guests.find(x=>x.phone===o.phone)
  if(!g||g.phone!==a.phone)throw Error('Number does not match this reward.')
  o.used=d;if(g.last!==d){g.last=d;g.count++}
  break
 }
 case 'scan':break
 default:throw Error('Unknown action.')
 }
 if(a.action==='scan')for(const g of guests){
  if(!g.opt||!g.last)continue
  if(g.birth===d.slice(5))issue(g,'Birthday','b'+d.slice(0,4))
  else if(Date.parse(d)-Date.parse(g.last)>=30*86400000&&!offers.some(o=>o.phone===g.phone&&!o.used&&o.end>=d))issue(g,'Comeback','c'+g.last)
 }
}
