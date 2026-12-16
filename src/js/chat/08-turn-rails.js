  function buildTurnMarkers(){
    return state.turns
      .filter(turn=>turn.role==='user')
      .map(turn=>({id:turn.id,question:turn.text||''}));
  }

  function renderPageSourceRail(){
    const rail=els.pageSourceRail;
    if(!rail) return;
    const links=state.turns.flatMap(turn=>
      turn.role==='assistant'&&!turn.pending&&Array.isArray(turn.sources)
        ? turn.sources.slice(0,MAX_SOURCE_CARDS).flatMap((source,index)=>
            source&&!sourceIsExternalResource(source)?[{turnId:turn.id,index,source}]:[])
        : []
    );
    rail.innerHTML=links.length
      ? '<div class="chat-source-rail-list">'+links.map(({turnId,index,source})=>
          '<button class="chat-source-rail-link" type="button" data-turn-id="'+escapeHtml(turnId)+'" data-source-index="'+index+'" title="'+escapeHtml(source.title||'Archive source')+'">'+
            '<span class="chat-source-rail-text">'+escapeHtml(source.title||'Archive source')+'</span>'+
          '</button>'
        ).join('')+'</div>'
      : '<p class="chat-source-rail-empty">Archive links appear here when a reply finds a match.</p>';
  }

  function findTurnEl(thread, turnId){
    if(!thread||!turnId) return null;
    return thread.querySelector('.chat-turn[data-turn-id="'+turnId+'"]');
  }

  function bumpTurnBubble(turn){
    if(!turn) return;
    const bubble=turn.querySelector('.chat-bubble');
    if(!bubble) return;
    bubble.classList.remove('chat-bubble-bump');
    bubble.getBoundingClientRect();
    bubble.classList.add('chat-bubble-bump');
    clearTimeout(turn._chatBubbleBumpTimer);
    turn._chatBubbleBumpTimer=setTimeout(()=>{
      bubble.classList.remove('chat-bubble-bump');
    },360);
  }

  function setRailActive(rail, turnId){
    if(!rail) return;
    rail.querySelectorAll('.chat-node-btn').forEach(btn=>{
      btn.classList.toggle('active', btn.getAttribute('data-turn-id')===turnId);
    });
  }

  function syncAllRailStates(){
    syncRailActive(els.widgetThread, els.widgetRail);
    refreshRailLayout(els.pageThread, els.pageRail);
  }

  function syncRailActive(thread, rail){
    if(!rail) return;
    if(state.activeTurnId && !state.turns.some(turn=>turn.id===state.activeTurnId)){
      clearChatActiveTurn(true);
      return;
    }
    let activeId=state.activeTurnId;
    if(!activeId&&rail===els.pageRail){
      const focus=thread.getBoundingClientRect().top+Math.max(24,thread.clientHeight*0.2);
      const questions=[...thread.querySelectorAll('.chat-turn.user')];
      const atEnd=thread.scrollTop+thread.clientHeight>=thread.scrollHeight-2;
      // Keep the current question active throughout a long reply.
      let current=questions[0];
      for(const turn of questions){
        const bubble=turn.querySelector('.chat-bubble')||turn;
        if(!atEnd&&bubble.getBoundingClientRect().top>focus+2) break;
        current=turn;
      }
      activeId=current?.dataset.turnId||null;
    }
    setRailActive(rail,activeId);
  }

  function pinQuestionPair(positions,scrollTop,height){
    const index=positions.findIndex(item=>item?.btn.classList.contains('active'));
    if(index<0||height<32) return;
    const current=positions[index], previous=positions[index-1];
    // Leave room for both 30px hit targets, even when the question scrolls away.
    const top=scrollTop+16, bottom=scrollTop+height-16;
    const gap=previous&&height>=64?Math.min(36,height-32):0;
    current.center=clamp(current.center,top+gap,bottom);
    if(gap) previous.center=clamp(previous.center,top,current.center-gap);
  }

  function refreshRailLayout(thread, rail){
    if(!thread||!rail) return;
    if(rail===els.pageRail){
      rail.style.removeProperty('height');
      const track=rail.querySelector('.chat-node-track');
      const trackHeight=Math.max(thread.scrollHeight,rail.clientHeight)+'px';
      if(track&&track.style.height!==trackHeight) track.style.height=trackHeight;
      if(Math.abs(rail.scrollTop-thread.scrollTop)>1){
        rail.scrollTop=thread.scrollTop;
        rail._chatSyncedScrollTop=rail.scrollTop;
      }
      syncRailActive(thread,rail);
    }else{
      rail.style.height=thread.clientHeight+'px';
    }
    const railRect=rail.getBoundingClientRect();
    const threadTop=thread.getBoundingClientRect().top;
    const railHeight=rail.clientHeight||thread.clientHeight||0;
    const positions=[...rail.querySelectorAll('.chat-node-btn')].map(btn=>{
      const turn=findTurnEl(thread, btn.getAttribute('data-turn-id'));
      if(!turn) return null;
      const bubble=turn.querySelector('.chat-bubble')||turn;
      const rect=bubble.getBoundingClientRect();
      const rawCenter=rect.top+rect.height/2-(rail===els.pageRail?threadTop-thread.scrollTop:railRect.top);
      const center=rail===els.pageRail?rawCenter:clamp(rawCenter,12,Math.max(12,railHeight-12));
      return {btn,center,rawCenter};
    });
    if(rail===els.pageRail) pinQuestionPair(positions,thread.scrollTop,railHeight);
    positions.forEach(position=>{
      if(!position) return;
      position.btn.classList.toggle('is-pinned',rail===els.pageRail&&position.center!==position.rawCenter);
      position.btn.style.top=position.center+'px';
    });
    if(rail!==els.pageRail) syncRailActive(thread,rail);
  }

  function ensureThreadSyncBinding(thread){
    if(!thread||thread._chatSyncBound) return;
    thread._chatSyncBound=true;
    thread.addEventListener('scroll',()=>{
      if(thread._chatSyncFrame) return;
      thread._chatSyncFrame=requestAnimationFrame(()=>{
        thread._chatSyncFrame=null;
        refreshRailLayout(thread,thread._chatRail);
      });
    },{passive:true});
  }

  function attachRail(rail, thread){
    if(!rail||!thread) return;
    rail.classList.toggle('is-empty', !state.turns.length);
    if(!state.turns.length){
      clearChatActiveTurn(true);
      rail.innerHTML='';
      thread._chatRail=rail;
      if(rail===els.pageRail){
        rail.style.removeProperty('height');
      }else{
        rail.style.height=thread.clientHeight+'px';
      }
      syncRailActive(thread,rail);
      return;
    }
    const markers=buildTurnMarkers();
    const buttons=markers.map((marker,index)=>'<button class="chat-node-btn" type="button" data-turn-id="'+escapeHtml(marker.id)+'" aria-label="Jump to question '+(index+1)+': '+escapeHtml(marker.question)+'" title="'+escapeHtml(marker.question)+'">'+(rail===els.pageRail?'<span>'+String(index+1).padStart(2,'0')+'</span>':'')+'</button>').join('');
    rail.innerHTML=rail===els.pageRail?'<div class="chat-node-track">'+buttons+'</div>':buttons;
    rail.querySelectorAll('.chat-node-btn').forEach(btn=>{
      btn.addEventListener('click',()=>{
        const turnId=btn.getAttribute('data-turn-id');
        pulseChatActiveTurn(turnId,500);
        const target=findTurnEl(thread,turnId);
        if(!target) return;
        bumpTurnBubble(target);
        const bubble=target.querySelector('.chat-bubble')||target;
        const bubbleRect=bubble.getBoundingClientRect();
        const threadRect=thread.getBoundingClientRect();
        const offset=thread.scrollTop + (bubbleRect.top-threadRect.top) - Math.max(24, thread.clientHeight*0.2);
        thread.scrollTo({top:Math.max(0,offset),behavior:'smooth'});
        setTimeout(()=>bumpTurnBubble(target),160);
      });
    });
    thread._chatRail=rail;
    ensureThreadSyncBinding(thread);
    if(rail===els.pageRail&&!rail._chatScrollBound){
      rail._chatScrollBound=true;
      rail.addEventListener('scroll',()=>{
        // Mirrored scroll events must not interrupt the thread's smooth question jump.
        if(rail.scrollTop===rail._chatSyncedScrollTop) return;
        if(Math.abs(thread.scrollTop-rail.scrollTop)>1) thread.scrollTop=rail.scrollTop;
      },{passive:true});
    }
    refreshRailLayout(thread,rail);
  }
