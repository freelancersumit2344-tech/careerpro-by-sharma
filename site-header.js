(function(){
  const mount=document.getElementById('careerpro-global-header');
  if(!mount)return;
  const path=location.pathname.split('/').pop()||'index.html';
  const links=[
    {label:'Resume Studio',href:'resume-builder.html',keys:'resume builder studio cv'},
    {label:'ATS Score',href:'ats-pricing.html',keys:'ats score checker resume score'},
    {label:'Cover Letter',href:'cover-letter.html',keys:'cover letter writing'},
    {label:'Interview Prep',href:'interview-prep.html',keys:'interview preparation questions'},
    {label:'Job Tracker',href:'job-tracker.html',keys:'job tracker applications'},
    {label:'Templates',href:'templates.html',keys:'resume templates formats'},
    {label:'Plans',href:'pricing.html',keys:'plans pricing subscription'}
  ];
  const isDashboard=path==='dashboard.html';
  const nav=links.map(x=>'<a href="'+x.href+'" '+(path===x.href?'aria-current="page"':'')+' data-search="'+x.keys+'">'+x.label+'</a>').join('');
  const user=isDashboard
    ? '<div class="cp-user"><button class="cp-user-trigger" id="customerMenuButton" type="button" aria-expanded="false" aria-controls="customerMenuPanel"><span class="cp-user-avatar"><span id="headerCustomerInitials">CP</span><img id="headerCustomerPhoto" alt="" hidden></span><span class="cp-user-name" id="headerCustomerName">Customer</span><span>⌄</span></button><div class="cp-user-panel" id="customerMenuPanel" hidden><a href="account.html">Customer profile</a><a href="billing-usage.html">Billing &amp; Usage</a><button class="cp-logout" id="signout" type="button">Log out</button></div></div>'
    : '<a class="cp-dashboard-link" href="dashboard.html">My Dashboard</a>';
  mount.innerHTML='<header class="cp-header"><div class="cp-header-inner"><a class="cp-brand" href="index.html" aria-label="CareerPro by Sharma home"><span class="cp-brand-mark">CP</span><span class="cp-brand-name">CareerPro<small>BY SHARMA</small></span></a><nav class="cp-nav" id="cpNav">'+nav+'</nav><form class="cp-search" id="cpSearch" role="search"><input id="cpSearchInput" type="search" placeholder="Search CareerPro tools" autocomplete="off" aria-label="Search CareerPro tools"><button type="submit" aria-label="Search">⌕</button><div class="cp-search-results" id="cpSearchResults"></div></form><div class="cp-header-actions">'+user+'<button class="cp-menu-toggle" id="cpMenuToggle" type="button" aria-label="Open navigation" aria-expanded="false">☰</button></div></div></header>';
  const toggle=document.getElementById('cpMenuToggle'),navEl=document.getElementById('cpNav');
  toggle.addEventListener('click',()=>{const open=navEl.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open));toggle.textContent=open?'×':'☰';});
  const form=document.getElementById('cpSearch'),input=document.getElementById('cpSearchInput'),results=document.getElementById('cpSearchResults');
  function renderResults(){const q=input.value.trim().toLowerCase();if(!q){results.classList.remove('open');results.innerHTML='';return;}const found=links.filter(x=>(x.label+' '+x.keys).toLowerCase().includes(q));results.innerHTML=found.length?found.map(x=>'<a href="'+x.href+'">'+x.label+'</a>').join(''):'<a href="pricing.html">No matching tool — view all plans</a>';results.classList.add('open');}
  input.addEventListener('input',renderResults);form.addEventListener('submit',e=>{e.preventDefault();const first=links.find(x=>(x.label+' '+x.keys).toLowerCase().includes(input.value.trim().toLowerCase()));if(first)location.href=first.href;else renderResults();});
  document.addEventListener('click',e=>{if(!form.contains(e.target))results.classList.remove('open');});
  const userBtn=document.getElementById('customerMenuButton'),panel=document.getElementById('customerMenuPanel');
  if(userBtn&&panel){userBtn.addEventListener('click',()=>{const open=panel.hidden;panel.hidden=!open;userBtn.setAttribute('aria-expanded',String(open));});document.addEventListener('click',e=>{if(!e.target.closest('.cp-user')){panel.hidden=true;userBtn.setAttribute('aria-expanded','false');}});}
})();