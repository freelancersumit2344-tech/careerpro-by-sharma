(function () {
  function initCareerProGallery() {
    var grid = document.getElementById('templateGrid');
    if (!grid || grid.dataset.previewReady === '1') return;
    grid.dataset.previewReady = '1';
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.card'));
    var names = {classic:'ATS Classic',modern:'Modern',photo:'Professional Photo',sidebar:'Modern Sidebar',executive:'Executive',fresher:'Fresher','executive-photo':'Executive Professional Photo',minimal:'Minimal Clean',compact:'Compact ATS',tech:'Technology',creative:'Creative Accent',elegant:'Elegant Serif',graduate:'Graduate Plus',bold:'Bold Professional','executive-teal':'Executive Teal'};
    function getId(card) {
      var link = card.querySelector('a[href*="template="]');
      if (!link) return 'classic';
      var match = link.getAttribute('href').match(/[?&]template=([^&]+)/);
      return match ? decodeURIComponent(match[1]) : 'classic';
    }
    function resume(id) {
      var role = '<div class="rs-role">OPERATIONS MANAGER · BUSINESS SERVICES</div>';
      var contact = '<div class="rs-contact">Toronto, Canada · alex.morgan@example.com · +1 416 555 0142</div>';
      var summary = '<div class="rs-section"><b>PROFESSIONAL SUMMARY</b><p>Results-oriented professional with a record of leading teams, improving operations and delivering business priorities.</p></div>';
      var experience = '<div class="rs-section"><b>PROFESSIONAL EXPERIENCE</b><div class="rs-job">Senior Manager · Example Company</div><div class="rs-date">2022 – Present</div><p>Lead daily operations, coordinate stakeholders and improve service delivery.</p><div class="rs-job">Operations Executive · Previous Company</div><div class="rs-date">2019 – 2022</div><p>Managed workflows, maintained records and supported process improvements.</p></div>';
      var education = '<div class="rs-section"><b>EDUCATION</b><p><strong>Bachelor’s Degree</strong><br>University / College · 2019</p></div>';
      var skills = '<div class="rs-section"><b>CORE SKILLS</b><p>Team Leadership · Planning · Communication · Reporting · Problem Solving</p></div>';
      var credentials = '<div class="rs-section"><b>CERTIFICATIONS</b><p>Professional Development<br>Industry Training</p></div>';
      if (id === 'executive-teal') {
        return '<div class="resume-sheet-mini layout-executive-teal"><header class="rs-head"><div class="rs-head-copy"><div class="rs-name">ALEX MORGAN</div>'+role+contact+'</div><div class="rs-photo" aria-label="Photo placeholder"><i></i></div></header><section class="rs-teal-summary"><b>PROFILE SUMMARY</b><p>Business operations professional experienced in process improvement, team coordination and service delivery.</p></section><section class="rs-teal-competencies"><b>CORE COMPETENCIES</b><div class="rs-teal-pills"><span>Business Planning</span><span>Project Coordination</span><span>Operations</span><span>Process Improvement</span><span>Reporting</span><span>Stakeholder Support</span></div></section><section class="rs-teal-cert"><b>CERTIFICATIONS</b><p>Project Management · Business Analysis · Microsoft Excel</p></section><section class="rs-teal-achieve"><b>CAREER HIGHLIGHTS</b><p>Streamlined team workflows · Improved reporting accuracy · Supported cross-functional projects · Enhanced service quality</p></section><section class="rs-teal-experience"><b>WORK EXPERIENCE</b><p><strong>Operations Manager · Northstar Solutions</strong><br>2019 – Present</p><p>Managed operational reporting, coordinated teams and supported continuous improvement initiatives.</p></section><section class="rs-teal-bottom"><div><b>SOFT SKILLS</b><p>Leadership · Problem solving · Stakeholder communication</p></div><div><b>EDUCATION</b><p>Bachelor of Business Administration</p></div></section></div>';
      }
      if (id === 'executive-photo') {
        return '<div class="resume-sheet-mini layout-executive-photo"><div class="rs-head"><div class="rs-head-copy"><div class="rs-name">ALEX MORGAN</div>'+role+contact+'</div><div class="rs-photo" aria-label="Photo placeholder"><i></i></div></div><div class="rs-exec-grid"><main>'+summary+experience+education+'</main><aside>'+skills+credentials+'<div class="rs-section"><b>LEADERSHIP</b><p>Strategy · Team Development · Stakeholder Relations</p></div></aside></div></div>';
      }
      if (id === 'minimal') {
        return '<div class="resume-sheet-mini layout-minimal"><header class="rs-head"><div class="rs-name">Alex Morgan</div>'+role+contact+'</header><main>'+summary+experience+education+skills+credentials+'</main></div>';
      }
      if (id === 'compact') {
        return '<div class="resume-sheet-mini layout-compact"><header class="rs-head"><div class="rs-name">ALEX MORGAN</div>'+role+contact+'</header><main>'+summary+experience+skills+education+credentials+'</main></div>';
      }
      var cls = ({modern:'modern',photo:'photo',sidebar:'sidebar',executive:'executive',fresher:'fresher',classic:'classic',tech:'tech',creative:'creative',elegant:'elegant',graduate:'graduate',bold:'bold'})[id] || 'classic';
      return '<div class="resume-sheet-mini layout-'+cls+'"><div class="rs-head">'+((cls==='photo')?'<span class="rs-photo"><i></i></span>':'')+'<div class="rs-name">ALEX MORGAN</div>'+role+contact+'</div>'+summary+experience+education+skills+credentials+'</div>';
    }
    var dialog = document.createElement('div');
    dialog.id = 'templatePreviewDialog';
    dialog.setAttribute('role','dialog'); dialog.setAttribute('aria-modal','true');
    dialog.innerHTML = '<div class="dialog-panel"><div class="dialog-head"><h2 id="previewTitle">Resume preview</h2><button class="close-preview" type="button">Close ✕</button></div><div class="dialog-body" id="previewBody"></div><div class="dialog-foot"><p>Sample preview. Your own information will appear in Resume Studio.</p><a class="dialog-use" id="previewUse">Use this design →</a></div></div>';
    document.body.appendChild(dialog);
    function close(){dialog.classList.remove('open');document.body.style.overflow='';}
    dialog.querySelector('.close-preview').addEventListener('click',close);
    dialog.addEventListener('click',function(e){if(e.target===dialog)close();});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
    cards.forEach(function(card){
      var id=getId(card), name=names[id] || (card.querySelector('h2') ? card.querySelector('h2').textContent : 'Resume Design');
      var oldPreview=card.firstElementChild;
      var preview=document.createElement('div'); preview.className='gallery-preview'; preview.innerHTML=resume(id);
      if(oldPreview) card.replaceChild(preview,oldPreview); else card.insertBefore(preview,card.firstChild);
      var oldLink=card.querySelector('a[href*="template="]');
      if(oldLink){
        var actions=document.createElement('div'); actions.className='gallery-card-actions';
        var button=document.createElement('button'); button.type='button'; button.className='preview-action'; button.textContent='Preview full page';
        button.addEventListener('click',function(){
          document.getElementById('previewTitle').textContent=name+' · A4 preview';
          document.getElementById('previewBody').innerHTML=resume(id);
          document.getElementById('previewUse').href='resume-builder.html?template='+encodeURIComponent(id);
          dialog.classList.add('open'); document.body.style.overflow='hidden';
        });
        var use=oldLink.cloneNode(true); use.textContent='Use this design →';
        actions.appendChild(button); actions.appendChild(use); oldLink.parentNode.replaceChild(actions,oldLink);
      }
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',initCareerProGallery);
  else initCareerProGallery();
})();