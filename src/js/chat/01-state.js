import { createArchiveIndex, searchArchiveIndex, archiveSourceFromHit, archiveExcerpts } from "../archive-search.js";

(function(){
  const CHAT_HISTORY_KEY='kiruna_chat_history_v1';
  const CHAT_FAB_KEY='kiruna_chat_fab_position_v1';
  const CHAT_MAX_TURNS=48;
  const MAX_SOURCE_CARDS=6;
  const AI_SOURCE_CARD_LIMIT=3;
  const CHAT_API_ENDPOINT=new URL('api/chat',document.baseURI).pathname;
  const CHAT_ARCHIVE_ANSWER_ENDPOINT=new URL('api/archive-answer',document.baseURI).pathname;
  const CHAT_WEAK_WEB_ENDPOINT=new URL('api/weak-web-search',document.baseURI).pathname;
  const state={
    turns:loadTurns(),
    requestInFlight:false,
    panelOpen:false,
    activeTurnId:null,
    pendingWeakSuggestion:null,
    pendingExternalSuggestion:null,
    pendingEngineSearch:null,
    fabPos:loadFabPos(),
    drag:null,
    suppressFabClick:false,
    welcomeDismissed:false
  };
  let chatSourceReturnState=null;
  let chatActiveTurnTimer=null;
  let chatFabStatusTimer=null;

  const els={
    fab:document.getElementById('chat-fab'),
    welcome:document.getElementById('chat-welcome'),
    panel:document.getElementById('chat-panel'),
    panelClose:document.getElementById('chat-close-btn'),
    panelOpenPage:document.getElementById('chat-open-page-btn'),
    widgetRail:document.getElementById('chat-widget-rail'),
    pageRail:document.getElementById('chat-page-rail'),
    pageSourceRail:document.getElementById('chat-page-source-rail'),
    widgetThread:document.getElementById('chat-widget-thread'),
    pageThread:document.getElementById('chat-page-thread'),
    widgetForm:document.getElementById('chat-widget-form'),
    pageForm:document.getElementById('chat-page-form'),
    widgetInput:document.getElementById('chat-widget-input'),
    pageInput:document.getElementById('chat-page-input'),
    widgetSend:document.getElementById('chat-widget-send'),
    pageSend:document.getElementById('chat-page-send'),
    sourceReturnBtn:document.getElementById('chat-source-return-btn'),
    widgetLoadingHint:document.getElementById('chat-widget-loading-hint'),
    pageLoadingHint:document.getElementById('chat-page-loading-hint')
  };

  function isChatOpenedForNotice(){
    return state.panelOpen || document.body.classList.contains('on-chat');
  }

  function setChatFabStatus(mode){
    if(!els.fab) return;
    els.fab.classList.remove('fab-status-thinking','fab-status-success','fab-status-unread');
    if(mode) els.fab.classList.add('fab-status-'+mode);
  }

  function clearChatFabStatusTimer(){
    clearTimeout(chatFabStatusTimer);
    chatFabStatusTimer=null;
  }

  function markChatThinking(){
    clearChatFabStatusTimer();
    setChatFabStatus('thinking');
  }

  function markChatResponseReady(){
    clearChatFabStatusTimer();
    setChatFabStatus('success');
    chatFabStatusTimer=setTimeout(()=>{
      chatFabStatusTimer=null;
      if(state.requestInFlight) return;
      setChatFabStatus(isChatOpenedForNotice()?null:'unread');
    },1000);
  }

  function acknowledgeChatFabNotice(){
    if(state.requestInFlight) return;
    clearChatFabStatusTimer();
    setChatFabStatus(null);
  }
  window.acknowledgeChatFabNotice=acknowledgeChatFabNotice;

  let _loadingTimer=null, _loadingTimerSecs=0;
  function startLoadingTimer(){
    _loadingTimerSecs=0;
    clearInterval(_loadingTimer);
    _loadingTimer=setInterval(()=>{
      _loadingTimerSecs++;
      const msg=_loadingTimerSecs+'s · You can close this window and come back later';
      [els.widgetLoadingHint,els.pageLoadingHint].forEach(el=>{
        if(el){el.textContent=msg;el.classList.add('visible');}
      });
    },1000);
  }
  function stopLoadingTimer(){
    clearInterval(_loadingTimer);_loadingTimer=null;
    [els.widgetLoadingHint,els.pageLoadingHint].forEach(el=>{
      if(el){el.textContent='';el.classList.remove('visible');}
    });
  }


  function keepChatLastVisible(){
  const thread = state.panelOpen
      ? els.widgetThread
      : els.pageThread;

  const form = state.panelOpen
      ? els.widgetForm
      : els.pageForm;

  if(!thread || !form) return;

  if(threadHasOnlyEmptyState(thread)){
    thread.style.removeProperty('paddingBottom');
    thread.style.removeProperty('scrollPaddingBottom');
    thread.scrollTop = 0;
    return;
  }

  const reserve = form.offsetHeight + 30;

  thread.style.paddingBottom = reserve + 'px';
  thread.style.scrollPaddingBottom = reserve + 'px';

  requestAnimationFrame(()=>{
    thread.scrollTop = thread.scrollHeight;
  });
}




  if(!els.fab||!els.panel||!els.widgetThread||!els.pageThread)return;
  [els.widgetInput,els.pageInput].forEach(inp=>{
    if(!inp) return;
    inp.addEventListener('focus',()=>{
      setTimeout(keepChatLastVisible,250);
    });
    inp.addEventListener('input',keepChatLastVisible);
  });
  if(window.visualViewport){
    visualViewport.addEventListener('resize',()=>{
      setTimeout(keepChatLastVisible,80);
    });
  }




  const LOCAL_CHAT_TEXT_SELECTOR='h1,h2,h3,h4,p,li,.sec-title,.sub,.src-title,.src-group-label,.dc-h2,.dc-p,.dc-chart-title,.dc-chart-desc';
  let localArchiveIndex=null;
  let activeArchiveContainerHighlight=null;
  let activeArchiveContainerHighlightKey='';
  let activeArchiveInlineHighlight=null;
  let activeArchiveInlineHighlightKey='';
  let chatSourceReturnAnchor=null;
  let activeChatJumpHighlight=null;
  let chatSourceReturnRetryTimer=null;
  let outsideDocFlashTimers=[];
  let archiveHighlightRefreshToken=0;
  let archiveHighlightRefreshTimers=[];
  function loadTurns(){
    try{localStorage.removeItem(CHAT_HISTORY_KEY);}catch(e){}
    return [];
  }


  function loadFabPos(){
    try{
      const raw=localStorage.getItem(CHAT_FAB_KEY);
      const parsed=raw?JSON.parse(raw):null;
      if(parsed&&Number.isFinite(parsed.x)&&Number.isFinite(parsed.y)) return parsed;
    }catch(e){}
    return null;
  }

  function saveFabPos(){
    try{
      if(state.fabPos) localStorage.setItem(CHAT_FAB_KEY,JSON.stringify(state.fabPos));
    }catch(e){}
  }

  function clearChatActiveTurn(resetTurn){
    if(chatActiveTurnTimer){
      clearTimeout(chatActiveTurnTimer);
      chatActiveTurnTimer=null;
    }
    if(resetTurn&&state.activeTurnId){
      state.activeTurnId=null;
      syncAllRailStates();
    }
  }

  function pulseChatActiveTurn(turnId,duration){
    clearChatActiveTurn(false);
    state.activeTurnId=turnId||null;
    syncAllRailStates();
    if(!turnId) return;
    chatActiveTurnTimer=setTimeout(()=>{
      chatActiveTurnTimer=null;
      if(state.activeTurnId===turnId){
        state.activeTurnId=null;
        syncAllRailStates();
      }
    }, Math.max(0, Number(duration)||500));
  }
