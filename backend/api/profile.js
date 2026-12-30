import db from './db-client.js';
import {account,route,rows,text,fail,method,publicCols} from '../server/helpers.js';
export default route(async(req,res)=>{
 if(req.method==='GET'&&req.query?.leaderboard==='1'){
  const me=await account(db,req);
  const [people,history]=await Promise.all([rows(db.from('ss_people').select('id').eq('status','active')),rows(db.from('ss_activity').select('person_id,amount').in('kind',['learning','teaching']).eq('demo',!me).limit(3000))]);
  const active=new Set(people.map(p=>p.id)),scores=new Map();
  for(const a of history)if(active.has(a.person_id))scores.set(a.person_id,(scores.get(a.person_id)||0)+Math.round(a.amount/6));
  return res.json([...scores].map(([id,points])=>({id,points})).sort((a,b)=>b.points-a.points).slice(0,20));
 }
 const me=await account(db,req,true);if(req.method==='GET')return res.json(me);if(req.method!=='PUT')return method();const b=req.body||{};const name=text(b.name,60);if(!name)fail(400,'Enter your name.');const patch={name,headline:text(b.headline,100),bio:text(b.bio,1500),education:text(b.education,180),interests:text(b.interests,240),languages:text(b.languages,160),availability:text(b.availability,300),location:text(b.location,100),onboarded:true};const saved=await rows(db.from('ss_people').update(patch).eq('id',me.id).select(publicCols).single());return res.json(saved);
});