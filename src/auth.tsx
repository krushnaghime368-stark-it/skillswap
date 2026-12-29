/* eslint-disable react-refresh/only-export-components */
import { createClient, type Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
const env = import.meta.env;
export const isSupabaseConfigured = Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY);
export const auth = createClient(
 env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co',
 env.VITE_SUPABASE_ANON_KEY || 'placeholder-anon-key'
);
const Auth = createContext<{session:Session|null;ready:boolean}>({session:null,ready:false});
export function AuthProvider({children}:{children:ReactNode}){
 const [session,setSession]=useState<Session|null>(null),[ready,setReady]=useState(!isSupabaseConfigured);
 useEffect(()=>{if(!isSupabaseConfigured)return; auth.auth.getSession().then(({data})=>{setSession(data.session);setReady(true)}).catch(()=>setReady(true)); const {data:{subscription}}=auth.auth.onAuthStateChange((_e,s)=>{setSession(s);setReady(true)}); return ()=>subscription.unsubscribe();},[]);
 return <Auth.Provider value={{session,ready}}>{children}</Auth.Provider>;
}
export const useAuth=()=>useContext(Auth);
export function googleLogin(){
 const proxy=env.VITE_GOOGLE_AUTH_PROXY, client=env.VITE_GOOGLE_CLIENT_ID;
 if(!isSupabaseConfigured) throw Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.');
 if(!proxy || !client) throw Error('Google sign-in is not configured. Please use email.');
 const state=btoa(JSON.stringify({origin:location.origin,appName:'SkillSwap',supabaseUrl:env.VITE_SUPABASE_URL,supabaseAnonKey:env.VITE_SUPABASE_ANON_KEY}));
 const url=`https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(client)}&redirect_uri=${encodeURIComponent(proxy)}&response_type=code&scope=openid%20email%20profile&prompt=select_account&state=${encodeURIComponent(state)}`;
 const popup=window.open(url,'google-auth',/Android|iPhone|iPad/i.test(navigator.userAgent)?'':'width=500,height=600');
 if(!popup) throw Error('Please allow popups to sign in with Google.');
 const listener=async (event:MessageEvent)=>{if(event.source!==popup || event.origin!==new URL(proxy).origin)return; if(event.data?.type==='google-auth-success'){window.removeEventListener('message',listener);await auth.auth.setSession({access_token:event.data.access_token,refresh_token:event.data.refresh_token});}else if(event.data?.type==='google-auth-denied')window.removeEventListener('message',listener);};
 window.addEventListener('message',listener);window.setTimeout(()=>window.removeEventListener('message',listener),300000);
}
if(isSupabaseConfigured && new URLSearchParams(location.hash.slice(1)).has('google_auth_popup')) void auth.auth.getSession().then(({data})=>{if(data.session)window.close()});
export async function api<T>(resource:string, method='GET', body?:unknown):Promise<T>{
 const session = isSupabaseConfigured ? (await auth.auth.getSession()).data.session : null;
 const res=await fetch('/api/'+resource,{method,headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await res.json().catch(()=>null);
 if(!res.ok||data===null) throw Error(data?.error||'We couldn’t reach the workspace. Please try again.');
 return data as T;
}
