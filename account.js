import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const supabase=createClient('https://jmqkwxufvjvxwzankldy.supabase.co','sb_publishable_5vL57yZMXeGw5VIDOeiJkg_4qvZnHDt');
const $=id=>document.getElementById(id);
const {data:{session}}=await supabase.auth.getSession();
if(!session){location.href='auth.html?next='+encodeURIComponent('account.html');}
else{
 const meta=session.user.user_metadata||{};
 const identity=session.user.identities?.[0]?.identity_data||{};
 const name=meta.full_name||meta.name||meta.display_name||[meta.first_name,meta.last_name].filter(Boolean).join(' ')||identity.full_name||identity.name||(session.user.email||'').split('@')[0]||'Customer';
 const photo=meta.avatar_url||meta.picture||meta.photo_url||identity.avatar_url||identity.picture||identity.photo_url||'';
 $('fullName').value=name;
 $('phone').value=meta.phone||meta.mobile||'';
 $('location').value=meta.location||meta.city||'';
 $('photoFile').value='';
 $('email').value=session.user.email||'';
 renderProfile(name,session.user.email,photo);
}
function renderProfile(name,email,photo){
 $('previewName').textContent=name||'Your name';
 $('previewEmail').textContent=email||'';
 const initials=(name||'CP').trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()||'').join('')||'CP';
 $('profileInitials').textContent=initials;
 const img=$('profilePhoto');
 img.hidden=true;
 if(photo){img.onload=()=>{img.hidden=false;$('profileInitials').hidden=true;};img.onerror=()=>{img.hidden=true;$('profileInitials').hidden=false;};img.src=photo;}
}
$('fullName').addEventListener('input',()=>renderProfile($('fullName').value, $('email').value, ''));
$('photoFile').addEventListener('change',()=>{
 const file=$('photoFile').files?.[0];
 if(!file)return;
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>3*1024*1024){
  $('profileMessage').textContent='Choose a JPG, PNG or WEBP image up to 3 MB.';
  $('profileMessage').className='error';$('photoFile').value='';return;
 }
 const localUrl=URL.createObjectURL(file);
 renderProfile($('fullName').value,$('email').value,localUrl);
 $('profileMessage').textContent='Photo selected. Save your profile to upload it.';
 $('profileMessage').className='';
});
$('profileForm').addEventListener('submit',async e=>{
 e.preventDefault();
 const button=$('saveProfile'),message=$('profileMessage');
 const fullName=$('fullName').value.trim();
 const file=$('photoFile').files?.[0];
 if(!fullName){message.textContent='Please enter your full name.';message.className='error';return;}
 if(file&&(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>3*1024*1024)){message.textContent='Choose a JPG, PNG or WEBP image up to 3 MB.';message.className='error';return;}
 button.disabled=true;button.textContent=file?'Uploading photo…':'Saving…';message.textContent='';message.className='';
 let photoUrl=session.user.user_metadata?.avatar_url||session.user.user_metadata?.picture||session.user.user_metadata?.photo_url||'';
 if(file){
  const extension=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
  const path=session.user.id+'/avatar.'+extension;
  const {error:uploadError}=await supabase.storage.from('customer-avatars').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'3600'});
  if(uploadError){button.disabled=false;button.textContent='Save profile';message.textContent='Photo upload failed: '+uploadError.message;message.className='error';return;}
  photoUrl=supabase.storage.from('customer-avatars').getPublicUrl(path).data.publicUrl;
 }
 button.textContent='Saving details…';
 const {error}=await supabase.auth.updateUser({data:{full_name:fullName,name:fullName,phone:$('phone').value.trim(),location:$('location').value.trim(),avatar_url:photoUrl,picture:photoUrl}});
 button.disabled=false;button.textContent='Save profile';
 if(error){message.textContent='Could not save your profile: '+error.message;message.className='error';return;}
 renderProfile(fullName,session.user.email,photoUrl);
 $('photoFile').value='';
 message.textContent='Your profile and photo have been saved successfully.';
});
