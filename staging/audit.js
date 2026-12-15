(async()=>{const R={w:innerWidth,url:location.pathname,errs:[]};
window.addEventListener('error',e=>R.errs.push(String(e.message)));window.addEventListener('unhandledrejection',e=>R.errs.push('rej '+String(e.reason)));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function overflow(){const W=document.documentElement.clientWidth;const out=[];
 document.querySelectorAll('body *').forEach(el=>{const r=el.getBoundingClientRect();if(r.width===0||r.right<=W+1)return;
  let p=el.parentElement,clip=false;while(p&&p!==document.body){const cs=getComputedStyle(p);if(/(auto|scroll|hidden|clip)/.test(cs.overflowX)){clip=true;break}p=p.parentElement}
  if(!clip&&getComputedStyle(el).position!=='fixed')out.push((el.tagName+'.'+(el.className&&el.className.baseVal!==undefined?el.className.baseVal:el.className)+'#'+el.id).slice(0,60)+' r='+Math.round(r.right))});
 return {scrollW:document.documentElement.scrollWidth,W,n:out.length,top:out.slice(0,8)}}
R.ovReview=overflow();
const views=[...document.querySelectorAll('[id^="v-"]')].map(v=>v.id.slice(2));R.views={};
for(const v of views){location.hash=v;await sleep(150);const on=[...document.querySelectorAll('[id^="v-"]')].filter(x=>getComputedStyle(x).display!=='none').map(x=>x.id);R.views[v]=on.join(',');R['ov_'+v]=overflow().n}
location.hash='';await sleep(100);
const thm=[...document.querySelectorAll('button')].find(b=>/^(Dark|Light) mode$/.test(b.textContent.trim()));
if(thm){const t0=document.documentElement.dataset.theme||'(none)';thm.click();await sleep(50);R.theme=[t0,document.documentElement.dataset.theme,localStorage.getItem('bioTheme'),thm.textContent];R.ovDark=overflow().n;
 // contrast check: count text elements whose color equals background
 thm.click();}
const abl=document.querySelector('button.abl');if(abl){let opened=null;const o=window.open;window.open=function(){opened=o.apply(this,arguments);return opened};abl.click();await sleep(300);
 try{R.abl=opened?(opened.document.querySelector('iframe')||{}).src:'no window'}catch(e){R.abl='err '+e.message}try{opened&&opened.close()}catch(e){}window.open=o}
const ai=document.querySelector('[data-ai]');if(ai){location.hash='test';await sleep(100);const b=document.querySelector('#v-test [data-ai]')||ai;b.click();await sleep(300);const out=b.closest('.q,.card,li,div').parentElement.querySelector('.show');R.aiMsg=(document.querySelector('.ai-out.show,.aiout.show,.show')||{}).textContent;R.aiMsg=R.aiMsg&&R.aiMsg.slice(0,90);R.viewAfterAi=location.hash}
const un=document.querySelector('#unlNew');if(un){un.click();await sleep(300);R.unl=(document.querySelector('#unlQ')||{}).textContent.slice(0,90)}
// hub perf
const cv=document.querySelector('#fx');if(cv){let n=0;const t0=performance.now();await new Promise(res=>{function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else res()}requestAnimationFrame(f)});R.raf=n;R.canvas=[cv.width,cv.height,devicePixelRatio];
 const cd=document.querySelector('#cd');R.cd=cd&&cd.textContent;
 R.cards=[...document.querySelectorAll('.card')].map(c=>{const r=c.getBoundingClientRect();return Math.round(r.left)+','+Math.round(r.top)+' '+Math.round(r.width)});R.wrap=Math.round(document.querySelector('.wrap').getBoundingClientRect().width)}
R.imgs=[...document.querySelectorAll('img')].filter(i=>!i.complete||!i.naturalWidth).length;
const pre=document.createElement('pre');pre.id='audit';pre.textContent='AUDIT'+JSON.stringify(R)+'END';document.body.appendChild(pre);})();
