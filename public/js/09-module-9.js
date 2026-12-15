
const schoolCashMoney=n=>new Intl.NumberFormat("fr-FR",{maximumFractionDigits:0}).format(Number(n)||0)+" FCFA";
const schoolCashCategoryLabel=v=>({school_fees:"Frais scolaires",registration:"Inscription",canteen:"Cantine",transport:"Transport",salary:"Personnel / salaires",supplies:"Fournitures",maintenance:"Entretien",other:"Autre"})[v]||v||"Autre";
const schoolCashMethodLabel=v=>({cash:"Espèces",bank_transfer:"Virement bancaire",mobile_money:"Mobile money (saisi manuellement)",cheque:"Chèque",other:"Autre"})[v]||v||"Autre";
async function loadSchoolCashbook(){
 const host=$("schoolCashEntries");if(!host||!currentProfile?.school_id)return;
 host.innerHTML='<div class="empty">Chargement du journal…</div>';
 const allowed=["school_founder","school_director"].includes(currentProfile.role)||(currentProfile.role==="school_staff"&&/(comptab|tr[eé]sor)/i.test(currentProfile.position_title||""));
 if(!allowed){host.innerHTML='<div class="empty">Accès réservé à la fondatrice / au fondateur et aux responsables financiers habilités.</div>';return}
 const {data,error}=await client.from("school_cash_entries").select("id,entry_type,category,description,amount_cfa,payment_method,reference,occurred_at,created_at").eq("school_id",currentProfile.school_id).order("occurred_at",{ascending:false}).limit(100);
 if(error){host.innerHTML='<div class="empty">Journal indisponible : '+escapeHtml(error.message)+'</div>';return}
 const rows=data||[],income=rows.filter(x=>x.entry_type==="income").reduce((a,x)=>a+Number(x.amount_cfa||0),0),expense=rows.filter(x=>x.entry_type==="expense").reduce((a,x)=>a+Number(x.amount_cfa||0),0);
 $("schoolCashIncome").textContent=schoolCashMoney(income);$("schoolCashExpense").textContent=schoolCashMoney(expense);$("schoolCashBalance").textContent=schoolCashMoney(income-expense);$("schoolCashCount").textContent=String(rows.length);
 host.innerHTML=rows.length?rows.map(x=>'<article style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line)"><div style="min-width:0"><strong>'+escapeHtml(x.description||"Opération")+'</strong><small style="display:block;color:var(--muted)">'+escapeHtml(schoolCashCategoryLabel(x.category))+' · '+escapeHtml(schoolCashMethodLabel(x.payment_method))+' · '+new Date(x.occurred_at||x.created_at).toLocaleDateString("fr-FR")+(x.reference?" · Réf. "+escapeHtml(x.reference):"")+'</small></div><strong style="white-space:nowrap;color:'+(x.entry_type==="income"?"#176b45":"#a33a3a")+'">'+(x.entry_type==="income"?"+":"−")+schoolCashMoney(x.amount_cfa)+'</strong></article>').join(""):'<div class="empty">Aucune opération enregistrée pour cet établissement.</div>';
}
if($("schoolCashDate"))$("schoolCashDate").value=new Date().toISOString().slice(0,10);
$("refreshSchoolCashbook")?.addEventListener("click",loadSchoolCashbook);
$("schoolCashEntryForm")?.addEventListener("submit",async e=>{
 e.preventDefault();
 const allowed=["school_founder","school_director"].includes(currentProfile?.role)||(currentProfile?.role==="school_staff"&&/(comptab|tr[eé]sor)/i.test(currentProfile?.position_title||""));
 if(!allowed){$("schoolCashMessage").textContent="Vous n’êtes pas autorisé à enregistrer une opération de caisse.";return}
 const btn=$("schoolCashSave"),msg=$("schoolCashMessage"),amount=Number($("schoolCashAmount").value);
 if(!Number.isSafeInteger(amount)||amount<=0){msg.textContent="Saisissez un montant entier positif en FCFA.";return}
 btn.disabled=true;msg.textContent="Enregistrement de l’opération…";
 try{
  const {error}=await client.from("school_cash_entries").insert({school_id:currentProfile.school_id,entry_type:$("schoolCashType").value,category:$("schoolCashCategory").value,description:$("schoolCashDescription").value.trim(),amount_cfa:amount,payment_method:$("schoolCashMethod").value,reference:$("schoolCashReference").value.trim()||null,occurred_at:new Date($("schoolCashDate").value+"T12:00:00").toISOString(),created_by:currentUser.id});
  if(error)throw error;
  msg.textContent="Opération enregistrée dans le registre de l’établissement.";e.target.reset();$("schoolCashDate").value=new Date().toISOString().slice(0,10);await loadSchoolCashbook();
 }catch(err){msg.textContent="Enregistrement impossible : "+(err.message||String(err))}
 finally{btn.disabled=false}
});
