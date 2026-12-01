import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase=createClient('https://jmqkwxufvjvxwzankldy.supabase.co','sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt');
const $=id=>document.getElementById(id);
const {data:{session}}=await supabase.auth.getSession();
if(!session){location.href='auth.html?next='+encodeURIComponent('interview-prep.html');}
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function list(items){return Array.isArray(items)?items.map(x=>'<li>'+esc(x)+'</li>').join(''):'<li>Not provided</li>';}
function cards(items){if(!Array.isArray(items))return '';return items.map((item,i)=>'<article class="question"><strong>'+(i+1)+'. '+esc(item.question||'')+'</strong>'+(item.why_asked?'<p><b>Why asked:</b> '+esc(item.why_asked)+'</p>':'')+(item.answer_framework?'<p><b>Answer framework:</b> '+esc(item.answer_framework)+'</p>':'')+(item.what_to_personalise?'<p><b>Personalise with:</b> '+esc(item.what_to_personalise)+'</p>':'')+'</article>').join('');}
function render(data){
 const p=data.preparation||{};
 $('results').className='';
 $('results').innerHTML='<span class="pill">CAREERPRO AI GENERATED</span><div class="result-section"><h3>Interview focus</h3><p class="sub">'+esc(p.interview_focus||'')+'</p></div><div class="result-section"><h3>Likely interview questions</h3>'+cards(p.likely_questions)+'</div><div class="result-section"><h3>Role-specific questions</h3>'+cards(p.technical_or_role_questions)+'</div><div class="result-section"><h3>Behavioural questions</h3>'+cards(p.behavioural_questions)+'</div><div class="result-section"><h3>Questions to ask the interviewer</h3><ul>'+list(p.questions_to_ask_interviewer)+'</ul></div><div class="result-section"><h3>Preparation checklist</h3><ul>'+list(p.preparation_checklist)+'</ul></div><div class="result-section"><h3>Final tips</h3><ul>'+list(p.final_tips)+'</ul></div><p class="note">'+esc(data.privacy?.note||'Review and personalise all AI suggestions.')+'</p>';
}
$('prepForm').addEventListener('submit',async event=>{
 event.preventDefault();
 const role=$('role').value.trim(),experience=$('experience').value.trim(),jobDescription=$('jobDescription').value.trim();
 const message=$('message'),button=$('generate');
 if(!role){message.textContent='Please enter the job title or role.';message.className='error';return;}
 if(!$('aiConsent').checked){message.textContent='Please provide consent before AI processing.';message.className='error';return;}
 button.disabled=true;button.textContent='CareerPro AI is preparing your questions…';message.textContent='Generating a role-specific preparation pack…';message.className='';
 $('results').className='empty';$('results').textContent='Generating questions and answer frameworks…';
 try{
  const {data,error}=await supabase.functions.invoke('careerpro-ai-interview-prep',{body:{role,experience,job_description:jobDescription,consent_to_ai_processing:true}});
  if(error)throw new Error(data?.error||error.message||'AI preparation failed.');
  if(!data?.success||!data.preparation)throw new Error(data?.error||'AI preparation could not be completed.');
  render(data);message.textContent='Your interview preparation pack is ready.';
 }catch(error){message.textContent=error.message||'Unable to generate interview preparation.';message.className='error';$('results').className='empty';$('results').textContent='Please check your details and try again.';}
 finally{button.disabled=false;button.textContent='✦ Generate my AI interview prep';}
});