import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const provinceCodes: Array<[RegExp,string,string]> = [
  [/estuaire/i,"G1","Estuaire"],[/haut.?ogoou[eé]/i,"G2","Haut-Ogooué"],
  [/moyen.?ogoou[eé]/i,"G3","Moyen-Ogooué"],[/ngouni[eé]/i,"G4","Ngounié"],
  [/nyanga/i,"G5","Nyanga"],[/ogoou[eé].?ivindo/i,"G6","Ogooué-Ivindo"],
  [/ogoou[eé].?lolo/i,"G7","Ogooué-Lolo"],[/ogoou[eé].?maritime/i,"G8","Ogooué-Maritime"],
  [/woleu.?ntem/i,"G9","Woleu-Ntem"],
];
function resolveProvince(address: Record<string,string>) {
  const candidate = [address.state,address.province,address.region,address.county].filter(Boolean).join(" ");
  return provinceCodes.find(([pattern]) => pattern.test(candidate)) || null;
}
async function canAccessBilling(admin:any, actor:any):Promise<boolean> {
  if(["school_founder","school_director"].includes(actor.role)) return !!actor.school_id;
  if(!actor.school_id) return false;
  const {data,error}=await admin.from("staff_assignments").select("position_title")
    .eq("school_id",actor.school_id).eq("user_id",actor.user_id).eq("is_active",true);
  if(error) throw error;
  return (data||[]).some((a:any)=>/(trésor|tresor|comptab|secrét|secretar)/i.test(a.position_title||""));
}
async function recipients(admin:any, schoolId:string) {
  const {data,error}=await admin.from("profiles").select("user_id,role").eq("school_id",schoolId);
  if(error) throw error;
  const rows=data||[];
  const userIds=rows.map((p:any)=>p.user_id);
  let financeIds:string[]=[];
  if(userIds.length){
    const {data:assignments,error:assignmentError}=await admin.from("staff_assignments").select("user_id,position_title")
      .eq("school_id",schoolId).eq("is_active",true).in("user_id",userIds);
    if(assignmentError) throw assignmentError;
    financeIds=(assignments||[]).filter((a:any)=>/(trésor|tresor|comptab|secrét|secretar)/i.test(a.position_title||"")).map((a:any)=>a.user_id);
  }
  return [...new Set(rows.filter((p:any)=>["school_founder","school_director"].includes(p.role)).map((p:any)=>p.user_id).concat(financeIds))];
}
async function notifySchool(admin:any,schoolId:string,title:string,message:string,kind:string,referenceId?:string|null){
  const ids=await recipients(admin,schoolId);
  if(ids.length) await admin.from("notifications").insert(ids.map((user_id:string)=>({
    user_id,school_id:schoolId,notification_type:kind,title,message,reference_id:referenceId||null
  })));
}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
  try{
    if(req.method!=="POST") return reply({error:"Méthode non autorisée."},405);
    const url=Deno.env.get("SUPABASE_URL")!,serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!serviceKey) return reply({error:"Configuration serveur incomplète."},500);
    const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
    if(!token) return reply({error:"Session requise."},401);
    const {data:auth,error:authError}=await admin.auth.getUser(token);
    if(authError||!auth.user) return reply({error:"Session invalide."},401);
    const {data:actor,error:profileError}=await admin.from("profiles")
      .select("user_id,role,school_id,display_name").eq("user_id",auth.user.id).maybeSingle();
    if(profileError||!actor) return reply({error:"Profil utilisateur introuvable."},403);
    const body=await req.json(),action=String(body.action||"");
    const isWebmaster=actor.role==="webmaster_admin"&&actor.school_id===null;
    if(action==="status"){
      if(!await canAccessBilling(admin,actor)) return reply({error:"Cette information est réservée aux fondateurs, directeurs, trésoriers, secrétaires et comptables de l’établissement."},403);
      const {data:sub,error}=await admin.from("school_subscriptions").select("*").eq("school_id",actor.school_id).maybeSingle();
      if(error||!sub) return reply({error:"État de l’abonnement indisponible."},500);
      const {data:declaration}=sub.last_declaration_id
        ? await admin.from("school_payment_declarations").select("id,status,declared_at").eq("id",sub.last_declaration_id).maybeSingle()
        : {data:null};
      const {data:school}=await admin.from("schools").select("school_code,school_login_code,province_code,location_status").eq("id",actor.school_id).maybeSingle();
      return reply({success:true,can_manage_billing:true,subscription:sub,declaration,school});
    }

    if(action==="localize"){
      if(actor.role!=="school_founder"||!actor.school_id) return reply({error:"Seul le compte fondateur peut valider la localisation sur place."},403);
      const latitude=Number(body.latitude),longitude=Number(body.longitude);
      if(!Number.isFinite(latitude)||latitude < -5||latitude > 3||!Number.isFinite(longitude)||longitude < 8||longitude > 15)
        return reply({error:"Coordonnées GPS hors du territoire attendu du Gabon."},400);
      const {data:school}=await admin.from("schools").select("id,school_code,school_login_code").eq("id",actor.school_id).maybeSingle();
      if(!school) return reply({error:"Établissement introuvable."},404);
      if(school.school_login_code) return reply({error:"La localisation de cet établissement est déjà validée.",school_code:school.school_code,school_login_code:school.school_login_code},409);
      const endpoint="https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=10&lat="+encodeURIComponent(latitude)+"&lon="+encodeURIComponent(longitude);
      const geoResponse=await fetch(endpoint,{headers:{"User-Agent":"WebSchool241/1.0 (support@ecoleenligne241.org)","Accept-Language":"fr"}});
      if(!geoResponse.ok) return reply({error:"Le service de géolocalisation n’a pas répondu. Réessayez dans un instant."},503);
      const geo=await geoResponse.json();
      if(String(geo?.address?.country_code||"").toLowerCase()!=="ga")
        return reply({error:"La position GPS détectée ne se trouve pas au Gabon."},400);
      const province=resolveProvince(geo.address||{});
      if(!province) return reply({error:"La province n’a pas pu être déterminée avec certitude. Vérifiez le signal GPS et réessayez."},422);
      const {data:result,error}=await admin.rpc("finalize_school_location",{
        p_school_id:actor.school_id,p_latitude:latitude,p_longitude:longitude,p_province_code:province[1],p_actor_id:actor.user_id
      });
      if(error||!result?.success) return reply({error:"Validation GPS impossible : "+(error?.message||"réponse incomplète")},500);
      return reply({...result,province:province[2],message:"Localisation validée. Votre matricule officiel et votre code court sont maintenant attribués."});
    }

    if(action==="declare-payment"){
      if(!await canAccessBilling(admin,actor)) return reply({error:"Cette action est réservée aux fondateurs, directeurs, trésoriers, secrétaires et comptables de l’établissement."},403);
      const {data:sub,error:subError}=await admin.from("school_subscriptions").select("id,status,last_declaration_id").eq("school_id",actor.school_id).maybeSingle();
      if(subError||!sub) return reply({error:"Abonnement introuvable."},404);
      if(sub.status==="paid") return reply({success:true,already_paid:true,message:"Votre abonnement est déjà régularisé."});
      if(sub.last_declaration_id){
        const {data:previous}=await admin.from("school_payment_declarations").select("id,status,declared_at").eq("id",sub.last_declaration_id).maybeSingle();
        if(previous?.status==="pending") return reply({success:true,pending:true,declaration_id:previous.id,message:"Votre déclaration est déjà transmise au Webmaster et attend sa validation."});
      }
      const {data:declaration,error:insertError}=await admin.from("school_payment_declarations")
        .insert({school_id:actor.school_id,declared_by:actor.user_id,status:"pending"})
        .select("id,declared_at").single();
      if(insertError||!declaration) return reply({error:"Votre déclaration n’a pas pu être enregistrée."},500);
      const {error:updateError}=await admin.from("school_subscriptions")
        .update({last_declaration_id:declaration.id,updated_at:new Date().toISOString()}).eq("school_id",actor.school_id);
      if(updateError) return reply({error:"Déclaration créée, mais son rattachement à l’abonnement a échoué. Contactez le Webmaster."},500);
      const {data:school}=await admin.from("schools").select("name,school_code").eq("id",actor.school_id).maybeSingle();
      const {data:webmasters}=await admin.from("profiles").select("user_id").eq("role","webmaster_admin").is("school_id",null);
      if(webmasters?.length) await admin.from("notifications").insert(webmasters.map((w:any)=>({
        user_id:w.user_id,school_id:actor.school_id,notification_type:"school_payment_declared",
        title:"Déclaration de régularisation",
        message:(school?.name||"Un établissement")+" ("+(school?.school_code||"matricule en attente")+") signale une régularisation en espèces. Vérifiez la remise des fonds.",
        reference_id:declaration.id
      })));
      return reply({success:true,declaration_id:declaration.id,message:"Merci d’avoir signalé votre régularisation. Le Webmaster prendra contact avec votre établissement pour vérifier et récupérer les fonds."});
    }

    if(action==="confirm-payment"||action==="reject-payment"){
      if(!isWebmaster) return reply({error:"Action réservée au Webmaster global."},403);
      const schoolId=String(body.school_id||"");
      if(!schoolId) return reply({error:"Établissement manquant."},400);
      const {data:school,error:schoolError}=await admin.from("schools").select("id,name,school_code").eq("id",schoolId).is("deleted_at",null).maybeSingle();
      if(schoolError||!school) return reply({error:"Établissement introuvable."},404);
      const {data:sub,error:subError}=await admin.from("school_subscriptions").select("*").eq("school_id",schoolId).maybeSingle();
      if(subError||!sub) return reply({error:"Abonnement introuvable."},404);
      const declarationId=String(body.declaration_id||sub.last_declaration_id||"");
      if(action==="confirm-payment"){
        const baseDate=[sub.paid_until,sub.trial_ends_at,sub.next_due_at].filter(Boolean).map((v:string)=>new Date(v).getTime()).reduce((a:number,b:number)=>Math.max(a,b),Date.now());
        const paidUntil=new Date(baseDate);paidUntil.setMonth(paidUntil.getMonth()+1);
        if(declarationId) await admin.from("school_payment_declarations").update({status:"confirmed",reviewed_by:actor.user_id,reviewed_at:new Date().toISOString()}).eq("id",declarationId).eq("school_id",schoolId);
        const {error:updateError}=await admin.from("school_subscriptions").update({
          status:"paid",paid_until:paidUntil.toISOString(),next_due_at:paidUntil.toISOString(),
          last_paid_at:new Date().toISOString(),confirmed_by:actor.user_id,confirmed_at:new Date().toISOString(),updated_at:new Date().toISOString()
        }).eq("school_id",schoolId);
        if(updateError) return reply({error:"Confirmation du paiement impossible : "+updateError.message},500);
        await notifySchool(admin,schoolId,"Abonnement régularisé","Le Webmaster a confirmé la réception de votre paiement. Toutes les fonctionnalités de votre établissement sont rétablies.","school_payment_confirmed",declarationId||null);
        return reply({success:true,status:"paid",paid_until:paidUntil.toISOString(),message:"Paiement confirmé. L’accès complet de l’établissement est rétabli."});
      }
      if(declarationId) await admin.from("school_payment_declarations").update({status:"not_received",reviewed_by:actor.user_id,reviewed_at:new Date().toISOString(),note:"Fonds non remis au Webmaster."}).eq("id",declarationId).eq("school_id",schoolId);
      await notifySchool(admin,schoolId,"Régularisation non confirmée","Le Webmaster n’a pas encore reçu les fonds. Votre abonnement reste à régulariser et les rappels continuent.","school_payment_not_received",declarationId||null);
      return reply({success:true,message:"Déclaration marquée comme non reçue. L’abonnement reste en attente de régularisation."});
    }
    return reply({error:"Action inconnue."},400);
  }catch(error){
    console.error("[school-billing]",error);
    return reply({error:error instanceof Error?error.message:"Erreur inattendue."},500);
  }
});