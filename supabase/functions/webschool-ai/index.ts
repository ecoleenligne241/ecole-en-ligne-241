import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return reply({error:"Méthode non autorisée."},405);
 try{
 const key=Deno.env.get("OPENROUTER_API_KEY"),url=Deno.env.get("SUPABASE_URL")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 if(!key)return reply({error:"Configuration IA incomplète : ajoutez OPENROUTER_API_KEY dans les secrets Supabase."},503);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\\s+/i,"");if(!token)return reply({error:"Session requise."},401);
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}}),{data:auth,error:ae}=await db.auth.getUser(token);if(ae||!auth.user)return reply({error:"Session invalide."},401);
 const {data:p,error:pe}=await db.from("profiles").select("user_id,role,school_id").eq("user_id",auth.user.id).maybeSingle();if(pe||!p)return reply({error:"Profil introuvable."},403);
 const wm=p.role==="webmaster_admin"&&p.school_id===null;
 if(!wm){if(!p.school_id)return reply({error:"Aucun établissement associé à ce compte."},403);const {data:s,error}=await db.from("schools").select("ai_enabled,deleted_at").eq("id",p.school_id).maybeSingle();if(error||!s||s.deleted_at||s.ai_enabled!==true)return reply({error:"L’accès IA est désactivé pour votre établissement. Contactez le Webmaster."},403)}
 const body=await req.json(),items=Array.isArray(body.messages)?body.messages:[];if(!items.length||items.length>12)return reply({error:"Conversation invalide : 1 à 12 messages maximum."},400);
 const messages:any[]=[];for(const m of items){if(!m||!["user","assistant"].includes(m.role)||typeof m.content!=="string"||!m.content.trim()||m.content.length>4000)return reply({error:"Message invalide ou trop long."},400);messages.push({role:m.role,content:m.content.trim()})}
 if(messages.at(-1).role!=="user")return reply({error:"Le dernier message doit être une question."},400);
 const {data:ok,error:qe}=await db.rpc("consume_webschool_ai_quota",{p_user_id:auth.user.id,p_limit:wm?60:20});if(qe)return reply({error:"Vérification du quota impossible."},503);if(!ok)return reply({error:"Quota quotidien atteint. Revenez demain."},429);
 const model=Deno.env.get("OPENROUTER_MODEL")||"openrouter/free";
 const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json","HTTP-Referer":"https://webschool241.ecoleenligne241.workers.dev/","X-Title":"Web School 241"},body:JSON.stringify({model,messages:[{role:"system",content:"Tu es Web School AI, assistant officiel de Web School 241 au Gabon. Réponds en français clair et bienveillant, avec des étapes concrètes. Aide les parents, enseignants, élèves, responsables et agents sur la plateforme et les sujets pédagogiques. Pour le Webmaster, aide à diagnostiquer et proposer des corrections prudentes. Tu n’as aucun accès direct à la base de données ni aux comptes : ne prétends jamais avoir exécuté une action ou réparé un système. Ne demande jamais de mot de passe, code secret ou clé API. Ne révèle pas de données personnelles sur les élèves. Pour les modifications de notes, absences, paiements ou dossiers, indique qu’une personne habilitée doit valider dans l’application. Si tu ne sais pas, dis-le."},...messages],max_tokens:900,temperature:0.4})});
 const data=await response.json().catch(()=>({}));if(!response.ok){console.error("[webschool-ai] provider",response.status);return reply({error:response.status===429?"Service IA très sollicité. Réessayez bientôt.":"Fournisseur IA momentanément indisponible."},503)}
 const answer=data?.choices?.[0]?.message?.content;if(typeof answer!=="string"||!answer.trim())return reply({error:"Le service IA n’a pas fourni de réponse exploitable."},502);
 const {data:usage}=await db.from("ai_usage_daily").select("request_count").eq("user_id",auth.user.id).eq("usage_date",new Date().toISOString().slice(0,10)).maybeSingle();
 return reply({success:true,answer:answer.trim(),remaining_requests:Math.max(0,(wm?60:20)-(usage?.request_count||0))});
 }catch(e){console.error("[webschool-ai]",e);return reply({error:"Une erreur technique empêche momentanément la réponse IA."},500)}
});