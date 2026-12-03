(function () {
  function initCareerProGallery() {
    var grid = document.getElementById('templateGrid');
    if (!grid || grid.dataset.previewReady === '1') return;
    grid.dataset.previewReady = '1';
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.card'));
    var names = {classic:'ATS Classic',modern:'Modern',photo:'Professional Photo',sidebar:'Modern Sidebar',executive:'Executive',fresher:'Fresher','executive-photo':'Executive Professional Photo',minimal:'Minimal Clean',compact:'Compact ATS',tech:'Technology',creative:'Creative Accent',elegant:'Elegant Serif',graduate:'Graduate Plus',bold:'Bold Professional'};
    function getId(card) {
      var link = card.querySelector('a[href*="template="]');
      if (!link) return 'classic';
      var match = link.getAttribute('href').match(/[?&]template=([^&]+)/);
      return match ? decodeURIComponent(match[1]) : 'classic';
    }
    function resume(id) {
      var cls = ({modern:'modern',photo:'photo',sidebar:'sidebar',executive:'executive',fresher:'fresher','executive-photo':'executive-photo',minimal:'minimal',compact:'compact',tech:'tech',creative:'creative',elegant:'elegant',graduate:'graduate',bold:'bold'})[id] || 'classic';
      return '<div class="resume-sheet-mini layout-'+cls+'"><div class="rs-head">'+((cls==='photo'||cls==='executive-photo')?'<span class="rs-photo"><i></i></span>':'')+'<div class="rs-name">ALEX MORGAN</div><div class="rs-role">SENIOR PROFESSIONAL · BUSINESS OPERATIONS</div><div class="rs-contact">New Delhi, India · alex@email.com · +91 98765 43210</div></div><div class="rs-section"><b>PROFESSIONAL SUMMARY</b><p>Results-oriented professional experienced in delivering projects, improving processes and collaborating across teams.</p></div><div class="rs-columns"><div><div class="rs-section"><b>WORK EXPERIENCE</b><div class="rs-job">Senior Manager · Example Company</div><div class="rs-date">2022 – Present</div><p>Lead daily operations, coordinate stakeholders and deliver business priorities.</p><div class="rs-job">Operations Executive · Previous Company</div><div class="rs-date">2019 – 2022</div><p>Managed activities, maintained records and improved processes.</p><div class="rs-section"><b>EDUCATION</b><p>Bachelor’s Degree<br>University / College · 2019</p></div></div><div><div class="rs-section"><b>KEY SKILLS</b><p>Team Leadership<br>Communication<br>Planning<br>Problem Solving<br>Reporting</p></div><div class="rs-section"><b>CERTIFICATIONS</b><p>Professional Development<br>Industry Training</p></div></div></div></div>';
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