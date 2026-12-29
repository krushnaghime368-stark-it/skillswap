export type Person={id:string;name:string;headline:string;bio:string;avatar:string;education:string;interests:string;languages:string;availability:string;location:string;onboarded:boolean;role?:string;status?:string};
export type Skill={id:number;person_id:string;name:string;category:string;direction:'teach'|'learn';level:string;description:string};
export type Exchange={id:number;sender:string;recipient:string;offered:string;wanted:string;message:string;status:string;created_at:string};
export type Lesson={id:number;host:string;partner:string;title:string;starts_at:string;duration:number;status:string;notes:string;resources:string;meet_url:string;skill:string};
export type Activity={id:number;person_id:string;kind:string;title:string;detail:string;amount:number;happened_at:string};
export type Message={id:number;sender:string;recipient:string;content:string;created_at:string};
export type Post={id:number;author:string;title:string;body:string;kind:string;parent_id:number|null;status:string;created_at:string};
export type Resource={id:number;skill:string;stage:string;title:string;description:string;url:string;position:number};
export type Data={viewer:Person;people:Person[];skills:Skill[];exchanges:Exchange[];sessions:Lesson[];activity:Activity[];demo:boolean;date:string};
export type Match={person:Person;teaches:Skill;offered?:Skill;score:number;reason:string};
export function matches(data:Data):Match[]{
 const ours=data.skills.filter(s=>s.person_id===data.viewer.id);
 const norm=(v:string)=>v.toLowerCase().replace(/[^a-z0-9]/g,'');
 return data.people.filter(p=>p.id!==data.viewer.id).flatMap(person=>{
  const theirs=data.skills.filter(s=>s.person_id===person.id);
  const teaches=theirs.filter(s=>s.direction==='teach').find(s=>ours.some(o=>o.direction==='learn'&&norm(o.name)===norm(s.name)))??theirs.find(s=>s.direction==='teach');
  if(!teaches)return [];
  const desired=ours.some(o=>o.direction==='learn'&&norm(o.name)===norm(teaches.name));
  const offered=ours.filter(s=>s.direction==='teach').find(s=>theirs.some(o=>o.direction==='learn'&&norm(o.name)===norm(s.name)));
  const overlap=person.availability&&data.viewer.availability&&person.availability.split(',').some(a=>data.viewer.availability.toLowerCase().includes(a.trim().toLowerCase()));
  const score=35+(desired?29:0)+(offered?18:0)+(overlap?9:0)+(teaches.level==='Advanced'?7:4);
  return [{person,teaches,offered,score,reason:[desired?`Teaches ${teaches.name}, a skill you want to learn`:`Offers ${teaches.name}`,offered?`Wants to learn ${offered.name} from you`:'',overlap?'Overlapping availability':''].filter(Boolean).join(' · ')}];
 }).sort((a,b)=>b.score-a.score);
}
export const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
export const nameOf=(data:Data,id:string)=>data.people.find(p=>p.id===id)?.name??'SkillSwap member';
export const formatDate=(v:string,options:Intl.DateTimeFormatOptions={month:'short',day:'numeric'})=>new Intl.DateTimeFormat('en-US',options).format(new Date(v));
export const hours=(minutes:number)=>Number((minutes/60).toFixed(1));
export const completion=(p:Person)=>Math.round([p.name,p.headline,p.bio,p.education,p.interests,p.languages,p.availability,p.location,p.avatar,p.onboarded].filter(Boolean).length*10);
