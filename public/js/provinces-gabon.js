/* Web School 241 — découverte quotidienne des neuf provinces du Gabon.
   La photo de masques est un arrière-plan culturel générique, pas un logo
   et pas une attribution ethnique ou provinciale. */
(function(){
 "use strict";
 const provinces=[
  {name:"ESTUAIRE",capital:"Libreville"},
  {name:"HAUT-OGOOUÉ",capital:"Franceville"},
  {name:"MOYEN-OGOOUÉ",capital:"Lambaréné"},
  {name:"NGOUNIÉ",capital:"Mouila"},
  {name:"NYANGA",capital:"Tchibanga"},
  {name:"OGOOUÉ-IVINDO",capital:"Makokou"},
  {name:"OGOOUÉ-LOLO",capital:"Koulamoutou"},
  {name:"OGOOUÉ-MARITIME",capital:"Port-Gentil"},
  {name:"WOLEU-NTEM",capital:"Oyem"}
 ];
 function provinceDuJour(){
  const now=new Date();
  const start=Date.UTC(now.getFullYear(),0,1);
  const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  const day=Math.floor((today-start)/86400000);
  return {province:provinces[day%provinces.length],index:(day%provinces.length)+1};
 }
 function addProvinceDiscovery(){
  const screen=document.getElementById("welcomeScreen");
  const card=screen?.querySelector(".welcome-card");
  if(!screen||!card||card.querySelector(".welcome-province-discovery"))return;
  const parent=document.getElementById("welcomeParent");
  const section=document.createElement("section");
  section.className="welcome-province-discovery";
  section.setAttribute("aria-label","Découverte des neuf provinces du Gabon");
  const label=document.createElement("div");
  label.className="welcome-province-label";
  label.textContent="À LA DÉCOUVERTE DU GABON";
  const title=document.createElement("div");
  title.className="welcome-province-title";
  title.setAttribute("aria-live","polite");
  const capital=document.createElement("div");
  capital.className="welcome-province-capital";
  const caption=document.createElement("div");
  caption.className="welcome-province-caption";
  const credit=document.createElement("a");
  credit.className="welcome-province-credit";
  credit.href="https://commons.wikimedia.org/wiki/File:Mus%C3%A9e_africain_de_Gunsbach-Masques_du_Gabon.jpg";
  credit.target="_blank";
  credit.rel="noopener noreferrer";
  credit.textContent="Masques du Gabon — photo Ji-Elle, Wikimedia Commons, CC BY-SA 4.0";
  section.append(label,title,capital,caption,credit);
  if(parent?.parentNode===card)parent.insertAdjacentElement("afterend",section);
  else card.append(section);
  const today=provinceDuJour();
  title.textContent=today.province.name;
  capital.textContent=today.province.capital;
  caption.textContent="Chef-lieu · Province "+today.index+" sur 9";
  screen.classList.add("province-education-ready");
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addProvinceDiscovery,{once:true});
 else addProvinceDiscovery();
})();
