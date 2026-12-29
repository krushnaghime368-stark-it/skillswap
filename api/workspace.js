import db from './db-client.js';
import {account,rows,route,publicCols,visible,method} from '../server/helpers.js';
export default route(async(req,res)=>{
 if(req.method!=='GET')return method();const me=await account(db,req);const demo=!me;const viewer=me||await rows(db.from('ss_people').select(publicCols).eq('id','anuradha').single());
 const [people,skills,exchanges,sessions,activity]=await Promise.all([
 rows(db.from('ss_people').select(publicCols).eq('status','active').order('id').limit(300)),
 rows(db.from('ss_skills').select('*').order('id').limit(1000)),
 rows((demo?db.from('ss_exchanges').select('*'):visible(db.from('ss_exchanges').select('*'),viewer,'sender','recipient')).eq('demo',demo).order('id',{ascending:false}).limit(100)),
 rows((demo?db.from('ss_sessions').select('*'):visible(db.from('ss_sessions').select('*'),viewer,'host','partner')).eq('demo',demo).order('starts_at').limit(200)),
 rows(db.from('ss_activity').select('*').eq('demo',demo).eq('person_id',viewer.id).not('kind','in','(report,report_resolved)').order('happened_at',{ascending:false}).order('id',{ascending:false}).limit(1000))]);
 const ids=new Set(people.map(p=>p.id));return res.status(200).json({viewer,people,skills:skills.filter(s=>ids.has(s.person_id)),exchanges,sessions,activity,demo,date:demo?'2026-12-28T12:00:00Z':new Date().toISOString()});
});