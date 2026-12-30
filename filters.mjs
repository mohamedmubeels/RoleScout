export const defaults={kind:'All',pay:'All',location:'',keywords:''};
export function cleanFilters(input){
 if(!['All','Internship','Research internship','Full-time','Part-time','Contract'].includes(input.kind)||!['All','Paid','Unpaid','Unknown'].includes(input.pay))throw Error('Invalid search filters');
 return {kind:input.kind,pay:input.pay,keywords:String(input.keywords||'').trim().slice(0,200),location:String(input.location||'').trim().slice(0,100)}
}
export function classify(j){
 const label=[j.title,j.employment].join(' '),body=label+' '+(j.description||'');
 const intern=/\b(interns?|internships?|trainee|co-op|student researcher)\b/i.test(label);
 const kind=intern?(/research/i.test(label)?'Research internship':'Internship'):/part[ -]?time/i.test(label)?'Part-time':/contract|freelance/i.test(label)?'Contract':/full[ -]?time|permanent/i.test(label)?'Full-time':'Other';
 const compensation=/\bun[ -]?paid\b|no (?:pay|stipend|salary|compensation)\b|volunteer position|\bstipend\s*:?\s*(?:₹|INR)?\s*0\b/i.test(body)?'Unpaid':/\bpaid (?:intern|position|role|job|opportunity)|\b(?:salary|stipend|compensation)\s*(?:range)?\s*[:=-]?\s*(?:INR|USD|₹|\$|€|£)?\s*\d|\b(?:competitive|monthly|annual|hourly|fixed) (?:salary|stipend|pay)|(?:₹|\$|€|£|INR\s*)[\d,]+\s*(?:\/|per )/i.test(body)?'Paid':'Unknown';
 return {kind,compensation}
}
export function fits(j,f){
 const {kind,compensation}=classify(j);
 const any=(key,text)=>!key||key.toLowerCase().split(',').some(x=>x.trim()&&text.toLowerCase().includes(x.trim()));
 return (f.kind==='All'||f.kind===kind||f.kind==='Internship'&&kind==='Research internship')&&(f.pay==='All'||f.pay===compensation)&&any(f.location,(j.location||'')+(j.remote?' remote':''))&&any(f.keywords,[j.title,j.company,j.description].join(' '))}
