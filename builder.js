const $ = id => document.getElementById(id);
let expCount=0, eduCount=0;
function addEntry(type, values={}) {
  const isExp=type==='exp', host=$(isExp?'experienceList':'educationList'), id=++(isExp?expCount:eduCount);
  const card=document.createElement('div'); card.className='repeat-card';
  const fields=isExp
    ? [['role','Job title','e.g. HR Executive'],['company','Company','Company name'],['dates','Dates','Jan 2023 – Present'],['details','Responsibilities / achievements','Describe your work and results']]
    : [['degree','Degree / qualification','e.g. B.Com'],['school','Institution','College / University'],['year','Year','2024'],['eduDetails','Additional details','Optional']];
  card.innerHTML='<button class="remove" type="button">Remove ×</button><div class="field-grid">'+fields.map(([key,label,ph])=>`<label class="${key==='details'||key==='eduDetails'?'wide':''}">${label}${key==='details'||key==='eduDetails'?'<textarea rows="2" data-key="'+key+'" placeholder="'+ph+'">'+(values[key]||'')+'</textarea>':'<input data-key="'+key+'" placeholder="'+ph+'" value="'+(values[key]||'')+'">'}</label>`).join('')+'</div>';
  card.querySelector('.remove').onclick=()=>{card.remove();render()};
  card.querySelectorAll('input,textarea').forEach(el=>el.addEventListener('input',render));
  host.appendChild(card); render();
}
function val(id){return $(id).value.trim()}
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function entries(host){return [...$(host).querySelectorAll('.repeat-card')].map(c=>Object.fromEntries([...c.querySelectorAll('[data-key]')].map(e=>[e.dataset.key,e.value.trim()]))).filter(o=>Object.values(o).some(Boolean))}
function render(){
 $('pName').textContent=val('name')||'Your Name';$('pTitle').textContent=val('title')||'Professional Title';
 $('pContact').textContent=[val('email'),val('phone'),val('location')].filter(Boolean).join('  ·  ')||'Email · Phone · Location';
 $('pSummary').textContent=val('summary')||'Add a short professional summary to introduce your profile.';
 const ex=entries('experienceList'), ed=entries('educationList');
 $('pExperience').innerHTML=ex.length?ex.map(x=>`<div class="entry"><strong>${esc(x.role||'Job title')} ${x.company?'| '+esc(x.company):''}</strong><div class="meta">${esc(x.dates||'')}</div><p>${esc(x.details||'')}</p></div>`).join(''):'<p>Add your work experience here.</p>';
 $('pEducation').innerHTML=ed.length?ed.map(x=>`<div class="entry"><strong>${esc(x.degree||'Qualification')} ${x.school?'| '+esc(x.school):''}</strong><div class="meta">${esc(x.year||'')}</div><p>${esc(x.eduDetails||'')}</p></div>`).join(''):'<p>Add your education details here.</p>';
 $('pSkills').textContent=val('skills')||'Add relevant skills separated by commas.';
 $('pExtras').textContent=val('extras');$('extraSection').style.display=val('extras')?'block':'none';
}
document.querySelectorAll('input,textarea').forEach(el=>el.addEventListener('input',render));
$('addExperience').onclick=()=>addEntry('exp');$('addEducation').onclick=()=>addEntry('edu');
document.querySelectorAll('.template').forEach(b=>b.onclick=()=>{document.querySelectorAll('.template').forEach(x=>x.classList.remove('active'));b.classList.add('active');$('resume').classList.toggle('modern',b.dataset.template==='modern')});
$('download').onclick=()=>alert('Paid downloads are not active yet. We are connecting secure checkout so your document is released only after payment is verified.');
$('reset').onclick=()=>{['name','title','email','phone','location','summary','skills','extras'].forEach(id=>$(id).value=({name:'Your Name',title:'Your Professional Title',summary:'Motivated professional with a strong foundation in communication, problem-solving and teamwork. Eager to contribute skills and deliver meaningful results.',skills:'Communication, Problem Solving, Teamwork, MS Excel'}[id]||''));$('experienceList').innerHTML='';$('educationList').innerHTML='';render()};
$('year').textContent=new Date().getFullYear();
addEntry('exp',{role:'Your Job Title',company:'Company Name',dates:'Jan 2023 – Present',details:'Add your key responsibilities and achievements.'});
addEntry('edu',{degree:'Your Qualification',school:'College / University',year:'2022'});
render();
