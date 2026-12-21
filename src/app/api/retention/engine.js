export function dateIST(offset=0){return new Date(Date.now()+19800000+offset*86400000).toISOString().slice(0,10)}
export function change(s,a,d){
 const {guests,offers}=s
 if(a.action==='branding'){
  const {name,address,phone,color,logo}=a.brand
  if(![name,address,phone,color,logo].every(v=>typeof v==='string')||
    !name.trim()||name.length>70||address.length>160||/[\x00-\x1f]/.test(name+address)||
    (phone&&!/^[6-9]\d{9}$/.test(phone))||!/^#[a-f0-9]{6}$/i.test(color)||
    logo.length>120000||(logo&&!/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)))throw Error('Invalid branding')
  s.brand={name:name.trim(),address:address.trim(),phone,color,logo}
  return
 }
 const rules=s.rules||{birthday:true,comeback:true,percent:15,days:30,gift:'dessert',birthdayLife:7,comebackLife:7}
 if(a.action==='settings'){
  const {birthday,comeback,percent,days,gift,birthdayLife,comebackLife}=a.rules
  const valid=(n,max)=>Number.isInteger(n)&&n>=1&&n<=max
  if(typeof birthday!=='boolean'||typeof comeback!=='boolean'||!valid(percent,100)||![15,30,45,60].includes(days)||!['dessert','coffee','mocktail'].includes(gift)||!valid(birthdayLife,90)||!valid(comebackLife,90))throw Error('Invalid offer')
  s.rules={birthday,comeback,percent,days,gift,birthdayLife,comebackLife}
  return
 }
 const p=guests.find(g=>g.phone===a.phone)
 function issue(g,type,key){
  if(!g.opt||offers.some(o=>o.phone===g.phone&&o.key===key))return
  let code
  do{code=type[0]+Array.from(crypto.getRandomValues(new Uint8Array(4)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()}while(offers.some(o=>o.code===code))
  const birthday=type==='Birthday'
  const life=birthday?rules.birthdayLife:rules.comebackLife
  offers.unshift({terms:birthday?{gift:rules.gift}:{percent:rules.percent},code,type,key,phone:g.phone,created:d,end:new Date(Date.parse(d)+(life-1)*86400000).toISOString().slice(0,10)})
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
  if(p.last!==d){(p.returns??=[]).push(d);p.count++;p.last=d}
  break
 case 'stop':
  if(!p)throw Error('Guest not found.')
  p.opt=false;p.stopped=d;break
 case 'redeem':{
  const o=offers.find(x=>x.code===a.code)
  if(!o||o.used||o.end<d||o.created>d)throw Error('Unknown, expired or already used code.')
  const g=guests.find(x=>x.phone===o.phone)
  if(!g||g.phone!==a.phone)throw Error('Number does not match this reward.')
  const bill=a.bill
  if(!Number.isSafeInteger(bill)||bill<1||bill>100000000)throw Error('Invalid bill')
  const discount=o.type==='Birthday'?a.giftValue:Math.round(bill*(o.terms?.percent??15)/100)
  if(!Number.isSafeInteger(discount)||discount<0||discount>bill)throw Error('Invalid discount')
  o.sale={bill,discount,net:bill-discount}
  o.used=d;if(g.last!==d){(g.returns??=[]).push(d);g.last=d;g.count++}
  break
 }
 case 'scan':break
 default:throw Error('Unknown action.')
 }
 if(a.action==='scan')for(const g of guests){
  if(!g.opt||!g.last)continue
  if(rules.birthday&&g.birth===d.slice(5))issue(g,'Birthday','b'+d.slice(0,4))
  else if(rules.comeback&&Date.parse(d)-Date.parse(g.last)>=rules.days*86400000&&!offers.some(o=>o.phone===g.phone&&!o.used&&o.end>=d))issue(g,'Comeback','c'+g.last)
 }
}
