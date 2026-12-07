  function searchLocalArchive(question){
    if(!localArchiveIndex) localArchiveIndex=createArchiveIndex(window.KirunaArchiveIndex||[]);
    return searchArchiveIndex(question,localArchiveIndex,MAX_SOURCE_CARDS).map(archiveSourceFromHit);
  }

  function buildLocalAnswer(question,sources){
    return localizeForQuestion(question,{
      zh:'站内资料摘录（保留原文），可点击来源定位：',
      it:'Estratti dall\'archivio (testo originale). Apri le fonti per localizzarli:',
      en:'Archive excerpts (original text). Open the sources to locate them:'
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

  function offerEngineSearch(question,turnId){
    const query=getExternalSearchQuery(question);
    setPendingEngineSearch({question,turnId});
    updateTurn(turnId,{
      pending:false,
      text:localizeForQuestion(question,{
        zh:'未找到可靠的站内匹配。是否在新标签页用 Google 搜索“'+query+'”？同意后才会将这些关键词发送给 Google。可点击下方按钮，或输入 Yes / No。',
        it:'Non ho trovato una corrispondenza affidabile nell\'archivio. Vuoi cercare "'+query+'" su Google in una nuova scheda? Le parole saranno inviate a Google solo se accetti. Scegli qui sotto o scrivi Yes / No.',
        en:'I could not find a reliable archive match. Search Google for "'+query+'" in a new tab? These keywords will be sent to Google only if you agree. Choose below or type Yes / No.'
      }),
      sources:[],
      actions:[
        {kind:'engine-search-choice',value:'Yes',style:'primary',label:localizeForQuestion(question,{zh:'是，使用 Google 搜索 ↗',it:'Sì, cerca su Google ↗',en:'Yes, search Google ↗'})},
        {kind:'engine-search-choice',value:'No',label:localizeForQuestion(question,{zh:'不用了',it:'No, grazie',en:'No, thanks'})}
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

  function splitAssistantSourcesForDisclosure(sources){
    const trimmed=Array.isArray(sources)
      ? uniqueBy(sources.filter(Boolean),source=>source.url||getArchiveSourceTargetKey(source))
      : [];
    return {
      archiveSources:trimmed.filter(source=>!sourceIsExternalResource(source)).slice(0,AI_SOURCE_CARD_LIMIT),
      externalSources:trimmed.filter(source=>sourceIsExternalResource(source)).slice(0,AI_SOURCE_CARD_LIMIT)
    };
  }

  function buildExternalSourcesPrompt(question){
    return localizeForQuestion(question,{
      zh:'我还找到了外部来源。要显示吗？可点 Yes / No，或直接输入。',
      it:'Ho trovato anche fonti esterne. Vuoi vederle? Usa Yes / No qui sotto oppure scrivi.',
      en:'I also found external sources. Show them? Use Yes / No below or type.'
    });
  }

  function buildExternalSourcesAnswer(question){
    return localizeForQuestion(question,{
      zh:'这是我找到的外部来源。',
      it:'Ecco le fonti esterne che ho trovato.',
      en:'Here are the external sources I found.'
    });
  }

  function buildExternalSourcesDeclineMessage(question){
    return localizeForQuestion(question,{
      zh:'好，我先保留当前的 archive 回答，不展开外部来源。',
      it:'Va bene, per ora tengo solo la risposta dell\'archive senza mostrare le fonti esterne.',
      en:'Okay, I will keep the archive answer only for now and not open the external sources.'
    });
  }
