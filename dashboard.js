import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase=createClient('https://jmqkwxufvjvxwzankldy.supabase.co','sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt');
const $=id=>document.getElementById(id);
const {data:{session}}=await supabase.auth.getSession();
if(!session){location.href='auth.html?next='+encodeURIComponent('dashboard.html');}
else{
 $('welcome').textContent=`Signed in as ${session.user.email}`;
 const {data:resumes,error}=await supabase.from('resumes').select('id,title,updated_at').order('updated_at',{ascending:false});
 if(error)$('resumeList').textContent=error.message;
 else if(!resumes?.length)$('resumeList').textContent='No saved resumes yet. Create your first resume to see it here.';
 else $('resumeList').innerHTML=resumes.map(r=>`<div class="item"><div><strong>${safe(r.title||'My Resume')}</strong><div class="muted">Last updated: ${new Date(r.updated_at).toLocaleString()}</div></div><a class="btn" href="resume-builder.html?id=${encodeURIComponent(r.id)}">Open / Edit</a></div>`).join('');
 const {data:orders, error:orderError}=await supabase.from('orders').select('id,amount_inr,status,created_at').order('created_at',{ascending:false});
 if(orderError)$('orders').textContent='Orders will be shown here once order access is configured.';
 else if(orders?.length)$('orders').innerHTML=orders.map(o=>`<div class="item"><div><strong>Order ${safe(o.id.slice(0,8))}</strong><div class="muted">₹${Number(o.amount_inr).toLocaleString('en-IN')} · ${new Date(o.created_at).toLocaleDateString()}</div></div><span>${safe(o.status)}</span></div>`).join('');
}
function safe(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('signout').addEventListener('click',async()=>{await supabase.auth.signOut();location.href='auth.html';});
