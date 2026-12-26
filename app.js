(function(){
'use strict';
var SB_URL='https://euzioitdlrtsklpqkbco.supabase.co',SB_KEY='sb_publishable_b80N8ftCbFjQlBeRomv-TA_5wYd2UYh';
var CACHE='pf_cache_v1';
var $=function(s,r){return (r||document).querySelector(s)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function md(s){return esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')}
function vis(a){return (a||[]).filter(function(x){return x&&!x.hidden})}
function safeUrl(u){return /^https?:\/\//i.test(u||'')?u:''}
function monthYear(d){if(!d)return '';var t=new Date(d);return isNaN(t)?'':t.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}
function api(path){
 var c=new AbortController(),t=setTimeout(function(){c.abort()},7000);
 return fetch(SB_URL+'/rest/v1/'+path,{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},signal:c.signal}).then(function(r){clearTimeout(t);if(!r.ok)throw new Error('http '+r.status);return r.json()})
}
function load(){
 var local=fetch('data.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error('data');return r.json()});
 return Promise.all([local,api('site_settings?select=*&limit=1').catch(function(){return null}),api('blog_posts?select=*&order=published_at.desc.nullslast').catch(function(){return null})]).then(function(r){
  var s=r[0],live=!!(r[1]&&r[2]);
  return {settings:(r[1]&&r[1][0])||s.settings,sections:s.sections,posts:r[2]||s.posts,src:live?'live':'snapshot'};
 });
}
var data;
function patch(d){
 try{var s=d.settings||{};s.cv_url='';s.footer_tagline='Product Manager and Project Manager, Dhaka.'}catch(e){}
 return d;
}
function sec(kind,title){return (data.sections||[]).filter(function(s){return s.is_visible!==false&&s.kind===kind&&(!title||s.title===title)})}
function find(kind,title){var r=sec(kind).filter(function(s){return !title||s.section_key===title||s.title===title||((s.title+' '+(s.title_highlight||'')).trim()===title)});return r[0]}
function block(id,title,sub,inner){return '<section class="block" id="'+id+'" aria-labelledby="'+id+'-h"><div class="wrap"><h2 id="'+id+'-h">'+esc(title)+'</h2>'+(sub?'<p class="sub">'+esc(sub)+'</p>':'')+inner+'</div></section>'}
function tags(a){a=vis(a.map?a.map(function(t){return typeof t==='string'?{t:t}:t}):[]);return a.length?'<ul class="tags">'+a.map(function(x){return '<li>'+esc(x.t)+'</li>'}).join('')+'</ul>':''}
function hero(){
 var h=find('hero'),c=(h&&h.content)||{},s=data.settings||{};
 var exp=find('experience'),cur=exp&&vis(exp.content.entries)[0];
 $('#eyebrow').textContent='Product Manager · Project Manager'+(s.location?' · '+s.location:'');
 $('#h1').textContent='Product Manager and Project Manager for fintech, healthtech and AI-enabled products.';
 $('#lead').textContent=c.intro||'';
 var cta='<a class="btn" href="#work" data-go="work">See selected work</a>';
 if(s.email)cta+='<a class="btn ghost" href="mailto:'+esc(s.email)+'">Email me</a>';
 if(safeUrl(s.linkedin_url))cta+='<a class="btn ghost" href="'+esc(s.linkedin_url)+'" rel="noopener">LinkedIn</a>';
 $('#cta').innerHTML=cta;
 $('#proof').innerHTML=vis(c.highlights).map(function(x){return '<div><dt>'+esc(x.value)+'</dt><dd>'+esc(x.label)+'</dd></div>'}).join('');
 var cv=$('#cv-top');if(cv&&s.email){cv.href='mailto:'+s.email;cv.textContent='Email me';cv.hidden=false}
 $('#tagline').textContent=s.footer_tagline||'';
 $('#copy').textContent=s.copyright_text||'';
 var ds=$('#datasrc');ds.hidden=!/[?&]src/.test(location.search);ds.textContent=data.src==='live'?'Live from database':data.src==='snapshot'?'Saved copy':'Cached copy';
}
function lenses(){
 var sk=find('skills');if(!sk)return '';
 function cat(t){return vis(sk.content.categories).filter(function(c){return c.title===t})[0]}
 var p=cat('Product Management'),d=cat('Delivery & Process Design'),t=cat('Technical Understanding');
 if(!p&&!d)return '';
 function card(title,line,c){return '<article class="card"><h3>'+esc(title)+'</h3><p class="muted">'+esc(line)+'</p>'+(c?'<ul class="tags">'+vis(c.skills.map(function(x){return {t:x}})).map(function(x){return '<li>'+esc(x.t)+'</li>'}).join('')+'</ul>':'')+'</article>'}
 return block('lenses','Product management and project management','At Celloscope I set product direction and run delivery. At Brain Station 23 I ran delivery and shaped requirements and roadmaps with clients.','<div class="grid g2">'+card('Product management','Direction, requirements and roadmaps.',p)+card('Project management','Delivery systems, gates and reporting.',d)+'</div>');
}
function about(){
 var s=find('about');if(!s)return '';
 return block('about','About','','<div class="prose" style="margin-top:14px">'+(s.content.paragraphs||[]).map(function(p){return '<p>'+md(p)+'</p>'}).join('')+'</div>');
}
function impact(){
 var s=find('custom_cards','impact');if(!s)return '';
 return block('impact','Impact at a glance',s.subtitle,'<div class="grid g3">'+vis(s.content.cards).map(function(c){return '<article class="card"><p class="big">'+esc(c.title)+'</p><p>'+esc(c.text)+'</p>'+tags(c.tags||[])+'</article>'}).join('')+'</div>');
}
function projects(){
 var s=find('projects');if(!s)return '';
 var ps=vis(s.content.projects);
 function card(p,i){
  return '<article class="card" '+(i>=6?'data-extra hidden':'')+'><p class="meta">'+esc(p.year)+' · '+esc(p.role)+(p.users?' · '+esc(p.users)+' users':'')+'</p><h3>'+esc(p.title)+'</h3>'+tags(p.tags||[])+
  '<div class="kv"><div><b>Problem</b>'+esc(p.problem)+'</div><div><b>What was built</b>'+esc(p.solution)+'</div><div><b>Outcome</b>'+esc(p.impact)+'</div></div>'+
  (vis((p.contributions||[]).map(function(x){return {t:x}})).length?'<details><summary>My contribution</summary><ul>'+p.contributions.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></details>':'')+'</article>';
 }
 return block('work','Selected work',s.subtitle,'<div class="grid g2">'+ps.map(card).join('')+'</div>'+(ps.length>6?'<p class="more"><button class="btn ghost" type="button" id="showmore">Show all '+ps.length+' projects</button></p>':''));
}
function practice(){
 var out='';
 var a=find('custom_cards','delivery-model'),w=find('custom_text','ai-method'),b=find('product_thinking');
 if(a)out+='<h3 style="margin-top:34px">How I run delivery</h3>'+(a.subtitle?'<p class="sub">'+esc(a.subtitle)+'</p>':'')+'<div class="grid g3">'+vis(a.content.cards).map(function(c){return '<article class="card"><h3>'+esc(c.title)+'</h3><p>'+esc(c.text)+'</p>'+tags(c.tags||[])+'</article>'}).join('')+'</div>';
 if(b)out+='<h3 style="margin-top:44px">How I build products</h3>'+(b.content.quote?'<p class="quote">'+esc(b.content.quote)+'</p>':'')+'<ol class="steps">'+vis(b.content.steps).map(function(x){return '<li><b>'+esc(x.title)+'</b><span class="muted">'+esc(x.description)+'</span></li>'}).join('')+'</ol>';
 if(w)out+='<h3 style="margin-top:44px">Working with AI</h3><div class="prose" style="margin-top:14px">'+(w.content.paragraphs||[]).map(function(p){return '<p>'+md(p)+'</p>'}).join('')+'</div>';
 return out?block('how','How I work','',out):'';
}
function experience(){
 var s=find('experience');if(!s)return '';
 return block('experience','Experience',s.subtitle,'<div class="timeline">'+vis(s.content.entries).map(function(e){
  return '<article class="tl"><div class="when"><div>'+esc(e.period)+'</div><div>'+esc(e.location)+'</div></div><div><h3>'+esc(e.role)+' · '+esc(e.company)+'</h3><p>'+esc(e.summary)+'</p>'+(vis((e.points||[]).map(function(x){return {t:x}})).length?'<details><summary>What I did</summary><ul>'+e.points.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></details>':'')+'</div></article>'}).join('')+'</div>');
}
function skills(){
 var s=find('skills');if(!s)return '';
 return block('skills','Skills',s.subtitle,'<div class="grid g3">'+vis(s.content.categories).map(function(c){return '<article class="card skillcat"><h3>'+esc(c.title)+'</h3><ul class="tags">'+c.skills.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ul></article>'}).join('')+'</div>');
}
function writing(){
 var s=find('blog'),max=(s&&s.content&&s.content.max_posts)||12;
 var ps=(data.posts||[]).filter(function(p){return p.published!==false&&safeUrl(p.external_url)}).slice(0,max);
 if(!ps.length)return '';
 return block('writing',(s&&s.title)||'Writing',s&&s.subtitle,'<ul class="posts">'+ps.map(function(p){return '<li><a href="'+esc(p.external_url)+'" target="_blank" rel="noopener"><time datetime="'+esc(p.published_at||'')+'">'+esc(monthYear(p.published_at))+'</time><h3>'+esc(p.title)+'</h3><span class="go">Read on LinkedIn ↗</span></a></li>'}).join('')+'</ul>');
}
function extras(){
 return sec('custom_text').filter(function(s){return s.section_key!=='ai-method'}).map(function(s){return block('x-'+s.id,s.title,s.subtitle,'<div class="prose" style="margin-top:14px">'+(s.content.paragraphs||[]).map(function(p){return '<p>'+md(p)+'</p>'}).join('')+'</div>')}).join('')+
  sec('custom_cards').filter(function(s){return s.section_key!=='impact'&&s.section_key!=='delivery-model'}).map(function(s){return block('x-'+s.id,s.title,s.subtitle,'<div class="grid g3">'+vis(s.content.cards).map(function(c){return '<article class="card"><h3>'+esc(c.title)+'</h3><p>'+esc(c.text)+'</p></article>'}).join('')+'</div>')}).join('');
}
function contact(){
 var s=find('contact'),c=(s&&s.content)||{},st=data.settings||{};
 var links='<ul class="links">'+(st.email?'<li>Email: <a href="mailto:'+esc(st.email)+'">'+esc(st.email)+'</a></li>':'')+(safeUrl(st.linkedin_url)?'<li><a href="'+esc(st.linkedin_url)+'" rel="noopener">LinkedIn</a></li>':'')+(safeUrl(st.github_url)?'<li><a href="'+esc(st.github_url)+'" rel="noopener">GitHub</a></li>':'')+'</ul>';
 var form=c.show_form===false?'':'<form id="cf" novalidate><label>Name<input name="name" autocomplete="name" required maxlength="120"></label><label>Email<input name="email" type="email" autocomplete="email" required maxlength="200"></label><label>Message<textarea name="message" required maxlength="4000"></textarea></label><div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div><button class="btn" type="submit">'+esc(c.button_label||'Send message')+'</button><p class="status" id="cs" role="status" aria-live="polite"></p></form>';
 return block('contact',c.connect_title||'Get in touch','','<div class="contact"><div><p>'+esc(c.connect_text||'')+'</p>'+links+'</div>'+form+'</div>');
}
function nav(){
 var items=[['work','Work'],['how','How I work'],['experience','Experience'],['writing','Writing'],['contact','Contact']].filter(function(i){return $('#'+i[0])});
 $('#nav').innerHTML=items.map(function(i){return '<a href="#'+i[0]+'" data-go="'+i[0]+'">'+i[1]+'</a>'}).join('');
}
function wire(){
 document.addEventListener('click',function(e){
  var a=e.target.closest('[data-go],[data-skip]');
  if(a){e.preventDefault();var id=a.hasAttribute('data-skip')?'main':a.getAttribute('data-go'),el=document.getElementById(id);if(el){el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});if(id==='main')el.focus({preventScroll:true});try{history.replaceState(null,'',location.pathname+location.search)}catch(x){}}}
 });
 var sm=$('#showmore');if(sm)sm.addEventListener('click',function(){document.querySelectorAll('[data-extra]').forEach(function(n){n.hidden=false});sm.parentNode.remove()});
 var cf=$('#cf');if(cf)cf.addEventListener('submit',submit);
 var secs=['work','how','experience','writing','contact'].map(function(i){return $('#'+i)}).filter(Boolean);
 if('IntersectionObserver' in window){var io=new IntersectionObserver(function(en){en.forEach(function(x){if(x.isIntersecting){document.querySelectorAll('#nav a').forEach(function(a){a.removeAttribute('aria-current')});var l=document.querySelector('#nav a[data-go="'+x.target.id+'"]');if(l)l.setAttribute('aria-current','true')}})},{rootMargin:'-40% 0px -55% 0px'});secs.forEach(function(s){io.observe(s)})}
}
function submit(e){
 e.preventDefault();var f=e.target,st=$('#cs'),b=f.querySelector('button');
 var v={name:f.name.value.trim(),email:f.email.value.trim(),message:f.message.value.trim()};
 st.className='status';
 if(!v.name||!/^\S+@\S+\.\S+$/.test(v.email)||!v.message){st.textContent='Please fill in your name, a valid email and a message.';st.classList.add('err');return}
 if(f.company.value){st.textContent='Message sent. Thank you.';st.classList.add('ok');f.reset();return}
 b.disabled=true;st.textContent='Sending…';
 fetch(SB_URL+'/rest/v1/contact_submissions',{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify([v])}).then(function(r){
  if(r.ok){st.textContent="Message sent. I'll get back to you soon.";st.classList.add('ok');f.reset();return}
  return r.text().then(function(t){throw new Error(t)});
 }).catch(function(err){
  st.classList.add('err');st.textContent=/too many/i.test(String(err.message))?'You have already sent a message in the last hour. Please try again later.':'Could not send the message. Please email me instead.';
 }).then(function(){b.disabled=false});
}
function theme(){
 var root=document.documentElement;
 try{var t=localStorage.getItem('pf_theme');if(t)root.setAttribute('data-theme',t)}catch(e){}
 $('#theme').addEventListener('click',function(){
  var cur=root.getAttribute('data-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'),n=cur==='dark'?'light':'dark';
  root.setAttribute('data-theme',n);try{localStorage.setItem('pf_theme',n)}catch(e){}
 });
}
function render(){
 hero();
 $('#sections').innerHTML=lenses()+about()+impact()+projects()+practice()+experience()+skills()+writing()+extras()+contact();
 nav();wire();
}
theme();
$('#lead').innerHTML='<span class="skel"></span><span class="skel" style="width:70%"></span>';
load().then(function(d){data=patch(d);render()}).catch(function(){
 $('#lead').textContent='The content could not be loaded right now. You can reach me on LinkedIn.';
});
})();
