// Injected into each page. All competitive intervals use a single device's monotonic clock.
export const experienceScript = String.raw`(function installExperience() {
  const themeKey = 'gameShelfTheme';
  const now = () => performance.timeOrigin + performance.now();
  window.shelfClock = {
    now,
    paint(start) { return requestAnimationFrame(() => { if(!document.hidden)start(now()); }); },
    elapsed(start, event) {
      const at = event?.timeStamp;
      const end = at > 0 && at <= performance.now() ? performance.timeOrigin + at : now();
      return Math.max(0, Math.round(end - start));
    },
  };
  function applyTheme() {
    const explicit = localStorage.getItem(themeKey);
    document.documentElement.dataset.theme = explicit || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);
  window.addEventListener('storage', applyTheme);
  document.addEventListener('DOMContentLoaded', () => {
    const embedded = window !== parent;
    const get = id => document.getElementById(id);
    const button = (label, action) => { const b=document.createElement('button'); b.type='button'; b.textContent=label; b.onclick=action; return b; };
    function request(kind) {
      if(embedded) parent.postMessage({request:kind,match:location.hash.slice(1)},location.origin);
      else if(kind==='leave') location.assign('/');
      else get('again')?.click();
    }
    if (!embedded) {
      const settings=document.createElement('dialog');
      settings.className='shelfDialog';
      settings.setAttribute('aria-label','Settings');
      const title=document.createElement('h2');title.textContent='Settings';
      const theme=button('',()=>{localStorage.setItem(themeKey,document.documentElement.dataset.theme==='light'?'dark':'light');applyTheme();labels();});
      const quick=button('',()=>theme.click());
      function labels(){const dark=document.documentElement.dataset.theme==='dark';theme.textContent=dark?'Dark mode: on':'Dark mode: off';theme.setAttribute('aria-pressed',String(dark));quick.textContent=dark?'☀ Light':'☾ Dark';}
      labels();
      const header=document.querySelector('header')||document.body;
      const sound=get('soundSwitch');
      const reset=button('Reset room scores',()=>{window.requestShelfAction?.('reset');settings.close();});
      settings.append(title,theme);if(sound)settings.append(sound);if(location.pathname==='/')settings.append(reset);
      settings.append(button('Done',()=>settings.close()));document.body.append(settings);
      const open=button('Settings',()=>{labels();reset.disabled=document.documentElement.dataset.roomReady!=='true';settings.showModal();});
      if(header===document.body)header.prepend(open,quick);else header.append(quick,open);
    }
    if(!get('again'))return;
    const dialog=document.createElement('dialog');dialog.className='shelfDialog outcome';dialog.setAttribute('aria-label','Match result');
    const title=document.createElement('h2'),detail=document.createElement('p');
    const leave=button('Back to all games',()=>{dialog.close();request('leave');});
    const replay=button('Play again',()=>{dialog.close();request('replay');});
    dialog.append(title,detail,replay,leave,button(location.pathname==='/chess'?'Review board':'View game',()=>dialog.close()));document.body.append(dialog);
    let reported=null;
    window.shelfResult=(round,summary,description='')=>{
      if (!summary){reported=null;if(dialog.open)dialog.close();return;}
      if(reported===round)return;
      reported=round;title.textContent=summary;detail.textContent=description;dialog.showModal();
    };
    document.addEventListener('click',event=>{
      if(embedded && event.target.closest('#again')){event.preventDefault();event.stopImmediatePropagation();request('replay');}
    },true);
  });
})();`;
export const experienceStyles = `
.shelfDialog{color:#213931;background:#fffaf1;border:1px solid #bdcaba;border-radius:20px;padding:26px;max-width:min(90vw,440px);box-shadow:0 16px 55px #09171244}
.shelfDialog::backdrop{background:#15242691}.shelfDialog h2{margin:0 0 14px;font:700 36px/1.1 Georgia}.shelfDialog button,header>button{font:600 15px system-ui;min-height:42px;border:1px solid #a6b9aa;border-radius:12px;padding:8px 13px;cursor:pointer}.shelfDialog button{margin:4px}.outcome button:first-of-type{background:#205947;color:#fff}.outcome{border-top:6px solid #3a9271}#proposal{width:100%;padding:9px;border-radius:9px;background:#ffe9b7;color:#312409}#proposal button{margin-left:6px}
html[data-theme=dark]{color-scheme:dark;background:#13211e}html[data-theme=dark] body,html[data-theme=dark] body.shelfHome{background:#13211e;color:#edf3ed}
html[data-theme=dark] :is(.room,.card,.panel,.shelfDialog,main>section){background:#22352e;color:#edf3ed;border-color:#426051}
html[data-theme=dark] :is(.shelfHome .details small,#meta,#side,#status){color:#c8e4dc!important}html[data-theme=dark] #calc{background:#22352e;border-color:#668478}html[data-theme=dark] #question{color:#f6f5e9}html[data-theme=dark] #status{background:#23382f}
html[data-theme=dark] :is(input,select,.shelfDialog button,header>button){background:#263e36;color:#f7f9ef;border-color:#668478}
html[data-theme=dark] body[data-phase=go],html[data-theme=dark] body[data-phase=go] #pad{background:#127342}
body.three #board button{position:relative}body.three #board button[data-mark=O]::before{content:"";position:absolute;inset:21%;border:clamp(4px,.8vw,8px) solid currentColor;border-radius:50%}
body.three #board button[data-mark=X]::before,body.three #board button[data-mark=X]::after{content:"";position:absolute;top:47%;left:15%;width:70%;height:7%;min-height:4px;background:currentColor;border-radius:8px;transform:rotate(45deg)}body.three #board button[data-mark=X]::after{transform:rotate(-45deg)}
`;
