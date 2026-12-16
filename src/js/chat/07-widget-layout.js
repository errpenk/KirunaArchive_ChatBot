  function clamp(value,min,max){
    return Math.max(min,Math.min(max,value));
  }

  function isAdaptiveTouchChatLayout(){
    return document.documentElement.classList.contains('phone-app') || document.documentElement.classList.contains('tablet-app');
  }

  function getVisualViewportMetrics(){
    const vv=window.visualViewport;
    const width=Math.max(0,vv?.width||window.innerWidth||0);
    const height=Math.max(0,vv?.height||window.innerHeight||0);
    const left=vv?.offsetLeft||0;
    const top=vv?.offsetTop||0;
    return {
      width,
      height,
      left,
      top,
      right:left+width,
      bottom:top+height
    };
  }

  function syncPageChatViewport(){
    const page=document.getElementById('page-chat');
    const content=document.getElementById('content');
    if(!page||!content){
      return;
    }
    const viewport=getVisualViewportMetrics();
    const tablet=document.documentElement.classList.contains('tablet-app');
    // Without a keyboard, let CSS fill the viewport. The entrance animation moves
    // the shell, so measuring it here can leave a permanent gap on phones.
    if(!isAdaptiveTouchChatLayout()||window.innerHeight-viewport.height<=(tablet?120:1)){
      page.style.removeProperty('--chat-page-visible-height');
      page.style.removeProperty('height');
      return;
    }
    const contentRect=content.getBoundingClientRect();
    const height=viewport.bottom-contentRect.top;
    const visibleHeight=tablet?Math.max(260,height):clamp(height,260,Math.max(260,contentRect.height));
    page.style.setProperty('--chat-page-visible-height',visibleHeight+'px');
    page.style.height=visibleHeight+'px';
  }

  function syncChatViewportLayout(opts){
    syncPageChatViewport();
    if(state.panelOpen) positionPanel();
    if(opts?.scroll===false) return;
    requestAnimationFrame(()=>{
      scrollThreadToBottom(els.widgetThread,{force:true});
      scrollThreadToBottom(els.pageThread,{force:true});
      refreshRailLayout(els.widgetThread, els.widgetRail);
      refreshRailLayout(els.pageThread, els.pageRail);
    });
  }

  function getDefaultFabPos(){
    return {
      x:Math.max(12,window.innerWidth-36),
      y:Math.max(12,window.innerHeight-120)
    };
  }

  function applyFabPos(nextPos){
    const size=els.fab.offsetWidth||18;
    const x=clamp(nextPos.x,8,Math.max(8,window.innerWidth-size-8));
    const y=clamp(nextPos.y,8,Math.max(8,window.innerHeight-size-8));
    state.fabPos={x,y};
    els.fab.style.left=x+'px';
    els.fab.style.top=y+'px';
    if(state.panelOpen) positionPanel();
    if(els.welcome&&!els.welcome.hidden) positionWelcome();
  }

  function positionWelcome(){
    if(!els.welcome||els.welcome.hidden) return;
    const fab=els.fab.getBoundingClientRect();
    const width=els.welcome.offsetWidth;
    const height=els.welcome.offsetHeight;
    const left=clamp(fab.right-width,12,Math.max(12,window.innerWidth-width-12));
    const top=fab.top-height-12>=12 ? fab.top-height-12 : fab.bottom+12;
    els.welcome.style.left=left+'px';
    els.welcome.style.top=clamp(top,12,Math.max(12,window.innerHeight-height-12))+'px';
  }

  let welcomePage='';
  function maybeShowWelcome(){
    if(state.welcomeDismissed||window.__kirunaIsReload) return;
    const introVisible=['kiruna-intro-pending','kiruna-intro-active','kiruna-intro-exiting','kiruna-intro-revealing']
      .some(name=>document.body.classList.contains(name));
    if(introVisible) return;
    if(els.welcome.hidden){
      welcomePage=getCurrentPageName();
      els.welcome.hidden=false;
      positionWelcome();
    }else if(getCurrentPageName()!==welcomePage){
      dismissWelcome();
    }
  }
  const welcomeObserver=new MutationObserver(maybeShowWelcome);

  function dismissWelcome(){
    state.welcomeDismissed=true;
    if(els.welcome) els.welcome.hidden=true;
    welcomeObserver.disconnect();
  }

  function positionPanel(){
    const viewport=getVisualViewportMetrics();
    const phone=document.documentElement.classList.contains('phone-app');
    const inset=isAdaptiveTouchChatLayout()?10:16;
    // Keep the bottom edge above the soft keyboard, independent of the draggable launcher.
    const width=phone ? viewport.width*.85 : Math.min(420,viewport.width-2*inset);
    const height=phone ? viewport.height*.85 : Math.min(620,viewport.height-2*inset);
    els.panel.style.width=width+'px';
    els.panel.style.height=height+'px';
    els.panel.style.left=(viewport.left+inset)+'px';
    els.panel.style.top=(viewport.bottom-inset-height)+'px';
    scheduleChatEmptyOverlapState();
  }

  function openPanel(){
    dismissWelcome();
    state.panelOpen=true;
    document.documentElement.classList.add('chat-widget-open');
    acknowledgeChatFabNotice();
    positionPanel();
    els.panel.classList.add('open');
    if(!els.fab.classList.contains('open')) els.fab.classList.add('open');
    els.panel.setAttribute('aria-hidden','false');
    renderChatViews();
    syncChatViewportLayout({scroll:false});
    setTimeout(()=>{
      els.widgetInput.focus();
      syncChatViewportLayout();
    },80);
  }

  function closePanel(){
    state.panelOpen=false;
    document.documentElement.classList.remove('chat-widget-open');
    els.panel.classList.remove('open');
    els.fab.classList.remove('open');
    els.panel.classList.remove('chat-empty-overlap-hidden');
    els.panel.setAttribute('aria-hidden','true');
    syncChatViewportLayout({scroll:false});
  }

  window.closeFloatingChatPanel=closePanel;
  window.openFloatingChatPanel=openPanel;

  function togglePanel(){
    if(state.panelOpen) closePanel();
    else openPanel();
  }

  function normalizeTextareaHeight(textarea){
    if(!textarea)return;
    textarea.style.height='0px';
    textarea.style.height=Math.min(textarea.scrollHeight,144)+'px';
  }

  function syncWidgetDraftState(){
    if(!els.widgetThread) return;
    const hasDraft=!!normalizeSearchText(els.widgetInput?.value||'');
    els.widgetThread.classList.toggle('chat-has-draft',hasDraft);
  }

  function rectsOverlap(a,b,pad){
    const gap=pad||0;
    if(!a||!b||!a.width||!a.height||!b.width||!b.height) return false;
    return a.left < b.right + gap &&
      a.right > b.left - gap &&
      a.top < b.bottom + gap &&
      a.bottom > b.top - gap;
  }

  function updateChatRailClipState(rail,form){
    if(!rail||!form){
      return;
    }
    if(rail===els.pageRail&&document.querySelector('#page-chat .chat-page-shell')?.classList.contains('board-expanded')){
      rail.style.removeProperty('--chat-rail-bottom-cut');
      return;
    }
    const railRect=rail.getBoundingClientRect();
    const formRect=form.getBoundingClientRect();
    if(!railRect.width||!railRect.height||!formRect.width||!formRect.height){
      rail.style.removeProperty('--chat-rail-bottom-cut');
      return;
    }
    const overlap=Math.max(0,railRect.bottom-formRect.top);
    if(overlap>0){
      rail.style.setProperty('--chat-rail-bottom-cut',Math.ceil(overlap+1)+'px');
    }else{
      rail.style.removeProperty('--chat-rail-bottom-cut');
    }
  }

  function updateChatEmptyOverlapState(){
    if(!els.panel||!els.widgetThread) return;
    const adaptive=document.documentElement.classList.contains('phone-app')||
      document.documentElement.classList.contains('tablet-app');
    if(!adaptive||!state.panelOpen){
      els.panel.classList.remove('chat-empty-overlap-hidden');
      return;
    }

    els.panel.classList.remove('chat-empty-overlap-hidden');
    if(!threadHasOnlyEmptyState(els.widgetThread)){
      return;
    }

    const card=els.widgetThread.querySelector('.chat-empty-card');
    if(!card){
      return;
    }

    const cardRect=card.getBoundingClientRect();
    const railRect=els.widgetRail?.getBoundingClientRect();
    const formRect=els.widgetForm?.getBoundingClientRect();
    const shouldHide=rectsOverlap(cardRect,railRect,10)||rectsOverlap(cardRect,formRect,10);
    els.panel.classList.toggle('chat-empty-overlap-hidden',shouldHide);
  }

  function scheduleChatEmptyOverlapState(){
    requestAnimationFrame(()=>{
      requestAnimationFrame(()=>{
        updateChatRailClipState(els.widgetRail,els.widgetForm);
        updateChatRailClipState(els.pageRail,els.pageForm);
        updateChatEmptyOverlapState();
      });
    });
  }

  function threadHasOnlyEmptyState(thread){
    if(!thread||state.turns.length) return false;
    return thread.classList.contains('chat-empty-thread')||
      (!!thread.querySelector('.chat-empty')&&!thread.querySelector('.chat-turn'));
  }

  function scrollThreadToBottom(thread,opts){
    if(!thread)return;
    if(threadHasOnlyEmptyState(thread)){
      thread.scrollTop=0;
      syncRailActive(thread, thread._chatRail);
      return;
    }
    if(state.activeTurnId&&!opts?.force) return;
    // Keep the answer in view even when its source cards fill several screens.
    const reply=thread.lastElementChild;
    const question=reply?.previousElementSibling;
    const start=question&&question.offsetHeight<thread.clientHeight/3?question:reply;
    // Align the question bubble with its marker below the previous jump target.
    const inset=thread===els.pageThread&&start===question&&question?.previousElementSibling?30:8;
    thread.scrollTop=start?Math.max(0,start.offsetTop-inset):thread.scrollHeight;
    syncRailActive(thread, thread._chatRail);
  }
