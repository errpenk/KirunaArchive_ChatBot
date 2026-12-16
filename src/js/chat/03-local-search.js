  function searchLocalArchive(question){
    if(!localArchiveIndex) localArchiveIndex=createArchiveIndex(window.KirunaArchiveIndex||[]);
    return searchArchiveIndex(question,localArchiveIndex,MAX_SOURCE_CARDS).map(archiveSourceFromHit);
  }

  function showArchiveFallback(question,turnId){
    const sources=searchLocalArchive(question).filter(isLocatableArchiveSource);
    if(!sources.length){
      offerEngineSearch(question,turnId);
      return;
    }
    updateTurn(turnId,{pending:false,text:buildLocalAnswer(question,sources),sources});
  }

  function buildLocalAnswer(question,sources){
    return localizeForQuestion(question,{
      zh:'本次未使用 AI。以下是站内资料原文，可点击来源定位。',
      it:'AI non utilizzata. Estratti originali dell’archivio.',
      en:'Original archive excerpts. AI was unavailable for this reply.'
    })+'\n\n'+archiveExcerpts(question,sources);
  }

  function getExternalSearchQuery(question){
    const query=normalizeSearchText(question);
    return /\bkiruna\b|基律纳|基鲁纳|基律納/i.test(query)?query:'Kiruna '+query;
  }

  function getExternalSearchUrl(question){
    const url=new URL('https://www.google.com/search');
    url.searchParams.set('q',getExternalSearchQuery(question));
    return url.href;
  }

  function offerEngineSearch(question,turnId,answer=''){
    const query=getExternalSearchQuery(question);
    const prompt=localizeForQuestion(question,{
      zh:'是否在新标签页用 Google 搜索“'+query+'”？同意后才会将这些关键词发送给 Google。可点击下方按钮，或输入“是”或“否”。',
      it:'Vuoi cercare "'+query+'" su Google in una nuova scheda? Le parole saranno inviate a Google solo se accetti. Scegli qui sotto o scrivi Sì / No.',
      en:'Search Google for "'+query+'" in a new tab? These keywords will be sent to Google only if you agree. Choose below or type Yes / No.'
    });
    const lead=String(answer||'').trim()||localizeForQuestion(question,{
      zh:'暂时无法提供可靠回答。',
      it:'Al momento non riesco a fornire una risposta affidabile.',
      en:'I could not provide a reliable answer.'
    });
    setPendingEngineSearch({question,turnId});
    updateTurn(turnId,{
      pending:false,
      text:lead+'\n\n'+prompt,
      sources:[],
      actions:[
        {kind:'engine-search-choice',value:localizeForQuestion(question,{zh:'是',it:'Sì',en:'Yes'}),style:'primary',external:true,label:localizeForQuestion(question,{zh:'是，使用 Google 搜索',it:'Sì, cerca su Google',en:'Yes, search Google'})},
        {kind:'engine-search-choice',value:localizeForQuestion(question,{zh:'否',en:'No'}),label:localizeForQuestion(question,{zh:'不用了',it:'No, grazie',en:'No, thanks'})}
      ]
    });
  }

  function buildEngineSearchReply(question,accepted){
    if(accepted) return localizeForQuestion(question,{
      zh:'已在新标签页打开 Google 搜索：“'+getExternalSearchQuery(question)+'”。',
      it:'Ricerca Google aperta in una nuova scheda: "'+getExternalSearchQuery(question)+'".',
      en:'Opened Google search in a new tab: "'+getExternalSearchQuery(question)+'".'
    });
    return localizeForQuestion(question,{
      zh:'好的，不进行外部搜索。你可以换一个关键词或年份继续查站内资料。',
      it:'Va bene, nessuna ricerca esterna. Prova un altro termine o anno nell\'archivio.',
      en:'Okay, no external search. Try another keyword or year in the archive.'
    });
  }

  function sourceIsExternalResource(source){
    return Boolean(String(source?.url||'').trim());
  }
