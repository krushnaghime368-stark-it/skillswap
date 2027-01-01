export function route(handler){return async (req,res)=>{res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Methods','GET, POST, PUT, DELETE, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Cache-Control','no-store');if(req.method==='OPTIONS')return res.status(204).end();try{return await handler(req,res);}catch(e){if(!e.status)console.error(e);return res.status(e.status||500).json({error:e.status?e.message:'Could not complete the request. Please try again.'});}};}
export function fail(status,message){throw Object.assign(new Error(message),{status});}
export function assertSameOrigin(req) {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || !origin) return;
  const requestHost = req.headers.host;
  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    fail(403, 'Invalid request origin.');
  }
  if (!requestHost || originHost.toLowerCase() !== requestHost.toLowerCase()) {
    fail(403, 'Invalid request origin.');
  }
}
export async function rows(query){const {data,error}=await query;if(error)throw error;return data;}
export const publicCols='id,name,headline,bio,avatar,education,interests,languages,availability,location,onboarded';
export const text=(v,max=300)=>typeof v==='string'?v.trim().slice(0,max):'';
export const id=(v)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<1)fail(400,'Invalid record.');return n};
export const method=()=>fail(405,'Method not allowed.');
export async function account(db,req,required=false){
 const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];if(!token){if(required)fail(401,'Sign in to use this feature.');return null;}
 const {data:{user},error}=await db.auth.getUser(token);if(error||!user)fail(401,'Your session expired. Please sign in again.');
 let person=await rows(db.from('ss_people').select(publicCols+',role,status').eq('owner',user.id).maybeSingle());
 if(!person){person=await rows(db.from('ss_people').upsert({id:user.id,owner:user.id,name:text(user.user_metadata?.name||user.user_metadata?.full_name,60)||'SkillSwap member'},{onConflict:'id',ignoreDuplicates:true}).select(publicCols+',role,status').maybeSingle());if(!person)person=await rows(db.from('ss_people').select(publicCols+',role,status').eq('owner',user.id).single());}
 if(person.status==='suspended')fail(403,'This account is suspended.');return person;
}
export async function personExists(db,value){const p=await rows(db.from('ss_people').select('id,name,availability').eq('id',text(value,80)).eq('status','active').maybeSingle());if(!p)fail(404,'That learning partner was not found.');return p;}
export async function item(db,table,value){const row=await rows(db.from(table).select('*').eq('id',id(value)).maybeSingle());if(!row)fail(404,'This record was not found.');return row;}
export const visible=(q,person,a,b)=>q.or(`${a}.eq.${person.id},${b}.eq.${person.id}`);
export async function activity(db,person,kind,title,detail='',amount=0){return rows(db.from('ss_activity').insert({person_id:person,kind,title,detail,amount}).select('*').single());}
