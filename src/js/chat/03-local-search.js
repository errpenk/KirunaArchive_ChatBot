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

  function buildApiUnavailableMessage(question){
    return localizeForQuestion(question,{
      zh:'我目前没有找到足够可靠的直接匹配。请换一个关键词或时间范围再试。',
      it:'Non ho trovato una corrispondenza diretta abbastanza affidabile. Prova con un altro termine o intervallo di date.',
      en:'I could not find a reliable direct match. Try a different keyword or date range.'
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
