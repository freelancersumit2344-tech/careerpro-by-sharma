(function(){
  const mount=document.getElementById('careerpro-global-header');
  if(!mount)return;
  const path=location.pathname.split('/').pop()||'index.html';
  const tools=[
    {label:'ATS Score',href:'resume-builder.html#basic-ats-checker',keys:'ats score checker resume score'},
    {label:'Cover Letter',href:'cover-letter.html',keys:'cover letter writing'},
    {label:'Interview Prep',href:'interview-prep.html',keys:'interview preparation questions'},
    {label:'Aptitude Test',href:'aptitude-test.html',keys:'aptitude test quantitative logical reasoning verbal ability'},
    {label:'Templates',href:'templates.html',keys:'resume templates formats'},
    {label:'LinkedIn & Naukri Optimizer',href:'profile-optimizer.html',keys:'linkedin naukri profile optimization'}
  ];
  const jobs=[{label:'Job Tracker',href:'job-tracker.html',keys:'job tracker applications'}];
  const allLinks=[
    {label:'Home',href:'index.html',keys:'home careerpro'},
    {label:'Resume',href:'resume-builder.html',keys:'resume builder studio cv'},
    ...tools,...jobs,
    {label:'Plans',href:'pricing.html',keys:'plans pricing subscription'}
  ];
  const active=(href)=>path===href.split('#')[0];
  const dropdown=(label,id,items,icon)=>'<div class="cp-nav-group"><button class="cp-nav-trigger" type="button" aria-expanded="false" aria-controls="'+id+'"><span class="cp-nav-icon">'+icon+'</span>'+label+'<span class="cp-chevron">⌄</span></button><div class="cp-dropdown" id="'+id+'" hidden>'+items.map(x=>'<a class="cp-dropdown-item" href="'+x.href+'" '+(active(x.href)?'aria-current="page"':'')+'><span class="cp-dropdown-icon">'+x.icon+'</span><span><b>'+x.label+'</b><small>'+x.description+'</small></span></a>').join('')+'</div></div>';
  const toolItems=[
    {...tools[0],icon:'▥',description:'Check and improve your resume score'},
    {...tools[1],icon:'✉',description:'Create professional cover letters'},
    {...tools[2],icon:'☏',description:'Practise interview questions'},
    {...tools[3],icon:'✦',description:'Test quantitative, logical and verbal skills'},
    {...tools[4],icon:'▦',description:'Ready-to-use resume templates'},
    {label:'LinkedIn & Naukri Optimizer',href:'profile-optimizer.html',keys:'linkedin naukri profile optimization',icon:'✦',description:'Generate recruiter-friendly profile content'}
  ];
  const jobItems=[{...jobs[0],icon:'▣',description:'Track your job applications'}];
  const isDashboard=path==='dashboard.html';
  const user=isDashboard
    ? '<div class="cp-user" id="customerMenu"><button class="cp-user-trigger" id="customerMenuButton" type="button" aria-expanded="false" aria-controls="customerMenuPanel"><span class="cp-user-avatar"><span id="headerCustomerInitials">CP</span><img id="headerCustomerPhoto" alt="" hidden></span><span class="cp-user-name" id="headerCustomerName">Customer</span><span>⌄</span></button><div class="cp-user-panel" id="customerMenuPanel" hidden><a href="account.html">Customer profile</a><a href="billing-usage.html">Billing &amp; Usage</a><button class="cp-logout" id="signout" type="button">Log out</button></div></div>'
    : '<a class="cp-dashboard-link" href="auth.html">Sign In / Sign Up</a>';
  mount.innerHTML='<header class="cp-header"><div class="cp-header-inner"><a class="cp-brand" href="index.html" aria-label="CareerPro by Sharma home"><span class="cp-brand-mark">CP</span><span class="cp-brand-name">CareerPro<small>BY SHARMA</small></span></a><button class="cp-menu-toggle" id="cpMenuToggle" type="button" aria-label="Open navigation" aria-expanded="false">☰</button><nav class="cp-nav" id="cpNav"><a class="cp-nav-link" href="index.html" '+(path==='index.html'?'aria-current="page"':'')+'>⌂ <span>Home</span></a><a class="cp-nav-link" href="resume-builder.html" '+(active('resume-builder.html')?'aria-current="page"':'')+'>▤ <span>Resume</span></a>'+dropdown('Career Tools','cpCareerMenu',toolItems,'▱')+dropdown('Job Search','cpJobsMenu',jobItems,'▣')+'<a class="cp-nav-link" href="pricing.html" '+(active('pricing.html')?'aria-current="page"':'')+'>♛ <span>Plans</span></a></nav><form class="cp-search" id="cpSearch" role="search"><input id="cpSearchInput" type="search" placeholder="Search tools, templates, jobs…" autocomplete="off" aria-label="Search CareerPro"><button type="submit" aria-label="Search">⌕</button><div class="cp-search-results" id="cpSearchResults"></div></form><div class="cp-header-actions">'+user+'</div></div></header>';
  // Load the refreshed shared stylesheet without requiring edits to every page.
  const oldStyle=document.querySelector('link[href*="site-header.css"]');
  if(oldStyle){const fresh=document.createElement('link');fresh.rel='stylesheet';fresh.href='site-header.css?v=4';document.head.appendChild(fresh);}
  const nav=document.getElementById('cpNav'),menuToggle=document.getElementById('cpMenuToggle');
  menuToggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');menuToggle.setAttribute('aria-expanded',String(open));menuToggle.textContent=open?'×':'☰';});
  document.querySelectorAll('.cp-nav-trigger').forEach(btn=>btn.addEventListener('click',e=>{
    e.stopPropagation();const panel=document.getElementById(btn.getAttribute('aria-controls'));const opening=panel.hidden;
    document.querySelectorAll('.cp-dropdown').forEach(p=>p.hidden=true);
    document.querySelectorAll('.cp-nav-trigger').forEach(b=>b.setAttribute('aria-expanded','false'));
    panel.hidden=!opening;btn.setAttribute('aria-expanded',String(opening));
  }));
  const form=document.getElementById('cpSearch'),input=document.getElementById('cpSearchInput'),results=document.getElementById('cpSearchResults');
  function renderResults(){const q=input.value.trim().toLowerCase();if(!q){results.classList.remove('open');results.innerHTML='';return;}const found=allLinks.filter(x=>(x.label+' '+x.keys).toLowerCase().includes(q));results.innerHTML=found.length?found.map(x=>'<a href="'+x.href+'">'+x.label+'</a>').join(''):'<a href="pricing.html">No matching tool — view plans</a>';results.classList.add('open');}
  input.addEventListener('input',renderResults);
  form.addEventListener('submit',e=>{e.preventDefault();const first=allLinks.find(x=>(x.label+' '+x.keys).toLowerCase().includes(input.value.trim().toLowerCase()));if(first)location.href=first.href;else renderResults();});
  document.addEventListener('click',e=>{if(!form.contains(e.target))results.classList.remove('open');if(!e.target.closest('.cp-nav-group')){document.querySelectorAll('.cp-dropdown').forEach(p=>p.hidden=true);document.querySelectorAll('.cp-nav-trigger').forEach(b=>b.setAttribute('aria-expanded','false'));}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelectorAll('.cp-dropdown').forEach(p=>p.hidden=true);document.querySelectorAll('.cp-nav-trigger').forEach(b=>b.setAttribute('aria-expanded','false'));results.classList.remove('open');}});
})();