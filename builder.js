const $ = id => document.getElementById(id);
let photoData = "";
function escapeHTML(v){return String(v||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function val(id){const e=$(id);return e?e.value.trim():"";}
function addEntry(type,values={}){
 const exp=type==="exp",host=$(exp?"experienceList":"educationList");if(!host)return;
 const fields=exp?[["role","Job title","e.g. HR Manager"],["company","Company","Company name"],["dates","Dates","Jan 2023 – Present"],["details","Responsibilities & achievements","Add responsibilities and measurable results"]]:[["degree","Degree / qualification","e.g. B.Com"],["school","Institution","College / University"],["year","Year","2024"],["eduDetails","Additional details","Optional"]];
 const card=document.createElement("div");card.className="repeat-card";
 card.innerHTML='<button class="remove" type="button">Remove ×</button><div class="field-grid">'+fields.map(([k,l,ph])=>k==="details"||k==="eduDetails"?`<label class="wide">${l}<textarea rows="3" data-key="${k}" placeholder="${ph}">${escapeHTML(values[k])}</textarea></label>`:`<label>${l}<input data-key="${k}" placeholder="${ph}" value="${escapeHTML(values[k])}"></label>`).join("")+"</div>";
 card.querySelector(".remove").addEventListener("click",()=>{card.remove();render();});card.querySelectorAll("input,textarea").forEach(e=>e.addEventListener("input",render));host.appendChild(card);render();
}
function entries(id){const h=$(id);return h?[...h.querySelectorAll(".repeat-card")].map(c=>Object.fromEntries([...c.querySelectorAll("[data-key]")].map(e=>[e.dataset.key,e.value.trim()]))).filter(x=>Object.values(x).some(Boolean)):[];}
function setText(id,value,placeholder){const e=$(id);if(e)e.textContent=value||placeholder||"";}
function showSection(sectionId,fieldId){const s=$(sectionId);if(s)s.style.display=!!val(fieldId)?"block":"none";}
function render(){
 setText("pName",val("name"),"Your Name");setText("pTitle",val("title"),"Professional Title");setText("pContact",[val("email"),val("phone"),val("location")].filter(Boolean).join(" · "),"Email · Phone · Location");
 setText("pSummary",val("summary"),"Add your professional summary.");
 for(const [field,out,section] of [["competencies","pCompetencies","competencySection"],["certifications","pCertifications","certificationSection"],["achievements","pAchievements","achievementSection"],["timeline","pTimeline","timelineSection"],["softSkills","pSoftSkills","softSkillsSection"]]){setText(out,val(field));showSection(section,field);}
 const ex=entries("experienceList"),ed=entries("educationList");
 if($("pExperience"))$("pExperience").innerHTML=ex.length?ex.map(x=>`<div class="entry"><strong>${escapeHTML(x.role)}${x.company?" | "+escapeHTML(x.company):""}</strong><div class="meta">${escapeHTML(x.dates)}</div><p>${escapeHTML(x.details)}</p></div>`).join(""):"<p>Add your work experience.</p>";
 if($("pEducation"))$("pEducation").innerHTML=ed.length?ed.map(x=>`<div class="entry"><strong>${escapeHTML(x.degree)}${x.school?" | "+escapeHTML(x.school):""}</strong><div class="meta">${escapeHTML(x.year)}</div><p>${escapeHTML(x.eduDetails)}</p></div>`).join(""):"<p>Add your education.</p>";
 const photo=$("pPhoto");if(photo){photo.src=photoData;photo.classList.toggle("visible",!!photoData);}
}
document.addEventListener("DOMContentLoaded",()=>{
 ["name","title","email","phone","location","summary","competencies","certifications","achievements","timeline","softSkills"].forEach(id=>$(id)?.addEventListener("input",render));
 $("photo")?.addEventListener("change",e=>{const f=e.target.files?.[0];if(!f){photoData="";render();return;}if(!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>5*1024*1024){alert("Choose a JPG, PNG or WebP image under 5 MB.");e.target.value="";return;}const r=new FileReader();r.onload=()=>{photoData=r.result;render();};r.readAsDataURL(f);});
 $("addExperience")?.addEventListener("click",()=>addEntry("exp"));$("addEducation")?.addEventListener("click",()=>addEntry("edu"));
 document.querySelectorAll(".template").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".template").forEach(x=>x.classList.remove("active"));b.classList.add("active");const r=$("resume");["classic","modern","photo","sidebar","executive","fresher","executive-photo"].forEach(n=>r.classList.remove("template-"+n));r.classList.add("template-"+b.dataset.template);}));
 $("download")?.addEventListener("click",()=>alert("Paid downloads are not active yet. Secure payment integration is required."));
 if($("year"))$("year").textContent=new Date().getFullYear();render();
});
