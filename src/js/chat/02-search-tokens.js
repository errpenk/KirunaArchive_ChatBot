  function makeId(prefix){
    return prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  }

  function normalizeSearchText(value){
    return String(value||'').replace(/\s+/g,' ').trim();
  }

  function tokenizeSearchText(value){
    return [...new Set(tokenize(value))];
  }

  function uniqueBy(items,keyFn){
    const seen=new Set();
    return items.filter(item=>{
      const key=keyFn(item);
      if(!key||seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function getArchiveSourceTargetKey(source){
    const locator=source?.locator||{};
    if(locator.type==='event'){
      const pageId=locator.pageId||'page-timeline2';
      return 'event:'+String(pageId)+':'+String(locator.eventId??source?.title??'');
    }
    if(locator.type==='outside-doc'){
      return 'outside:'+String(locator.pageId||'page-timeline2')+':'+String(locator.docIdx??source?.title??'');
    }
    const pageId=locator.pageId||'page-home';
    const sectionId=locator.sectionId||'';
    if(sectionId){
      return 'text:'+pageId+':'+sectionId;
    }
    const heading=normalizeSearchText(locator.heading||source?.title||'').toLowerCase();
    return 'text:'+pageId+':'+(heading||'page-root');
  }

  function getArchiveSourceKey(source){
    return getArchiveSourceTargetKey(source);
  }

  function clearArchiveHighlightRefreshTimers(){
    archiveHighlightRefreshTimers.forEach(timer=>clearTimeout(timer));
    archiveHighlightRefreshTimers=[];
  }

  function clearArchiveContainerHighlight(){
    const containerEl=activeArchiveContainerHighlight;
    activeArchiveContainerHighlight=null;
    activeArchiveContainerHighlightKey='';
    if(!containerEl||!containerEl.classList) return;
    containerEl.classList.remove('archive-container-highlight','archive-container-highlight-pulse');
  }

  function resetArchiveHighlightSession(){
    archiveHighlightRefreshToken+=1;
    clearArchiveHighlightRefreshTimers();
    clearArchiveContainerHighlight();
    clearArchiveInlineHighlight();
  }

  function questionHasKirunaContext(question){
    return /\b(kiruna|kirunavaara|lkab|norrbotten|sweden|swedish|sverige|swiden|sami|sapmi)\b/i.test(String(question||''));
  }

  function sourceHasKirunaContext(source){
    const haystack=normalizeSearchText([source?.title,source?.snippet,source?.domain].join(' ')).toLowerCase();
    return LOCAL_CHAT_KIRUNA_TOPIC_RE.test(haystack);
  }

  function containsCjk(value){
    return /[\u3400-\u9fff]/.test(String(value||''));
  }

  function detectQuestionLanguage(value){
    const text=normalizeSearchText(value).toLowerCase();
    if(containsCjk(text)) return 'zh';
    const italianMatches=text.match(/\b(il|lo|la|gli|le|un|uno|una|che|chi|come|dove|quando|quale|quali|per|con|senza|sono|sei|siamo|voglio|vorrei|mostra|dimmi|trova|spiega|recenti|ultimi|ultime|relazione|spostamento|discorso|dati|mappa|tempo|fuori|archivio)\b/g)||[];
    if(italianMatches.length>=2||/[àèéìòù]/.test(text)) return 'it';
    return 'en';
  }

  function localizeForQuestion(question,messages){
    const language=detectQuestionLanguage(question);
    return messages[language]||messages.en;
  }

  function extractQuestionYears(value){
    return getArchiveQuestionYears(value);
  }

  function getRelevantQueryTokens(tokens){
    const specific=tokens.filter(token=>!['kiruna','kirunavaara','lkab','norrbotten','sweden','swedish'].includes(token));
    return specific.length?specific:tokens;
  }

  function isAffirmativeReply(value){
    return /^(yes|y|yeah|yep|sure|ok|okay|please do|go ahead|si|sì|certo|va bene|mostra|procedi|是|对|好|好的|可以|行|要|想|同意|确认|確認)$/i.test(normalizeSearchText(value));
  }

  function isNegativeReply(value){
    return /^(no|n|nope|nah|not now|non ora|no grazie|不是|否|不要|不用|不想|不对|不是这个|不同意|拒绝|拒絕)$/i.test(normalizeSearchText(value));
  }

  function jumpToArchiveEvent(eventId){
    if(typeof window._selectEv==='function'){
      window._selectEv(Number(eventId));
      return true;
    }
    if(typeof window.selectEvent==='function'){
      window.selectEvent(Number(eventId));
      return true;
    }
    return false;
  }
